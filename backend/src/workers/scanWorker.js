import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import pool from "../config/db.js";
import { UPLOADS_DIR } from "../middleware/uploadMiddleware.js";
import {
    cleanupScanArtifacts,
    extractZipSafely,
} from "../services/zipService.js";

const execFileAsync = promisify(execFile);

const DEFAULT_SEMGREP_CONFIGS = ["p/javascript", "p/nodejs", "p/secrets"];
const SEMGREP_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
const SEMGREP_MAX_BUFFER_BYTES = 50 * 1024 * 1024; // 50 MB
const SNIPPET_CONTEXT_LINES = 3;
const INSERT_BATCH_SIZE = 500;

const getSemgrepConfigs = () => {
    const raw = process.env.SEMGREP_CONFIGS;
    if (!raw || raw.trim().length === 0) {
        return DEFAULT_SEMGREP_CONFIGS;
    }
    const configs = raw
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
    return configs.length > 0 ? configs : DEFAULT_SEMGREP_CONFIGS;
};

/**
 * Execute Semgrep CLI via execFile (shell: false) to prevent shell injection.
 */
export const runSemgrepCli = async (targetDir) => {
    const semgrepBin = process.env.SEMGREP_PATH || "semgrep";
    const configs = getSemgrepConfigs();

    const args = [];
    for (const config of configs) {
        args.push("--config", config);
    }
    args.push("--json", "--quiet", "--no-git-ignore", targetDir);

    let stdout = "";
    let stderr = "";

    try {
        const result = await execFileAsync(semgrepBin, args, {
            shell: false,
            timeout: SEMGREP_TIMEOUT_MS,
            maxBuffer: SEMGREP_MAX_BUFFER_BYTES,
            windowsHide: true,
            env: {
                ...process.env,
                PYTHONUTF8: "1",
                PYTHONIOENCODING: "utf-8",
            },
        });
        stdout = result.stdout;
        stderr = result.stderr;
    } catch (err) {
        if (err?.code === "ENOENT") {
            throw new Error(
                "Semgrep CLI is not installed or not found on PATH. Install Semgrep or set SEMGREP_PATH."
            );
        }

        // Semgrep may exit with code 1 when findings are detected while still writing valid JSON to stdout.
        if (typeof err?.stdout === "string" && err.stdout.trim().startsWith("{")) {
            stdout = err.stdout;
            stderr = err.stderr || "";
        } else {
            const detail = (err?.stderr || err?.message || "Unknown Semgrep error").trim();
            throw new Error(`Semgrep execution failed: ${detail.slice(0, 1000)}`);
        }
    }

    try {
        return JSON.parse(stdout);
    } catch {
        const detail = (stderr || stdout || "Empty output").trim().slice(0, 500);
        throw new Error(`Failed to parse Semgrep JSON output: ${detail}`);
    }
};

export const mapSeverity = (rawSeverity) => {
    switch (String(rawSeverity || "").toUpperCase()) {
        case "ERROR":
            return "Error";
        case "WARNING":
            return "Warning";
        case "INFO":
            return "Info";
        default:
            return "Info";
    }
};

const formatTitle = (ruleId, message) => {
    if (typeof message === "string" && message.trim().length > 0) {
        const firstLine = message.trim().split(/\r?\n/)[0].trim();
        if (firstLine.length > 0 && firstLine.length <= 140) {
            return firstLine;
        }
    }

    if (typeof ruleId === "string" && ruleId.trim().length > 0) {
        const lastSegment = ruleId.trim().split(".").pop() || ruleId.trim();
        const readable = lastSegment.replace(/[-_]+/g, " ").trim();
        const capitalized =
            readable.charAt(0).toUpperCase() + readable.slice(1);
        return capitalized.slice(0, 255);
    }

    return "Security finding";
};

/**
 * Safely read flagged line(s) plus surrounding context lines from the extracted file.
 */
export const extractCodeSnippet = async (
    extractDir,
    resultPath,
    startLine,
    endLine,
    contextLines = SNIPPET_CONTEXT_LINES
) => {
    try {
        const resolvedBase = path.resolve(extractDir);
        const resolvedFile = path.isAbsolute(resultPath)
            ? path.resolve(resultPath)
            : path.resolve(resolvedBase, resultPath);

        if (!resolvedFile.startsWith(resolvedBase + path.sep)) {
            return null;
        }

        const stat = await fs.promises.lstat(resolvedFile);
        if (!stat.isFile() || stat.isSymbolicLink()) {
            return null;
        }

        const content = await fs.promises.readFile(resolvedFile, "utf8");
        const lines = content.split(/\r?\n/);

        const safeStart = Math.max(1, Number(startLine) || 1);
        const safeEnd = Math.max(safeStart, Number(endLine) || safeStart);

        const fromLine = Math.max(1, safeStart - contextLines);
        const toLine = Math.min(lines.length, safeEnd + contextLines);

        if (fromLine > toLine || lines.length === 0) {
            return null;
        }

        const snippetLines = [];
        for (let lineNo = fromLine; lineNo <= toLine; lineNo += 1) {
            snippetLines.push(`${lineNo}: ${lines[lineNo - 1]}`);
        }
        return snippetLines.join("\n");
    } catch {
        return null;
    }
};

/**
 * Parse Semgrep JSON output into rows ready for insertion into `findings`.
 */
export const parseSemgrepResults = async (semgrepJson, extractDir) => {
    const rawResults = Array.isArray(semgrepJson?.results)
        ? semgrepJson.results
        : [];
    const resolvedBase = path.resolve(extractDir);

    const parsedFindings = [];

    for (const item of rawResults) {
        const ruleId = String(item?.check_id || "unknown-rule").slice(0, 100);
        const rawMessage =
            typeof item?.extra?.message === "string"
                ? item.extra.message.trim()
                : null;
        const severity = mapSeverity(item?.extra?.severity);
        const rawPath = typeof item?.path === "string" ? item.path : "";
        const resolvedPath = path.isAbsolute(rawPath)
            ? path.resolve(rawPath)
            : path.resolve(resolvedBase, rawPath);

        let relativePath = rawPath.replace(/\\/g, "/");
        if (resolvedPath.startsWith(resolvedBase + path.sep)) {
            relativePath = path
                .relative(resolvedBase, resolvedPath)
                .replace(/\\/g, "/");
        } else if (relativePath.startsWith("..")) {
            // Skip any unexpected path outside the extraction directory.
            continue;
        }

        const startLine = Number(item?.start?.line);
        const endLine = Number(item?.end?.line) || startLine;
        const lineNumber =
            Number.isInteger(startLine) && startLine > 0 ? startLine : null;

        let codeSnippet = await extractCodeSnippet(
            resolvedBase,
            rawPath,
            startLine,
            endLine,
            SNIPPET_CONTEXT_LINES
        );

        if (
            !codeSnippet &&
            typeof item?.extra?.lines === "string" &&
            item.extra.lines.trim().length > 0 &&
            item.extra.lines !== "requires login"
        ) {
            codeSnippet = item.extra.lines;
        }

        parsedFindings.push({
            rule_id: ruleId,
            title: formatTitle(ruleId, rawMessage),
            severity,
            file_path: relativePath || "unknown",
            line_number: lineNumber,
            code_snippet: codeSnippet,
            description: rawMessage,
            status: "Open",
        });
    }

    return parsedFindings;
};

/**
 * Bulk insert findings into PostgreSQL using parameterized multi-row queries.
 */
const bulkInsertFindings = async (client, scanId, findings) => {
    if (findings.length === 0) {
        return;
    }

    for (let i = 0; i < findings.length; i += INSERT_BATCH_SIZE) {
        const batch = findings.slice(i, i + INSERT_BATCH_SIZE);
        const values = [];
        const placeholders = batch.map((finding, idx) => {
            const offset = idx * 9;
            values.push(
                scanId,
                finding.rule_id,
                finding.title,
                finding.severity,
                finding.file_path,
                finding.line_number,
                finding.code_snippet,
                finding.description,
                finding.status
            );
            return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}, $${offset + 7}, $${offset + 8}, $${offset + 9})`;
        });

        await client.query(
            `INSERT INTO findings (
                scan_id,
                rule_id,
                title,
                severity,
                file_path,
                line_number,
                code_snippet,
                description,
                status
             ) VALUES ${placeholders.join(", ")}`,
            values
        );
    }
};

/**
 * Asynchronous background worker to extract a ZIP, run Semgrep, store findings,
 * update scan status, and always clean up temporary artifacts.
 *
 * `semgrepRunner` can be injected for automated testing.
 */
export const processScanInBackground = async ({
    scanId,
    zipPath,
    semgrepRunner = runSemgrepCli,
}) => {
    const extractDir = path.join(UPLOADS_DIR, `scan_${scanId}`);

    try {
        await pool.query(
            `UPDATE scans SET status = 'Running', error_message = NULL WHERE id = $1`,
            [scanId]
        );

        await extractZipSafely(zipPath, extractDir);

        const semgrepJson = await semgrepRunner(extractDir);
        const findings = await parseSemgrepResults(semgrepJson, extractDir);

        const client = await pool.connect();
        try {
            await client.query("BEGIN");
            await bulkInsertFindings(client, scanId, findings);
            await client.query(
                `UPDATE scans
                 SET status = 'Completed', completed_at = NOW(), error_message = NULL
                 WHERE id = $1`,
                [scanId]
            );
            await client.query("COMMIT");
        } catch (dbErr) {
            await client.query("ROLLBACK");
            throw dbErr;
        } finally {
            client.release();
        }
    } catch (err) {
        const errorMessage = (err?.message || "Unexpected scan failure").slice(
            0,
            2000
        );
        console.error(`Scan ${scanId} failed:`, errorMessage);

        try {
            await pool.query(
                `UPDATE scans
                 SET status = 'Failed', error_message = $1, completed_at = NOW()
                 WHERE id = $2`,
                [errorMessage, scanId]
            );
        } catch (updateErr) {
            console.error(
                `Failed to mark scan ${scanId} as Failed:`,
                updateErr.message
            );
        }
    } finally {
        await cleanupScanArtifacts({ zipPath, extractDir });
    }
};

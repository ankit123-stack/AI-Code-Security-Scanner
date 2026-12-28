import pool from "../config/db.js";
import {
    cleanupScanArtifacts,
    isValidZipSignature,
} from "../services/zipService.js";
import {
    parsePositiveIntId,
    VALID_FINDING_STATUSES,
    VALID_SEVERITIES,
} from "../utils/validators.js";
import { processScanInBackground } from "../workers/scanWorker.js";

/**
 * Middleware: validate :id param and confirm the project exists before accepting a file upload.
 */
export const ensureProjectExists = async (req, res, next) => {
    try {
        const projectId = parsePositiveIntId(req.params.id);
        if (projectId === null) {
            return res.status(400).json({
                success: false,
                message: "Invalid project ID. Must be a positive integer.",
            });
        }

        const result = await pool.query(
            `SELECT id FROM projects WHERE id = $1`,
            [projectId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Project not found",
            });
        }

        req.projectId = projectId;
        return next();
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/projects/:id/scans
 * Accept a .zip upload, create a Pending scan, return 202 Accepted, and start background worker.
 */
export const uploadAndStartScan = async (req, res, next) => {
    const zipPath = req.file?.path;

    try {
        const projectId = req.projectId ?? parsePositiveIntId(req.params.id);
        if (projectId === null) {
            await cleanupScanArtifacts({ zipPath });
            return res.status(400).json({
                success: false,
                message: "Invalid project ID. Must be a positive integer.",
            });
        }

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "A .zip file must be uploaded in the 'file' field.",
            });
        }

        const isValidZip = await isValidZipSignature(zipPath);
        if (!isValidZip) {
            await cleanupScanArtifacts({ zipPath });
            return res.status(400).json({
                success: false,
                message: "Uploaded file is not a valid ZIP archive.",
            });
        }

        const insertResult = await pool.query(
            `INSERT INTO scans (project_id, status)
             VALUES ($1, 'Pending')
             RETURNING id, project_id, status, error_message, created_at, completed_at`,
            [projectId]
        );

        const scan = insertResult.rows[0];

        // Schedule background scan so the HTTP 202 response returns immediately.
        setImmediate(() => {
            void processScanInBackground({
                scanId: scan.id,
                zipPath,
            });
        });

        return res.status(202).json({
            success: true,
            message: "Scan queued successfully",
            scan_id: scan.id,
            data: scan,
        });
    } catch (error) {
        await cleanupScanArtifacts({ zipPath });
        return next(error);
    }
};

/**
 * GET /api/scans/:id
 * Get scan status and details.
 */
export const getScanById = async (req, res, next) => {
    try {
        const scanId = parsePositiveIntId(req.params.id);
        if (scanId === null) {
            return res.status(400).json({
                success: false,
                message: "Invalid scan ID. Must be a positive integer.",
            });
        }

        const result = await pool.query(
            `SELECT
                s.id,
                s.project_id,
                p.name AS project_name,
                s.status,
                s.error_message,
                s.created_at,
                s.completed_at,
                COUNT(f.id)::int AS total_findings
             FROM scans s
             JOIN projects p ON p.id = s.project_id
             LEFT JOIN findings f ON f.scan_id = s.id
             WHERE s.id = $1
             GROUP BY s.id, p.name`,
            [scanId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Scan not found",
            });
        }

        return res.status(200).json({
            success: true,
            data: result.rows[0],
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/scans/:id/findings
 * Get all findings for a scan with optional ai_insights (LEFT JOIN) and severity/status filters.
 */
export const getScanFindings = async (req, res, next) => {
    try {
        const scanId = parsePositiveIntId(req.params.id);
        if (scanId === null) {
            return res.status(400).json({
                success: false,
                message: "Invalid scan ID. Must be a positive integer.",
            });
        }

        const { severity, status } = req.query;
        const conditions = ["f.scan_id = $1"];
        const params = [scanId];

        if (severity !== undefined) {
            if (typeof severity !== "string" || !VALID_SEVERITIES.has(severity)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid severity filter. Allowed values: Error, Warning, Info.",
                });
            }
            params.push(severity);
            conditions.push(`f.severity = $${params.length}`);
        }

        if (status !== undefined) {
            if (typeof status !== "string" || !VALID_FINDING_STATUSES.has(status)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid status filter. Allowed values: Open, Resolved, Ignored.",
                });
            }
            params.push(status);
            conditions.push(`f.status = $${params.length}`);
        }

        const scanCheck = await pool.query(
            `SELECT id FROM scans WHERE id = $1`,
            [scanId]
        );

        if (scanCheck.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Scan not found",
            });
        }

        const findingsResult = await pool.query(
            `SELECT
                f.id,
                f.scan_id,
                f.rule_id,
                f.title,
                f.severity,
                f.file_path,
                f.line_number,
                f.code_snippet,
                f.description,
                f.status,
                f.created_at,
                CASE
                    WHEN ai.id IS NOT NULL THEN json_build_object(
                        'id', ai.id,
                        'finding_id', ai.finding_id,
                        'explanation', ai.explanation,
                        'impact', ai.impact,
                        'fixed_code', ai.fixed_code,
                        'fix_rationale', ai.fix_rationale,
                        'created_at', ai.created_at
                    )
                    ELSE NULL
                END AS ai_insight
             FROM findings f
             LEFT JOIN ai_insights ai ON ai.finding_id = f.id
             WHERE ${conditions.join(" AND ")}
             ORDER BY
                CASE f.severity
                    WHEN 'Error' THEN 1
                    WHEN 'Warning' THEN 2
                    WHEN 'Info' THEN 3
                    ELSE 4
                END,
                f.created_at DESC,
                f.id DESC`,
            params
        );

        return res.status(200).json({
            success: true,
            count: findingsResult.rows.length,
            data: findingsResult.rows,
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * PATCH /api/findings/:id
 * Update a finding's status ('Open', 'Resolved', or 'Ignored').
 */
export const updateFindingStatus = async (req, res, next) => {
    try {
        const findingId = parsePositiveIntId(req.params.id);
        if (findingId === null) {
            return res.status(400).json({
                success: false,
                message: "Invalid finding ID. Must be a positive integer.",
            });
        }

        const { status } = req.body ?? {};
        if (typeof status !== "string" || !VALID_FINDING_STATUSES.has(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid status. Allowed values: Open, Resolved, Ignored.",
            });
        }

        const result = await pool.query(
            `UPDATE findings
             SET status = $1
             WHERE id = $2
             RETURNING id, scan_id, rule_id, title, severity, file_path, line_number, code_snippet, description, status, created_at`,
            [status, findingId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Finding not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Finding status updated successfully",
            data: result.rows[0],
        });
    } catch (error) {
        return next(error);
    }
};

import fs from "node:fs";
import path from "node:path";
import AdmZip from "adm-zip";

const MAX_EXTRACTED_FILES = 5000;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 100 * 1024 * 1024; // 100 MB zip-bomb cap
const S_IFMT = 0o170000;
const S_IFLNK = 0o120000;

/**
 * Verify that a file begins with a valid ZIP magic signature:
 * PK\x03\x04 (local file header), PK\x05\x06 (empty archive), or PK\x07\x08 (spanned).
 */
export const isValidZipSignature = async (filePath) => {
    let handle;
    try {
        handle = await fs.promises.open(filePath, "r");
        const buffer = Buffer.alloc(4);
        const { bytesRead } = await handle.read(buffer, 0, 4, 0);
        if (bytesRead < 4) {
            return false;
        }

        const isPk = buffer[0] === 0x50 && buffer[1] === 0x4b;
        const isValidType =
            (buffer[2] === 0x03 && buffer[3] === 0x04) ||
            (buffer[2] === 0x05 && buffer[3] === 0x06) ||
            (buffer[2] === 0x07 && buffer[3] === 0x08);

        return isPk && isValidType;
    } catch {
        return false;
    } finally {
        if (handle) {
            await handle.close();
        }
    }
};

/**
 * Resolve an archive entry path safely inside baseDir.
 * Throws if the entry contains null bytes, absolute paths, drive letters,
 * or resolves outside baseDir (Zip-Slip / Path Traversal protection).
 */
const resolveSafeEntryPath = (baseDir, rawEntryName) => {
    if (typeof rawEntryName !== "string" || rawEntryName.includes("\0")) {
        throw new Error("ZIP archive contains an invalid entry name.");
    }

    const normalized = rawEntryName.replace(/\\/g, "/");

    if (
        normalized.startsWith("/") ||
        /^[a-zA-Z]:/.test(normalized)
    ) {
        throw new Error(
            `Blocked unsafe absolute path in ZIP archive: ${rawEntryName}`
        );
    }

    const resolvedBase = path.resolve(baseDir);
    const resolvedTarget = path.resolve(resolvedBase, normalized);

    if (
        resolvedTarget !== resolvedBase &&
        !resolvedTarget.startsWith(resolvedBase + path.sep)
    ) {
        throw new Error(
            `Blocked Zip-Slip path traversal attempt: ${rawEntryName}`
        );
    }

    return resolvedTarget;
};

/**
 * Detect POSIX symlink entries stored in the ZIP external file attributes.
 */
const isSymlinkEntry = (entry) => {
    const unixMode = (entry.attr >>> 16) & S_IFMT;
    return unixMode === S_IFLNK;
};

/**
 * Safely extract a ZIP archive into targetDir with Zip-Slip, symlink,
 * file-count, and uncompressed-size protections.
 */
export const extractZipSafely = async (zipPath, targetDir) => {
    const validZip = await isValidZipSignature(zipPath);
    if (!validZip) {
        throw new Error("Uploaded file is not a valid ZIP archive.");
    }

    const resolvedBase = path.resolve(targetDir);
    await fs.promises.mkdir(resolvedBase, { recursive: true });

    const zip = new AdmZip(zipPath);
    const entries = zip.getEntries();

    if (entries.length > MAX_EXTRACTED_FILES) {
        throw new Error(
            `ZIP archive exceeds maximum allowed entry count (${MAX_EXTRACTED_FILES}).`
        );
    }

    // Pre-validate every entry before writing anything to disk.
    const plannedEntries = [];
    for (const entry of entries) {
        const destPath = resolveSafeEntryPath(resolvedBase, entry.entryName);

        if (isSymlinkEntry(entry)) {
            throw new Error(
                `Blocked symlink entry in ZIP archive: ${entry.entryName}`
            );
        }

        if (resolvedBase === destPath) {
            continue;
        }

        plannedEntries.push({ entry, destPath });
    }

    let totalBytes = 0;

    for (const { entry, destPath } of plannedEntries) {
        if (entry.isDirectory) {
            await fs.promises.mkdir(destPath, { recursive: true });
            continue;
        }

        const data = entry.getData();
        totalBytes += data.length;

        if (totalBytes > MAX_TOTAL_UNCOMPRESSED_BYTES) {
            throw new Error(
                `ZIP archive exceeds maximum uncompressed size (${MAX_TOTAL_UNCOMPRESSED_BYTES / (1024 * 1024)} MB).`
            );
        }

        const parentDir = path.dirname(destPath);
        await fs.promises.mkdir(parentDir, { recursive: true });

        // Ensure parent directory was not replaced with a symlink.
        const parentStat = await fs.promises.lstat(parentDir);
        if (parentStat.isSymbolicLink()) {
            throw new Error("Blocked extraction through symbolic link.");
        }

        await fs.promises.writeFile(destPath, data, { flag: "w" });
    }

    return resolvedBase;
};

/**
 * Safely delete temporary scan directory and uploaded ZIP file.
 * Never throws so it is safe inside finally blocks.
 */
export const cleanupScanArtifacts = async ({ zipPath, extractDir }) => {
    const targets = [extractDir, zipPath].filter(Boolean);

    await Promise.all(
        targets.map(async (target) => {
            try {
                await fs.promises.rm(target, { recursive: true, force: true });
            } catch (err) {
                console.error(
                    `Failed to clean up temporary artifact ${target}:`,
                    err.message
                );
            }
        })
    );
};

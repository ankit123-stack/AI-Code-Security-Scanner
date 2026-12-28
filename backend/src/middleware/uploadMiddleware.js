import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import multer from "multer";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOADS_DIR = path.resolve(__dirname, "../../uploads");
const MAX_ZIP_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

const ALLOWED_ZIP_MIME_TYPES = new Set([
    "application/zip",
    "application/x-zip-compressed",
    "application/x-zip",
    "multipart/x-zip",
    "application/octet-stream",
]);

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        fs.mkdir(UPLOADS_DIR, { recursive: true }, (err) => {
            cb(err, UPLOADS_DIR);
        });
    },
    filename: (req, file, cb) => {
        cb(null, `${crypto.randomUUID()}.zip`);
    },
});

const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const mime = (file.mimetype || "").toLowerCase();

    if (ext !== ".zip" || !ALLOWED_ZIP_MIME_TYPES.has(mime)) {
        const err = new Error("Only .zip files are allowed.");
        err.statusCode = 400;
        return cb(err, false);
    }

    return cb(null, true);
};

export const uploadZipSingle = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: MAX_ZIP_SIZE_BYTES,
        files: 1,
    },
}).single("file");

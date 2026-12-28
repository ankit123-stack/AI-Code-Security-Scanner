import multer from "multer";

export const notFoundHandler = (req, res) => {
    return res.status(404).json({
        success: false,
        message: `Route not found: ${req.method} ${req.originalUrl}`,
    });
};

export const errorHandler = (err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    // Malformed JSON body
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
        return res.status(400).json({
            success: false,
            message: "Invalid JSON payload",
        });
    }

    // Multer upload errors
    if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
            return res.status(413).json({
                success: false,
                message: "Uploaded file exceeds the 20MB size limit.",
            });
        }
        return res.status(400).json({
            success: false,
            message: err.message || "File upload error",
        });
    }

    // Common PostgreSQL error codes
    if (err?.code === "22P02") {
        return res.status(400).json({
            success: false,
            message: "Invalid input syntax",
        });
    }

    if (err?.code === "23505") {
        return res.status(409).json({
            success: false,
            message: "Resource already exists",
        });
    }

    if (err?.code === "23503") {
        return res.status(400).json({
            success: false,
            message: "Referenced resource does not exist",
        });
    }

    if (err?.code === "23514") {
        return res.status(400).json({
            success: false,
            message: "Input violates a database constraint",
        });
    }

    const statusCode = err.statusCode || err.status || 500;
    const message =
        statusCode < 500 || err.expose === true
            ? err.message
            : "Internal server error";

    if (statusCode >= 500) {
        console.error("Unhandled error:", err);
    }

    return res.status(statusCode).json({
        success: false,
        message,
    });
};

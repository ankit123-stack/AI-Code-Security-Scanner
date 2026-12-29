import express from "express";
import cors from "cors";
import helmet from "helmet";
import projectRoutes from "./routes/projectRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import scanRoutes from "./routes/scanRoutes.js";
import findingRoutes from "./routes/findingRoutes.js";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler.js";

const DEFAULT_ALLOWED_ORIGINS = [
    "http://localhost:3000",
    "https://ai-code-security-scanner-5.onrender.com",
];

const envOrigins = (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

const allowedOrigins = new Set([...DEFAULT_ALLOWED_ORIGINS, ...envOrigins]);

const app = express();

app.use(helmet());
app.use(
    cors({
        origin: (origin, callback) => {
            // Allow server-to-server requests (curl, health checks) and whitelisted browser origins.
            if (!origin || allowedOrigins.has(origin.replace(/\/+$/, ""))) {
                return callback(null, true);
            }
            return callback(null, false);
        },
        methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"],
    })
);
app.use(express.json({ limit: "1mb" }));

app.get("/", (req, res) => {
    return res.status(200).json({
        success: true,
        message: "SentinelScan AI Code Security Scanner API is live",
        health: "/api/health",
        endpoints: {
            dashboard: "/api/dashboard/stats",
            projects: "/api/projects",
            scans: "/api/scans/:id",
            findings: "/api/findings/:id",
        },
    });
});

app.get("/api/health", (req, res) => {
    return res.status(200).json({
        success: true,
        message: "AI Code Security Scanner API is running",
    });
});

app.use("/api/projects", projectRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/scans", scanRoutes);
app.use("/api/findings", findingRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;

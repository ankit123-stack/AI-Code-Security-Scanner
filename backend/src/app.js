import express from "express";
import cors from "cors";
import helmet from "helmet";
import projectRoutes from "./routes/projectRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import scanRoutes from "./routes/scanRoutes.js";
import findingRoutes from "./routes/findingRoutes.js";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler.js";

const app = express();

app.use(helmet());
app.use(cors());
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

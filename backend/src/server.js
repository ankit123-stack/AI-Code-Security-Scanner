import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import app from "./app.js";
import pool from "./config/db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCHEMA_PATH = path.resolve(__dirname, "../schema.sql");

const PORT = Number(process.env.PORT) || 5000;

let server;

const startServer = async () => {
    try {
        const result = await pool.query("SELECT NOW()");
        console.log(`Database connected at: ${result.rows[0].now}`);

        if (fs.existsSync(SCHEMA_PATH)) {
            const schemaSql = fs.readFileSync(SCHEMA_PATH, "utf8");
            await pool.query(schemaSql);
            console.log("Database schema verified.");
        }

        server = app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    } catch (err) {
        console.error("Database connection failed:", err.message);
        process.exit(1);
    }
};

const shutdown = async (signal) => {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    const closePool = async () => {
        try {
            await pool.end();
            console.log("PostgreSQL pool closed.");
            process.exit(0);
        } catch (err) {
            console.error("Error closing PostgreSQL pool:", err.message);
            process.exit(1);
        }
    };

    if (server) {
        server.close(closePool);
    } else {
        await closePool();
    }
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

startServer();

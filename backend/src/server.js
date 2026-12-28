import "dotenv/config";
import app from "./app.js";
import pool from "./config/db.js";

const PORT = Number(process.env.PORT) || 5000;

let server;

const startServer = async () => {
    try {
        const result = await pool.query("SELECT NOW()");
        console.log(`Database connected at: ${result.rows[0].now}`);

        server = app.listen(PORT, () => {
            console.log(`Server running on http://localhost:${PORT}`);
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

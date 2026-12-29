import { Pool } from "pg";
import "dotenv/config";

const databaseUrl = process.env.DATABASE_URL?.trim();
const isLocalDb =
    !databaseUrl ||
    databaseUrl.includes("localhost") ||
    databaseUrl.includes("127.0.0.1");

const useSsl =
    process.env.DB_SSL === "true" ||
    (process.env.DB_SSL !== "false" && Boolean(databaseUrl) && !isLocalDb);

const poolConfig = databaseUrl
    ? {
          connectionString: databaseUrl,
          ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
      }
    : {
          host: process.env.DB_HOST,
          port: process.env.DB_PORT,
          user: process.env.DB_USER,
          password: process.env.DB_PASSWORD,
          database: process.env.DB_NAME,
          ...(process.env.DB_SSL === "true"
              ? { ssl: { rejectUnauthorized: false } }
              : {}),
      };

const pool = new Pool(poolConfig);

pool.on("connect", () => {
    console.log("PostgreSQL connected successfully!");
});

pool.on("error", (err) => {
    console.error("Unexpected PostgreSQL error:", err.message);
});

export default pool;
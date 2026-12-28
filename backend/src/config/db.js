import { Pool } from "pg";
import "dotenv/config";

const poolConfig = process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
          host: process.env.DB_HOST,
          port: process.env.DB_PORT,
          user: process.env.DB_USER,
          password: process.env.DB_PASSWORD,
          database: process.env.DB_NAME,
      };

const pool = new Pool(poolConfig);

pool.on("connect", () => {
    console.log("PostgreSQL connected successfully!");
});

pool.on("error", (err) => {
    console.error("Unexpected PostgreSQL error:", err.message);
});

export default pool;
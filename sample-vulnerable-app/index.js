/**
 * INTENTIONALLY VULNERABLE SAMPLE APP — FOR SECURITY SCANNER DEMO ONLY.
 * Do NOT deploy this code or use these patterns in production.
 */
import express from "express";
import { exec } from "node:child_process";
import pg from "pg";

const app = express();
app.use(express.json());

// Vulnerability 1: Hardcoded secret token (synthetic demo value)
const JWT_SECRET = "demo-hardcoded-jwt-secret-key-never-use-in-production-987654";

const pool = new pg.Pool({
  connectionString: "postgresql://demo_user:demo_pass_1234@localhost:5432/demo_db",
});

// Vulnerability 2: SQL Injection via string concatenation
app.get("/api/users", async (req, res) => {
  const username = req.query.username || "";
  const query = "SELECT id, username, email FROM users WHERE username = '" + username + "'";
  const result = await pool.query(query);
  res.json(result.rows);
});

// Vulnerability 3: Command Injection via child_process.exec
app.get("/api/ping", (req, res) => {
  const host = req.query.host || "127.0.0.1";
  exec(`ping -c 1 ${host}`, (error, stdout, stderr) => {
    if (error) {
      return res.status(500).json({ error: stderr || error.message });
    }
    res.send(stdout);
  });
});

// Vulnerability 4: Arbitrary code execution via eval()
app.post("/api/calculate", (req, res) => {
  const { expression } = req.body;
  const output = eval(expression);
  res.json({ result: output, tokenHint: JWT_SECRET.slice(0, 4) });
});

app.listen(4000, () => {
  console.log("Sample vulnerable demo app listening on port 4000");
});

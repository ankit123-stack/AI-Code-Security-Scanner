# SentinelScan — AI Code Security Scanning Platform

Full-stack static code security scanner and AI remediation platform built with **Node.js**, **Express 5**, **PostgreSQL**, **Semgrep**, **Next.js (App Router)**, **React**, and **Tailwind CSS**.

Upload a Node.js `.zip` archive, run an asynchronous Semgrep security scan in a hardened temporary workspace, inspect vulnerabilities with surrounding source context, track triage statuses (`Open`, `Resolved`, `Ignored`), and generate cached AI explanations & before/after fixes using **Google Gemini** or **OpenRouter**.

---

## Architecture Overview

```mermaid
flowchart LR
    UI["Next.js Frontend<br/>(:3000)"] -->|REST API + FormData| API["Express 5 Backend<br/>(:5000)"]
    API -->|Parameterized SQL| DB[("PostgreSQL<br/>projects, scans,<br/>findings, ai_insights")]
    API -->|Async Worker| ZIP["Hardened ZIP Extractor<br/>(Zip-Slip & symlink guard)"]
    ZIP -->|execFile shell:false| SG["Semgrep CLI<br/>(--json)"]
    SG -->|Findings + 3-line context| DB
    API -->|Redacted prompt + backoff| LLM["Gemini / OpenRouter API"]
    LLM -->|Validated JSON cached| DB
```

### Tech Stack
- **Backend**: Node.js (ESM), Express 5, PostgreSQL (`pg`), `multer` (20 MB `.zip` uploads), `adm-zip` (safe extraction), `helmet`, `cors`, `dotenv`
- **Static Analysis**: Semgrep CLI (`p/javascript`, `p/nodejs`, `p/secrets`) invoked via `child_process.execFile` (`shell: false`)
- **AI Remediation**: Google Gemini (`gemini-2.5-flash`) or OpenRouter (`openrouter/free` auto-router) via native `fetch`
- **Frontend**: Next.js 16 (App Router, Turbopack), React 19, Tailwind CSS v4

See **[AI_DESIGN.md](./AI_DESIGN.md)** for the full prompt engineering, secret redaction, JSON validation, caching, and exponential backoff design.

---

## Repository Structure

```text
AI-Code-Security-Scanner/
├── AI_DESIGN.md                    # AI prompt, redaction, caching & retry design write-up
├── README.md                       # Setup instructions & API reference
├── .gitignore                      # Ignores node_modules, .env*, uploads/*, .next/
├── sample-vulnerable-app/          # Sample Express app with 4 intentional vulnerabilities
│   ├── index.js
│   └── package.json
├── backend/
│   ├── .env.example                # Backend env template (PORT, DATABASE_URL, LLM keys)
│   ├── schema.sql                  # PostgreSQL schema (4 tables, FKs, constraints, indexes)
│   ├── package.json
│   └── src/
│       ├── app.js                  # Express app, middleware & route mounting
│       ├── server.js               # Startup DB check, listener (:5000) & graceful shutdown
│       ├── config/db.js            # PostgreSQL Pool (DATABASE_URL or DB_* vars)
│       ├── controllers/            # project, dashboard, scan & aiInsight controllers
│       ├── middleware/             # uploadMiddleware.js (multer) & errorHandler.js
│       ├── routes/                 # projectRoutes, dashboardRoutes, scanRoutes, findingRoutes
│       ├── services/               # zipService.js & aiService.js
│       ├── utils/                  # validators.js & secretRedactor.js
│       └── workers/scanWorker.js   # Async Semgrep runner & bulk findings insert
└── frontend/
    ├── .env.example                # Frontend env template (NEXT_PUBLIC_API_URL)
    ├── package.json
    └── src/
        ├── app/
        │   ├── layout.js           # Dark-mode shell & persistent Navbar
        │   ├── page.js             # Dashboard (KPIs, severity bars, recent scans)
        │   ├── projects/page.js    # Projects list & Create Project form
        │   ├── projects/[id]/page.js # Project details, ZIP dropzone & live 2.5s polling
        │   └── scans/[id]/page.js  # Findings table, filters, status updates & AI drawer
        ├── components/             # Navbar, StatusBadge, UploadScanCard, AiRemediationDrawer
        └── lib/                    # api.js & format.js
```

---

## Step-by-Step Setup Instructions

### 1. Install Semgrep CLI

```bash
pip install semgrep
semgrep --version
```

> **Windows note:** If `semgrep` is installed inside a virtual environment or WSL and not on your system `PATH`, set `SEMGREP_PATH` in `backend/.env` to its full executable path.

### 2. Create PostgreSQL Database & Apply Schema

Create a PostgreSQL database (for example `ai_security_scanner`), then apply **`backend/schema.sql`**:

```bash
createdb ai_security_scanner
psql -U postgres -d ai_security_scanner -f backend/schema.sql
```

This creates 4 tables (`projects`, `scans`, `findings`, `ai_insights`) with foreign keys (`ON DELETE CASCADE`), `CHECK`/`UNIQUE` constraints, and query indexes. The schema file is idempotent (`IF NOT EXISTS`).

### 3. Configure & Start the Express Backend (Port 5000)

```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env` with your PostgreSQL credentials (`DATABASE_URL` or `DB_HOST`/`DB_PORT`/`DB_USER`/`DB_PASSWORD`/`DB_NAME`) and either a Gemini (`GEMINI_API_KEY`) or OpenRouter (`OPENROUTER_API_KEY`) key.

Start the backend:

```bash
npm start
# Or for development auto-reload:
npm run dev
```

You should see:
```text
PostgreSQL connected successfully!
Database connected at: ...
Server running on http://localhost:5000
```

### 4. Configure & Start the Next.js Frontend (Port 3000)

In a second terminal:

```bash
cd frontend
npm install
cp .env.example .env.local
```

Verify `frontend/.env.local` contains:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
```

Start the frontend:

```bash
npm run dev
```

Open **http://localhost:3000** in your browser.

---

## API Endpoint Reference

All responses follow a consistent JSON envelope (`{ "success": true, "data": ... }` on success, `{ "success": false, "message": "..." }` on error).

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health check endpoint |
| `GET` | `/api/dashboard/stats` | Total projects, scans, successful/failed counts, total vulnerabilities, severity breakdown, and recent 5 scans |
| `POST` | `/api/projects` | Create a project (`{ "name": "...", "description": "..." }`) |
| `GET` | `/api/projects` | List all projects ordered newest-first with `total_scans` |
| `GET` | `/api/projects/:id` | Get a project and its scan history (`total_findings` per scan) |
| `POST` | `/api/projects/:id/scans` | Upload a `.zip` file (`multipart/form-data`, field name **`file`**, max 20 MB); returns **`202 Accepted`** with `scan_id` and launches async Semgrep worker |
| `GET` | `/api/scans/:id` | Get scan status (`Pending`, `Running`, `Completed`, `Failed`), metadata, `error_message`, and `total_findings` |
| `GET` | `/api/scans/:id/findings` | List findings for a scan ordered by severity (`Error` → `Warning` → `Info`), including `ai_insight` via `LEFT JOIN`. Optional filters: `?severity=Error\|Warning\|Info` and `?status=Open\|Resolved\|Ignored` |
| `PATCH` | `/api/findings/:id` | Update finding triage status (`{ "status": "Open" \| "Resolved" \| "Ignored" }`) |
| `GET` | `/api/findings/:id/ai-insight` | Retrieve cached AI insight for a finding (`404` if not yet generated) |
| `POST` | `/api/findings/:id/ai-insight` | Generate AI explanation & fix (or return cached insight). Pass `?force=true` or `{ "force": true }` to regenerate |

> **Design note on AI routes:** Instead of splitting into separate `/ai/explain`, `/ai/fix`, and `/ai` endpoints, SentinelScan combines `explanation`, `impact`, `fixed_code`, and `fix_rationale` into one structured JSON call (`POST /api/findings/:id/ai-insight`) with `GET /api/findings/:id/ai-insight` for cache reads. This cuts free-tier LLM rate-limit usage in half and keeps the explanation and suggested fix consistent.

---

## Security Controls Implemented

- **Parameterized SQL Queries**: Every database operation uses `$1, $2, ...` placeholders to prevent SQL injection.
- **Strict Input Validation**: Positive integer ID checks, length/type validation, enum allowlists for severities and statuses, and malformed JSON handling.
- **Hardened ZIP Uploads**:
  - `.zip` extension, MIME allowlist, **20 MB** size cap, random UUID storage filenames, and ZIP magic-byte verification (`PK\x03\x04` / `PK\x05\x06` / `PK\x07\x08`).
  - Pre-extraction **Zip-Slip / Path Traversal** checks rejecting null bytes, absolute paths, drive letters, and paths escaping `targetDir`.
  - POSIX **symlink entry rejection** and zip-bomb limits (`5000` max entries, `100 MB` max uncompressed bytes).
  - Always deletes temporary ZIP files and extracted scan folders inside a `finally` block.
- **Safe Subprocess Execution**: Semgrep is called via `child_process.execFile` with `shell: false` (immune to command injection).
- **Pre-LLM Secret Redaction**: `backend/src/utils/secretRedactor.js` strips API keys, JWTs, passwords, private keys, and connection strings before calling Gemini or OpenRouter.
- **HTTP Hardening**: `helmet`, `cors`, and `express.json({ limit: "1mb" })`.

---

## Testing & Demo Workflow (`sample-vulnerable-app/`)

A small intentionally vulnerable Express project is included in `sample-vulnerable-app/` containing 4 synthetic issues (SQL injection, command injection via `child_process.exec`, `eval()`, and a hardcoded demo secret token):

1. Zip the contents of `sample-vulnerable-app/`:
   - **Windows PowerShell**: `Compress-Archive -Path sample-vulnerable-app\* -DestinationPath sample-vulnerable-app.zip -Force`
   - **macOS / Linux**: `cd sample-vulnerable-app && zip -r ../sample-vulnerable-app.zip .`
2. Open **http://localhost:3000/projects**, create a project, and open it.
3. Upload `sample-vulnerable-app.zip` in the **Upload Node.js Project (.zip)** dropzone.
4. Watch the live `Pending` → `Running` → `Completed` polling indicator, then click **View Findings**.
5. Filter findings by severity/status, update a triage status, and click **AI Explain & Fix** to view the redacted analysis, before/after diff, and copyable fix.

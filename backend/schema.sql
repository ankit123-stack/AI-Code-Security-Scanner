-- AI Code Security Scanning Platform - PostgreSQL Schema
-- Safe to re-run (uses IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS projects (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL CHECK (btrim(name) <> ''),
    description TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS scans (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'Pending'
        CHECK (status IN ('Pending', 'Running', 'Completed', 'Failed')),
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS findings (
    id SERIAL PRIMARY KEY,
    scan_id INTEGER NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
    rule_id VARCHAR(100) NOT NULL,
    title VARCHAR(255) NOT NULL,
    severity VARCHAR(20) NOT NULL
        CHECK (severity IN ('Error', 'Warning', 'Info')),
    file_path TEXT NOT NULL,
    line_number INTEGER CHECK (line_number IS NULL OR line_number > 0),
    code_snippet TEXT,
    description TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'Open'
        CHECK (status IN ('Open', 'Resolved', 'Ignored')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_insights (
    id SERIAL PRIMARY KEY,
    finding_id INTEGER NOT NULL UNIQUE REFERENCES findings(id) ON DELETE CASCADE,
    explanation TEXT NOT NULL,
    impact TEXT,
    fixed_code TEXT,
    fix_rationale TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for listing, filtering, joins, and dashboard aggregations
CREATE INDEX IF NOT EXISTS idx_projects_created_at
    ON projects (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_scans_project_created
    ON scans (project_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_scans_status
    ON scans (status);

CREATE INDEX IF NOT EXISTS idx_scans_created_at
    ON scans (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_findings_scan_id
    ON findings (scan_id);

CREATE INDEX IF NOT EXISTS idx_findings_severity
    ON findings (severity);

CREATE INDEX IF NOT EXISTS idx_findings_status
    ON findings (status);

CREATE INDEX IF NOT EXISTS idx_findings_scan_severity
    ON findings (scan_id, severity);

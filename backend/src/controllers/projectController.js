import pool from "../config/db.js";

const MAX_NAME_LENGTH = 255;
const MAX_DESCRIPTION_LENGTH = 2000;

const parsePositiveIntId = (rawId) => {
    if (!/^\d+$/.test(rawId)) {
        return null;
    }
    const parsed = Number(rawId);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
        return null;
    }
    return parsed;
};

/**
 * POST /api/projects
 * Create a new project after validating name and description.
 */
export const createProject = async (req, res, next) => {
    try {
        const { name, description } = req.body ?? {};
        const errors = [];

        if (typeof name !== "string" || name.trim().length === 0) {
            errors.push("name is required and must be a non-empty string.");
        } else if (name.trim().length > MAX_NAME_LENGTH) {
            errors.push(`name must not exceed ${MAX_NAME_LENGTH} characters.`);
        }

        if (typeof description !== "string" || description.trim().length === 0) {
            errors.push("description is required and must be a non-empty string.");
        } else if (description.trim().length > MAX_DESCRIPTION_LENGTH) {
            errors.push(
                `description must not exceed ${MAX_DESCRIPTION_LENGTH} characters.`
            );
        }

        if (errors.length > 0) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors,
            });
        }

        const result = await pool.query(
            `INSERT INTO projects (name, description)
             VALUES ($1, $2)
             RETURNING id, name, description, created_at`,
            [name.trim(), description.trim()]
        );

        return res.status(201).json({
            success: true,
            message: "Project created successfully",
            data: result.rows[0],
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/projects
 * List all projects ordered by newest first, including total scan count.
 */
export const getProjects = async (req, res, next) => {
    try {
        const result = await pool.query(
            `SELECT
                p.id,
                p.name,
                p.description,
                p.created_at,
                COUNT(s.id)::int AS total_scans
             FROM projects p
             LEFT JOIN scans s ON s.project_id = p.id
             GROUP BY p.id
             ORDER BY p.created_at DESC, p.id DESC`
        );

        return res.status(200).json({
            success: true,
            count: result.rows.length,
            data: result.rows,
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/projects/:id
 * Get a single project's details along with its scan history.
 */
export const getProjectById = async (req, res, next) => {
    try {
        const projectId = parsePositiveIntId(req.params.id);
        if (projectId === null) {
            return res.status(400).json({
                success: false,
                message: "Invalid project ID. Must be a positive integer.",
            });
        }

        const [projectResult, scansResult] = await Promise.all([
            pool.query(
                `SELECT id, name, description, created_at
                 FROM projects
                 WHERE id = $1`,
                [projectId]
            ),
            pool.query(
                `SELECT
                    s.id,
                    s.project_id,
                    s.status,
                    s.error_message,
                    s.created_at,
                    s.completed_at,
                    COUNT(f.id)::int AS total_findings
                 FROM scans s
                 LEFT JOIN findings f ON f.scan_id = s.id
                 WHERE s.project_id = $1
                 GROUP BY s.id
                 ORDER BY s.created_at DESC, s.id DESC`,
                [projectId]
            ),
        ]);

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Project not found",
            });
        }

        return res.status(200).json({
            success: true,
            data: {
                ...projectResult.rows[0],
                total_scans: scansResult.rows.length,
                scans: scansResult.rows,
            },
        });
    } catch (error) {
        return next(error);
    }
};

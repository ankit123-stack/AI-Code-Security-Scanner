import pool from "../config/db.js";

/**
 * GET /api/dashboard/stats
 * Return platform-wide counts, vulnerabilities grouped by severity, and recent 5 scans.
 */
export const getDashboardStats = async (req, res, next) => {
    try {
        const [
            projectsCountResult,
            scansStatsResult,
            findingsCountResult,
            severityResult,
            recentScansResult,
        ] = await Promise.all([
            pool.query(`SELECT COUNT(*)::int AS total_projects FROM projects`),
            pool.query(
                `SELECT
                    COUNT(*)::int AS total_scans,
                    COUNT(*) FILTER (WHERE status = 'Completed')::int AS successful_scans,
                    COUNT(*) FILTER (WHERE status = 'Failed')::int AS failed_scans
                 FROM scans`
            ),
            pool.query(
                `SELECT COUNT(*)::int AS total_vulnerabilities FROM findings`
            ),
            pool.query(
                `SELECT severity, COUNT(*)::int AS count
                 FROM findings
                 GROUP BY severity`
            ),
            pool.query(
                `SELECT
                    s.id,
                    s.project_id,
                    p.name AS project_name,
                    s.status,
                    s.error_message,
                    s.created_at,
                    s.completed_at,
                    COUNT(f.id)::int AS total_findings
                 FROM scans s
                 JOIN projects p ON p.id = s.project_id
                 LEFT JOIN findings f ON f.scan_id = s.id
                 GROUP BY s.id, p.name
                 ORDER BY s.created_at DESC, s.id DESC
                 LIMIT 5`
            ),
        ]);

        const vulnerabilitiesBySeverity = {
            Error: 0,
            Warning: 0,
            Info: 0,
        };

        for (const row of severityResult.rows) {
            if (Object.hasOwn(vulnerabilitiesBySeverity, row.severity)) {
                vulnerabilitiesBySeverity[row.severity] = row.count;
            }
        }

        const scanStats = scansStatsResult.rows[0];

        return res.status(200).json({
            success: true,
            data: {
                total_projects: projectsCountResult.rows[0].total_projects,
                total_scans: scanStats.total_scans,
                successful_scans: scanStats.successful_scans,
                failed_scans: scanStats.failed_scans,
                total_vulnerabilities:
                    findingsCountResult.rows[0].total_vulnerabilities,
                vulnerabilities_by_severity: vulnerabilitiesBySeverity,
                recent_scans: recentScansResult.rows,
            },
        });
    } catch (error) {
        return next(error);
    }
};

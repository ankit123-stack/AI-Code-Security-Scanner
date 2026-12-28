import pool from "../config/db.js";
import { generateSecurityInsight } from "../services/aiService.js";
import { parsePositiveIntId } from "../utils/validators.js";

/**
 * GET /api/findings/:id/ai-insight
 * Retrieve the cached AI insight for a finding, if one exists.
 */
export const getAiInsight = async (req, res, next) => {
    try {
        const findingId = parsePositiveIntId(req.params.id);
        if (findingId === null) {
            return res.status(400).json({
                success: false,
                message: "Invalid finding ID. Must be a positive integer.",
            });
        }

        const findingCheck = await pool.query(
            `SELECT id FROM findings WHERE id = $1`,
            [findingId]
        );
        if (findingCheck.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Finding not found",
            });
        }

        const insightResult = await pool.query(
            `SELECT id, finding_id, explanation, impact, fixed_code, fix_rationale, created_at
             FROM ai_insights
             WHERE finding_id = $1`,
            [findingId]
        );

        if (insightResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "AI insight not generated yet for this finding",
            });
        }

        return res.status(200).json({
            success: true,
            cached: true,
            data: insightResult.rows[0],
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/findings/:id/ai-insight
 * Generate (or return cached) AI security explanation and remediation for a finding.
 * Pass ?force=true or { "force": true } to regenerate an existing insight.
 */
export const createOrGetAiInsight = async (req, res, next) => {
    try {
        const findingId = parsePositiveIntId(req.params.id);
        if (findingId === null) {
            return res.status(400).json({
                success: false,
                message: "Invalid finding ID. Must be a positive integer.",
            });
        }

        const forceRegenerate =
            req.query.force === "true" || req.body?.force === true;

        const findingResult = await pool.query(
            `SELECT id, scan_id, rule_id, title, severity, file_path, line_number, code_snippet, description, status
             FROM findings
             WHERE id = $1`,
            [findingId]
        );

        if (findingResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Finding not found",
            });
        }

        const existingResult = await pool.query(
            `SELECT id, finding_id, explanation, impact, fixed_code, fix_rationale, created_at
             FROM ai_insights
             WHERE finding_id = $1`,
            [findingId]
        );

        const hadExisting = existingResult.rows.length > 0;
        if (hadExisting && !forceRegenerate) {
            return res.status(200).json({
                success: true,
                cached: true,
                data: existingResult.rows[0],
            });
        }

        const insight = await generateSecurityInsight(findingResult.rows[0]);

        const upsertResult = await pool.query(
            `INSERT INTO ai_insights (finding_id, explanation, impact, fixed_code, fix_rationale, created_at)
             VALUES ($1, $2, $3, $4, $5, NOW())
             ON CONFLICT (finding_id) DO UPDATE SET
                explanation = EXCLUDED.explanation,
                impact = EXCLUDED.impact,
                fixed_code = EXCLUDED.fixed_code,
                fix_rationale = EXCLUDED.fix_rationale,
                created_at = NOW()
             RETURNING id, finding_id, explanation, impact, fixed_code, fix_rationale, created_at`,
            [
                findingId,
                insight.explanation,
                insight.impact,
                insight.fixed_code,
                insight.fix_rationale,
            ]
        );

        return res.status(hadExisting ? 200 : 201).json({
            success: true,
            cached: false,
            provider: insight.provider,
            model: insight.model,
            data: upsertResult.rows[0],
        });
    } catch (error) {
        return next(error);
    }
};


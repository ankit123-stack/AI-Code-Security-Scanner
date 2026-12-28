import { Router } from "express";
import { updateFindingStatus } from "../controllers/scanController.js";
import {
    getAiInsight,
    createOrGetAiInsight,
} from "../controllers/aiInsightController.js";

const router = Router();

router.patch("/:id", updateFindingStatus);
router.get("/:id/ai-insight", getAiInsight);
router.post("/:id/ai-insight", createOrGetAiInsight);

export default router;

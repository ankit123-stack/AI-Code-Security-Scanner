import { Router } from "express";
import { getScanById, getScanFindings } from "../controllers/scanController.js";

const router = Router();

router.get("/:id", getScanById);
router.get("/:id/findings", getScanFindings);

export default router;

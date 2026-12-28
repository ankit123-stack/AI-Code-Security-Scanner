import { Router } from "express";
import { updateFindingStatus } from "../controllers/scanController.js";

const router = Router();

router.patch("/:id", updateFindingStatus);

export default router;

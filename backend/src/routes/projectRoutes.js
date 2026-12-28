import { Router } from "express";
import {
    createProject,
    getProjects,
    getProjectById,
} from "../controllers/projectController.js";
import {
    ensureProjectExists,
    uploadAndStartScan,
} from "../controllers/scanController.js";
import { uploadZipSingle } from "../middleware/uploadMiddleware.js";

const router = Router();

router.post("/", createProject);
router.get("/", getProjects);
router.get("/:id", getProjectById);
router.post("/:id/scans", ensureProjectExists, uploadZipSingle, uploadAndStartScan);

export default router;

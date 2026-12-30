import express from "express";
import {
    getAdmins,
    createAdmin,
    updateAdmin,
    toggleAdminStatus,
    getActivityLogs
} from "../controllers/adminController.js";
import protect from "../middleware/authMiddleware.js";
import adminOnly, { superAdminOnly } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get("/activity-logs", protect, adminOnly, getActivityLogs);
router.get("/", protect, adminOnly, getAdmins);
router.post("/", protect, superAdminOnly, createAdmin);
router.put("/:id", protect, superAdminOnly, updateAdmin);
router.patch("/:id/status", protect, superAdminOnly, toggleAdminStatus);

export default router;

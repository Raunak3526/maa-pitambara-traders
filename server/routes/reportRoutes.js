import express from "express";
import {
    getReportData,
    exportReportExcel
} from "../controllers/reportController.js";
import protect from "../middleware/authMiddleware.js";
import adminOnly from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get("/export/excel", protect, adminOnly, exportReportExcel);
router.get("/", protect, adminOnly, getReportData);

export default router;

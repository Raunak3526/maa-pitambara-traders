import express from "express";
import { getAnalytics } from "../controllers/analyticsController.js";
import protect from "../middleware/authMiddleware.js";
import adminOnly from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get("/", protect, adminOnly, getAnalytics);

export default router;

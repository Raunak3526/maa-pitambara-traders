import express from "express";
import {
    getShopSettings,
    updateShopSettings
} from "../controllers/settingsController.js";
import protect from "../middleware/authMiddleware.js";
import adminOnly from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get("/", protect, getShopSettings);
router.put("/", protect, adminOnly, updateShopSettings);

export default router;

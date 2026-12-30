import express from "express";

import {
    createPurchase , getPurchases
} from "../controllers/purchaseController.js";

import protect from "../middleware/authMiddleware.js";
import adminOnly from "../middleware/roleMiddleware.js";

const router = express.Router();

router.post("/", protect, adminOnly, createPurchase);
router.get("/", protect, adminOnly, getPurchases);

export default router;
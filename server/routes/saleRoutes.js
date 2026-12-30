import express from "express";

import {
    createSale , getSales , getMySales
} from "../controllers/saleController.js";

import protect from "../middleware/authMiddleware.js";
import adminOnly from "../middleware/roleMiddleware.js";

const router = express.Router();

router.post("/", protect, adminOnly, createSale);
router.get("/", protect, adminOnly, getSales);
router.get("/my-sales", protect, getMySales);

export default router;
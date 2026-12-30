import express from "express";

import {
    createPayment,
    getPayments,
    getMyPayments
} from "../controllers/paymentController.js";

import protect from "../middleware/authMiddleware.js";
import adminOnly from "../middleware/roleMiddleware.js";

const router = express.Router();

router.post("/", protect, adminOnly, createPayment);

router.get("/", protect, adminOnly, getPayments);

router.get("/my-payments", protect, getMyPayments);

export default router;
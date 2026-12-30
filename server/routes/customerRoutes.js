import express from "express";
import {
    getCustomers,
    createCustomer,
    updateCustomer,
    getCustomerBalance,
    getCustomerProfile
} from "../controllers/customerController.js";
import protect from "../middleware/authMiddleware.js";
import adminOnly from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get("/", protect, adminOnly, getCustomers);
router.post("/", protect, adminOnly, createCustomer);
router.get("/:id/profile", protect, adminOnly, getCustomerProfile);
router.get("/:id/balance", protect, adminOnly, getCustomerBalance);
router.put("/:id", protect, adminOnly, updateCustomer);

export default router;

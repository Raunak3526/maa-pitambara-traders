import express from "express";
import {
    createExpense,
    getExpenses,
    deleteExpense
} from "../controllers/expenseController.js";
import protect from "../middleware/authMiddleware.js";
import adminOnly from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get("/", protect, adminOnly, getExpenses);
router.post("/", protect, adminOnly, createExpense);
router.delete("/:id", protect, adminOnly, deleteExpense);

export default router;

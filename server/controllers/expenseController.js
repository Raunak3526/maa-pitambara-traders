import Expense from "../models/Expense.js";
import { resolveDateRange, roundMoney } from "../utils/money.js";
import {
    EXPENSE_CATEGORIES,
    isPositiveNumber,
    PAYMENT_METHODS
} from "../utils/validators.js";
import { recordAudit } from "../utils/audit.js";

export const createExpense = async (req, res) => {
    try {
        const {
            title,
            amount,
            category,
            paymentMethod,
            expenseDate,
            description,
            referenceId
        } = req.body;

        if (!title?.trim() || amount === undefined) {
            return res.status(400).json({
                success: false,
                message: "Expense title and amount are required"
            });
        }

        if (!isPositiveNumber(amount)) {
            return res.status(400).json({
                success: false,
                message: "Expense amount must be greater than 0"
            });
        }

        const cat = EXPENSE_CATEGORIES.includes(category) ? category : "OTHER";
        const method = PAYMENT_METHODS.includes(paymentMethod) ? paymentMethod : "CASH";

        const expense = await Expense.create({
            title: title.trim(),
            amount: roundMoney(amount),
            category: cat,
            paymentMethod: method,
            expenseDate: expenseDate ? new Date(expenseDate) : new Date(),
            description: description ? description.trim() : "",
            referenceId: referenceId ? referenceId.trim() : "",
            createdBy: req.user._id
        });

        await recordAudit({
            actor: req.user._id,
            action: "EXPENSE_CREATED",
            module: "Expenses",
            description: `Expense added: ${expense.title} (₹${expense.amount})`,
            entityType: "Expense",
            entityId: expense._id,
            after: {
                title: expense.title,
                amount: expense.amount,
                category: expense.category,
                paymentMethod: expense.paymentMethod
            },
            req
        });

        res.status(201).json({
            success: true,
            message: "Expense recorded successfully",
            expense
        });
    } catch (error) {
        console.error("Create expense error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to record expense"
        });
    }
};

export const getExpenses = async (req, res) => {
    try {
        const { preset, startDate, endDate, category } = req.query;
        const filter = {};

        if (preset || startDate || endDate) {
            const range = resolveDateRange(preset || "custom", startDate, endDate);
            filter.expenseDate = { $gte: range.start, $lte: range.end };
        }
        if (category && EXPENSE_CATEGORIES.includes(category)) {
            filter.category = category;
        }

        const expenses = await Expense.find(filter)
            .populate("createdBy", "name")
            .sort({ expenseDate: -1, createdAt: -1 });

        const totalAmount = roundMoney(
            expenses.reduce((sum, e) => sum + (e.amount || 0), 0)
        );

        const byCategory = {};
        for (const e of expenses) {
            byCategory[e.category] = roundMoney((byCategory[e.category] || 0) + e.amount);
        }

        res.json({
            success: true,
            count: expenses.length,
            totalAmount,
            byCategory,
            expenses
        });
    } catch (error) {
        console.error("Get expenses error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch expenses"
        });
    }
};

export const deleteExpense = async (req, res) => {
    try {
        const expense = await Expense.findByIdAndDelete(req.params.id);
        if (!expense) {
            return res.status(404).json({
                success: false,
                message: "Expense not found"
            });
        }

        await recordAudit({
            actor: req.user._id,
            action: "EXPENSE_DELETED",
            entityType: "Expense",
            entityId: expense._id,
            before: {
                title: expense.title,
                amount: expense.amount,
                category: expense.category
            },
            req
        });

        res.json({
            success: true,
            message: "Expense deleted successfully"
        });
    } catch (error) {
        console.error("Delete expense error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to delete expense"
        });
    }
};

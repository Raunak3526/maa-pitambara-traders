import express from "express";
import {
    createInvoice,
    createManualAmountSale,
    getInvoices,
    getInvoiceById,
    getMyInvoices
} from "../controllers/invoiceController.js";
import protect from "../middleware/authMiddleware.js";
import adminOnly from "../middleware/roleMiddleware.js";

const router = express.Router();

router.post("/", protect, adminOnly, createInvoice);
router.post("/manual-sale", protect, adminOnly, createManualAmountSale);
router.get("/my-invoices", protect, getMyInvoices);
router.get("/", protect, adminOnly, getInvoices);
router.get("/:id", protect, getInvoiceById);

export default router;

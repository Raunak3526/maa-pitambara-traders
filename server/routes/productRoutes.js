import express from "express";
import {
    createProduct,
    getProducts,
    getProductById,
    updateProduct,
    deleteProduct,
    adjustStock,
    getProductStockHistory
} from "../controllers/productController.js";
import protect from "../middleware/authMiddleware.js";
import adminOnly from "../middleware/roleMiddleware.js";

const router = express.Router();

router.post("/", protect, adminOnly, createProduct);
router.get("/", protect, getProducts);
router.get("/:id", protect, getProductById);
router.put("/:id", protect, adminOnly, updateProduct);
router.post("/:id/adjust-stock", protect, adminOnly, adjustStock);
router.get("/:id/stock-history", protect, adminOnly, getProductStockHistory);
router.delete("/:id", protect, adminOnly, deleteProduct);

export default router;

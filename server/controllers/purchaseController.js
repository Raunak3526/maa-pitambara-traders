import mongoose from "mongoose";
import Purchase from "../models/Purchase.js";
import Product from "../models/Product.js";
import { roundMoney, roundQty } from "../utils/money.js";
import { logStockTransaction } from "../utils/stock.js";
import { recordAudit } from "../utils/audit.js";

export const createPurchase = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        session.startTransaction();

        const {
            productId,
            quantity,
            purchasePrice,
            supplier,
            purchaseDate,
            notes
        } = req.body;

        if (!productId || quantity === undefined || purchasePrice === undefined) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Product, quantity and purchase price are required"
            });
        }

        const qty = roundQty(quantity);
        const price = roundMoney(purchasePrice);

        if (!Number.isFinite(qty) || !Number.isFinite(price) || qty <= 0 || price < 0) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Invalid quantity or purchase price"
            });
        }

        const product = await Product.findById(productId).session(session);

        if (!product || !product.isActive) {
            await session.abortTransaction();
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        const [purchase] = await Purchase.create(
            [
                {
                    product: productId,
                    quantity: qty,
                    remainingQuantity: qty,
                    purchasePrice: price,
                    supplier: supplier ? supplier.trim() : "",
                    purchaseDate: purchaseDate || Date.now(),
                    notes: notes ? notes.trim() : "",
                    createdBy: req.user?._id || null
                }
            ],
            { session }
        );

        const stockBefore = roundQty(product.stockQuantity);
        const stockAfter = roundQty(stockBefore + qty);
        product.stockQuantity = stockAfter;
        product.purchasePrice = price;

        await product.save({ session });

        await logStockTransaction({
            productId: product._id,
            type: "PURCHASE",
            quantityChange: qty,
            stockBefore,
            stockAfter,
            unitCost: price,
            referenceModel: "Purchase",
            referenceId: purchase._id,
            note: supplier ? `Restock from ${supplier.trim()}` : "Stock purchase",
            createdBy: req.user?._id || null,
            session
        });

        await session.commitTransaction();

        await recordAudit({
            actor: req.user?._id || null,
            action: "PURCHASE_CREATED",
            module: "Purchases",
            description: `Stock purchase: ${product.name} (+${qty} ${product.unit} @ ₹${price})`,
            entityType: "Purchase",
            entityId: purchase._id,
            after: {
                product: product.name,
                quantity: qty,
                unit: product.unit,
                purchasePrice: price,
                supplier: purchase.supplier
            },
            req
        });

        res.status(201).json({
            success: true,
            message: "Purchase added successfully",
            purchase,
            currentStock: product.stockQuantity
        });
    } catch (error) {
        await session.abortTransaction();
        console.error("Create purchase error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to add purchase"
        });
    } finally {
        await session.endSession();
    }
};

export const getPurchases = async (req, res) => {
    try {
        const purchases = await Purchase.find()
            .populate("product", "name category unit sku")
            .populate("createdBy", "name adminId")
            .sort({ purchaseDate: -1, createdAt: -1 });

        res.json({
            success: true,
            count: purchases.length,
            purchases
        });
    } catch (error) {
        console.error("Get purchases error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch purchases"
        });
    }
};

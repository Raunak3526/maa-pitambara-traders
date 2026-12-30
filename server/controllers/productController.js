import mongoose from "mongoose";
import Product from "../models/Product.js";
import Purchase from "../models/Purchase.js";
import StockTransaction from "../models/StockTransaction.js";
import { roundMoney, roundQty } from "../utils/money.js";
import { isNonNegativeNumber, PRODUCT_UNITS } from "../utils/validators.js";
import { logStockTransaction } from "../utils/stock.js";
import { recordAudit } from "../utils/audit.js";

export const createProduct = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        session.startTransaction();

        const {
            name,
            category,
            sku,
            purchasePrice,
            sellingPrice,
            stockQuantity,
            unit,
            lowStockThreshold,
            description,
            image
        } = req.body;

        if (!name || !category || sellingPrice === undefined || !unit) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Name, category, selling price and unit are required"
            });
        }

        if (!PRODUCT_UNITS.includes(unit)) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Invalid product unit"
            });
        }

        if (!isNonNegativeNumber(sellingPrice)) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Selling price must be a non-negative number"
            });
        }

        const costPrice =
            purchasePrice !== undefined && purchasePrice !== ""
                ? roundMoney(purchasePrice)
                : 0;
        const openingStock =
            stockQuantity !== undefined && stockQuantity !== ""
                ? roundQty(stockQuantity)
                : 0;

        if (costPrice < 0 || openingStock < 0) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Purchase price and opening stock cannot be negative"
            });
        }

        const [product] = await Product.create(
            [
                {
                    name: name.trim(),
                    category: category.trim(),
                    sku: sku ? sku.trim().toUpperCase() : "",
                    purchasePrice: costPrice,
                    sellingPrice: roundMoney(sellingPrice),
                    stockQuantity: openingStock,
                    unit,
                    lowStockThreshold:
                        lowStockThreshold !== undefined ? roundQty(lowStockThreshold) : 5,
                    description: description ? description.trim() : "",
                    image: image || "",
                    createdBy: req.user?._id || null,
                    updatedBy: req.user?._id || null
                }
            ],
            { session }
        );

        // Fix existing bug: if opening stock > 0, create an opening FIFO batch so sales succeed
        if (openingStock > 0) {
            const [batch] = await Purchase.create(
                [
                    {
                        product: product._id,
                        quantity: openingStock,
                        remainingQuantity: openingStock,
                        purchasePrice: costPrice,
                        supplier: "Opening Stock",
                        purchaseDate: new Date(),
                        notes: "Initial opening stock recorded on product creation"
                    }
                ],
                { session }
            );

            await logStockTransaction({
                productId: product._id,
                type: "OPENING_STOCK",
                quantityChange: openingStock,
                stockBefore: 0,
                stockAfter: openingStock,
                unitCost: costPrice,
                referenceModel: "Purchase",
                referenceId: batch._id,
                note: "Opening stock on product creation",
                createdBy: req.user?._id || null,
                session
            });
        }

        await session.commitTransaction();

        await recordAudit({
            actor: req.user?._id || null,
            action: "PRODUCT_CREATED",
            module: "Products",
            description: `Product added: ${product.name} (${product.sellingPrice} / ${product.unit})`,
            entityType: "Product",
            entityId: product._id,
            after: {
                name: product.name,
                category: product.category,
                unit: product.unit,
                purchasePrice: product.purchasePrice,
                sellingPrice: product.sellingPrice,
                stockQuantity: product.stockQuantity
            },
            req
        });

        res.status(201).json({
            success: true,
            message: "Product created successfully",
            product
        });
    } catch (error) {
        await session.abortTransaction();
        console.error("Create product error:", error);

        res.status(error.name === "ValidationError" ? 400 : 500).json({
            success: false,
            message: error.message || "Failed to create product"
        });
    } finally {
        await session.endSession();
    }
};

export const getProducts = async (req, res) => {
    try {
        const products = await Product.find({
            isActive: true
        }).sort({ createdAt: -1 });

        res.json({
            success: true,
            count: products.length,
            products
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to fetch products"
        });
    }
};

export const getProductById = async (req, res) => {
    try {
        const product = await Product.findOne({
            _id: req.params.id,
            isActive: true
        });

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        res.json({
            success: true,
            product
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to fetch product"
        });
    }
};

export const updateProduct = async (req, res) => {
    try {
        const product = await Product.findById(req.params.id);

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        const before = {
            name: product.name,
            category: product.category,
            purchasePrice: product.purchasePrice,
            sellingPrice: product.sellingPrice,
            lowStockThreshold: product.lowStockThreshold
        };

        const {
            name,
            category,
            sku,
            purchasePrice,
            sellingPrice,
            unit,
            lowStockThreshold,
            description,
            image,
            isActive
        } = req.body;

        if (name !== undefined) product.name = name.trim();
        if (category !== undefined) product.category = category.trim();
        if (sku !== undefined) product.sku = sku.trim().toUpperCase();
        if (purchasePrice !== undefined && purchasePrice !== "") {
            if (!isNonNegativeNumber(purchasePrice)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid purchase price"
                });
            }
            product.purchasePrice = roundMoney(purchasePrice);
        }
        if (sellingPrice !== undefined) {
            if (!isNonNegativeNumber(sellingPrice)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid selling price"
                });
            }
            product.sellingPrice = roundMoney(sellingPrice);
        }
        if (unit !== undefined) {
            if (!PRODUCT_UNITS.includes(unit)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid product unit"
                });
            }
            product.unit = unit;
        }
        if (lowStockThreshold !== undefined) {
            product.lowStockThreshold = Math.max(0, roundQty(lowStockThreshold));
        }
        if (description !== undefined) product.description = description.trim();
        if (image !== undefined) product.image = image;
        if (isActive !== undefined) product.isActive = isActive;
        product.updatedBy = req.user?._id || null;

        await product.save();

        await recordAudit({
            actor: req.user?._id || null,
            action: "PRODUCT_UPDATED",
            module: "Products",
            description:
                before.sellingPrice !== product.sellingPrice
                    ? `Product price updated: ${product.name} (₹${before.sellingPrice} → ₹${product.sellingPrice})`
                    : `Product updated: ${product.name}`,
            entityType: "Product",
            entityId: product._id,
            before,
            after: {
                name: product.name,
                category: product.category,
                unit: product.unit,
                purchasePrice: product.purchasePrice,
                sellingPrice: product.sellingPrice,
                lowStockThreshold: product.lowStockThreshold
            },
            req
        });

        res.json({
            success: true,
            message: "Product updated successfully",
            product
        });
    } catch (error) {
        console.error("Update product error:", error);

        res.status(error.name === "ValidationError" ? 400 : 500).json({
            success: false,
            message: error.message || "Failed to update product"
        });
    }
};

export const adjustStock = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        session.startTransaction();
        const { quantityChange, reason, unitCost } = req.body;
        const delta = roundQty(quantityChange);

        if (!Number.isFinite(delta) || delta === 0) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Quantity adjustment must be a non-zero number"
            });
        }

        const product = await Product.findById(req.params.id).session(session);
        if (!product || !product.isActive) {
            await session.abortTransaction();
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        const stockBefore = roundQty(product.stockQuantity);
        const stockAfter = roundQty(stockBefore + delta);
        if (stockAfter < 0) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Stock cannot become negative"
            });
        }

        const cost =
            unitCost !== undefined && unitCost !== ""
                ? roundMoney(unitCost)
                : roundMoney(product.purchasePrice || 0);

        if (delta > 0) {
            await Purchase.create(
                [
                    {
                        product: product._id,
                        quantity: delta,
                        remainingQuantity: delta,
                        purchasePrice: cost,
                        supplier: "Stock Adjustment",
                        purchaseDate: new Date(),
                        notes: reason || "Manual stock addition"
                    }
                ],
                { session }
            );
        } else {
            // Deduct from latest remaining batches for downward adjustment
            let toRemove = Math.abs(delta);
            const batches = await Purchase.find({
                product: product._id,
                remainingQuantity: { $gt: 0 }
            })
                .sort({ purchaseDate: -1, createdAt: -1 })
                .session(session);

            for (const batch of batches) {
                if (toRemove <= 0) break;
                const take = roundQty(Math.min(batch.remainingQuantity, toRemove));
                batch.remainingQuantity = roundQty(batch.remainingQuantity - take);
                await batch.save({ session });
                toRemove = roundQty(toRemove - take);
            }
        }

        product.stockQuantity = stockAfter;
        product.updatedBy = req.user._id;
        await product.save({ session });

        await logStockTransaction({
            productId: product._id,
            type: "ADJUSTMENT",
            quantityChange: delta,
            stockBefore,
            stockAfter,
            unitCost: cost,
            note: reason || "Manual stock adjustment",
            createdBy: req.user._id,
            session
        });

        await session.commitTransaction();

        await recordAudit({
            actor: req.user._id,
            action: "STOCK_ADJUSTED",
            module: "Products",
            description: `Stock updated: ${product.name} (${stockBefore} → ${stockAfter} ${product.unit})`,
            entityType: "Product",
            entityId: product._id,
            before: { stockQuantity: stockBefore },
            after: { stockQuantity: stockAfter },
            note: reason || "",
            req
        });

        res.json({
            success: true,
            message: "Stock adjusted successfully",
            product
        });
    } catch (error) {
        await session.abortTransaction();
        console.error("Adjust stock error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to adjust stock"
        });
    } finally {
        await session.endSession();
    }
};

export const getProductStockHistory = async (req, res) => {
    try {
        const transactions = await StockTransaction.find({
            product: req.params.id
        })
            .populate("createdBy", "name role")
            .sort({ createdAt: -1 })
            .limit(200);

        res.json({
            success: true,
            count: transactions.length,
            transactions
        });
    } catch (error) {
        console.error("Get stock history error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch stock history"
        });
    }
};

export const deleteProduct = async (req, res) => {
    try {
        const product = await Product.findById(req.params.id);

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        product.isActive = false;
        product.updatedBy = req.user?._id || null;
        await product.save();

        await recordAudit({
            actor: req.user?._id || null,
            action: "PRODUCT_DELETED",
            module: "Products",
            description: `Product deactivated: ${product.name}`,
            entityType: "Product",
            entityId: product._id,
            before: { name: product.name, isActive: true },
            after: { name: product.name, isActive: false },
            req
        });

        res.json({
            success: true,
            message: "Product deleted successfully"
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to delete product"
        });
    }
};

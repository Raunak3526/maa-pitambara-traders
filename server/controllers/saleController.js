import mongoose from "mongoose";
import Sale from "../models/Sale.js";
import Product from "../models/Product.js";
import Payment from "../models/Payment.js";
import User from "../models/User.js";
import { roundMoney, roundQty } from "../utils/money.js";
import { consumeFifoBatches, logStockTransaction } from "../utils/stock.js";
import { convertToBaseUnit, normalizeUnit } from "../utils/units.js";
import { recordAudit } from "../utils/audit.js";
import { isNonNegativeNumber, isPositiveNumber, PAYMENT_METHODS } from "../utils/validators.js";

export const createSale = async (req, res) => {
    const session = await mongoose.startSession();

    try {
        session.startTransaction();

        const {
            customerId,
            productId,
            quantity,
            saleUnit,
            sellingPrice,
            paidAmount,
            paymentMethod,
            referenceId,
            idempotencyKey,
            notes
        } = req.body;

        if (idempotencyKey) {
            const existing = await Sale.findOne({ idempotencyKey }).session(session);
            if (existing) {
                await session.abortTransaction();
                return res.status(200).json({
                    success: true,
                    duplicate: true,
                    message: "Sale already recorded",
                    sale: existing
                });
            }
        }

        if (
            !customerId ||
            !productId ||
            quantity === undefined ||
            sellingPrice === undefined
        ) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Customer, product, quantity and selling price are required"
            });
        }

        if (!isPositiveNumber(quantity) || !isNonNegativeNumber(sellingPrice)) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Invalid quantity or selling price"
            });
        }

        const rawQty = roundQty(quantity);
        const unitPrice = roundMoney(sellingPrice);
        const method = PAYMENT_METHODS.includes(paymentMethod) ? paymentMethod : "CASH";

        const customer = await User.findById(customerId).session(session);
        if (!customer) {
            await session.abortTransaction();
            return res.status(404).json({
                success: false,
                message: "Customer not found"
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

        const resolvedSaleUnit = saleUnit ? normalizeUnit(saleUnit, product.unit) : product.unit;
        const qty = convertToBaseUnit(rawQty, resolvedSaleUnit, product.unit);

        if (roundQty(product.stockQuantity) < qty) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: `Insufficient stock for ${product.name}. Available: ${product.stockQuantity} ${product.unit}`
            });
        }

        const { totalCost } = await consumeFifoBatches({
            product,
            quantity: qty,
            session
        });

        const totalAmount = roundMoney(qty * unitPrice);
        const finalPaidAmount = roundMoney(paidAmount || 0);

        if (finalPaidAmount < 0 || finalPaidAmount > totalAmount) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Paid amount cannot be negative or greater than total amount"
            });
        }

        const remainingAmount = roundMoney(totalAmount - finalPaidAmount);

        let paymentStatus = "PAID";
        if (finalPaidAmount === 0 && totalAmount > 0) {
            paymentStatus = "CREDIT";
        } else if (finalPaidAmount < totalAmount) {
            paymentStatus = "PARTIAL";
        }

        const profit = roundMoney(totalAmount - totalCost);

        const [sale] = await Sale.create(
            [
                {
                    customer: customerId,
                    saleType: "REGULAR",
                    product: productId,
                    quantity: qty,
                    displayQuantity: rawQty,
                    displayUnit: resolvedSaleUnit,
                    sellingPrice: unitPrice,
                    totalAmount,
                    totalCost,
                    profit,
                    paymentStatus,
                    paidAmount: finalPaidAmount,
                    remainingAmount,
                    idempotencyKey: idempotencyKey || undefined,
                    notes: notes ? notes.trim() : "",
                    createdBy: req.user?._id || null,
                    updatedBy: req.user?._id || null
                }
            ],
            { session }
        );

        if (finalPaidAmount > 0) {
            await Payment.create(
                [
                    {
                        customer: customerId,
                        sale: sale._id,
                        amount: finalPaidAmount,
                        paymentMethod: method,
                        paymentType: "BILL_PAYMENT",
                        referenceId: referenceId ? referenceId.trim() : "",
                        receivedAt: new Date(),
                        recordedBy: req.user?._id || null,
                        notes: notes ? notes.trim() : "Initial sale payment"
                    }
                ],
                { session }
            );
        }

        const stockBefore = roundQty(product.stockQuantity);
        const stockAfter = roundQty(stockBefore - qty);
        product.stockQuantity = stockAfter;
        await product.save({ session });

        await logStockTransaction({
            productId: product._id,
            type: "SALE",
            quantityChange: -qty,
            stockBefore,
            stockAfter,
            unitCost: qty > 0 ? roundMoney(totalCost / qty) : 0,
            referenceModel: "Sale",
            referenceId: sale._id,
            note: `Sale to ${customer.name}`,
            createdBy: req.user?._id || null,
            session
        });

        await session.commitTransaction();

        await recordAudit({
            actor: req.user?._id || null,
            action: "SALE_CREATED",
            module: "Sales",
            description: `Sale created: ${product.name} (${rawQty} ${resolvedSaleUnit}) to ${customer.name} · ₹${totalAmount}`,
            entityType: "Sale",
            entityId: sale._id,
            after: {
                customer: customer.name,
                product: product.name,
                quantity: qty,
                displayQuantity: rawQty,
                displayUnit: resolvedSaleUnit,
                amount: totalAmount,
                paidAmount: finalPaidAmount,
                paymentMethod: method
            },
            req
        });

        res.status(201).json({
            success: true,
            message: "Sale created successfully",
            sale
        });
    } catch (error) {
        await session.abortTransaction();
        console.error("Create sale error:", error);

        res.status(error.status || 500).json({
            success: false,
            message: error.message || "Failed to create sale"
        });
    } finally {
        await session.endSession();
    }
};

export const getSales = async (req, res) => {
    try {
        const sales = await Sale.find()
            .populate("customer", "name email phone address landmark")
            .populate("product", "name category unit")
            .populate("invoice", "invoiceNumber saleType paymentStatus isUnitemized")
            .populate("createdBy", "name adminId")
            .populate("updatedBy", "name adminId")
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            count: sales.length,
            sales
        });
    } catch (error) {
        console.error("Get sales error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch sales"
        });
    }
};

export const getMySales = async (req, res) => {
    try {
        const sales = await Sale.find({
            customer: req.user._id
        })
            .select("-totalCost -profit")
            .populate("product", "name category unit")
            .populate("invoice", "invoiceNumber invoiceDate paymentStatus")
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            count: sales.length,
            sales
        });
    } catch (error) {
        console.error("Get my sales error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch your sales"
        });
    }
};

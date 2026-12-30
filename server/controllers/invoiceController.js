import mongoose from "mongoose";
import Invoice from "../models/Invoice.js";
import Sale from "../models/Sale.js";
import Product from "../models/Product.js";
import Payment from "../models/Payment.js";
import User from "../models/User.js";
import { getOrCreateShopSettings } from "../models/ShopSettings.js";
import { getNextInvoiceNumber } from "../utils/counter.js";
import { roundMoney, roundQty } from "../utils/money.js";
import { consumeFifoBatches, logStockTransaction } from "../utils/stock.js";
import { convertToBaseUnit, normalizeUnit } from "../utils/units.js";
import { isNonNegativeNumber, isPositiveNumber, PAYMENT_METHODS } from "../utils/validators.js";
import { recordAudit } from "../utils/audit.js";

/**
 * Create a multi-item Invoice (REGULAR customer bill or QUICK_SALE walk-in bill).
 * Supports discount, split payments (Cash + UPI + Online + Bank Transfer + Other + Udhaar),
 * idempotency key, FIFO cost calculation, stock ledger, and immutable shop/customer snapshots.
 */
export const createInvoice = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        session.startTransaction();

        const {
            saleType = "REGULAR",
            customerId,
            items,
            discount = 0,
            payments = [],
            notes = "",
            idempotencyKey
        } = req.body;

        if (idempotencyKey) {
            const existing = await Invoice.findOne({ idempotencyKey })
                .populate("customer", "name phone address landmark email")
                .session(session);
            if (existing) {
                await session.abortTransaction();
                return res.status(200).json({
                    success: true,
                    duplicate: true,
                    message: "Invoice already created",
                    invoice: existing
                });
            }
        }

        const isQuickSale = saleType === "QUICK_SALE";

        if (!Array.isArray(items) || items.length === 0) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Please add at least one product to the bill"
            });
        }

        let customer = null;
        if (!isQuickSale) {
            if (!customerId) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: "Please select a customer for regular billing"
                });
            }
            customer = await User.findOne({
                _id: customerId,
                role: "CUSTOMER",
                isActive: true
            }).session(session);
            if (!customer) {
                await session.abortTransaction();
                return res.status(404).json({
                    success: false,
                    message: "Customer not found"
                });
            }
        }

        const discountAmount = roundMoney(discount || 0);
        if (!isNonNegativeNumber(discountAmount)) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Invalid discount amount"
            });
        }

        // Validate and normalize split payments
        const cleanSplits = [];
        if (Array.isArray(payments)) {
            for (const p of payments) {
                const amt = roundMoney(p?.amount || 0);
                if (amt <= 0) continue;
                const method = PAYMENT_METHODS.includes(p?.method) ? p.method : "CASH";
                cleanSplits.push({
                    method,
                    amount: amt,
                    referenceId: p?.referenceId ? String(p.referenceId).trim() : ""
                });
            }
        }

        // Compute product lines and deduct FIFO batches
        const preparedItems = [];
        let subtotal = 0;

        for (const rawItem of items) {
            const productId = rawItem.productId || rawItem.product;
            const rawQty = roundQty(rawItem.quantity);

            if (!productId || !isPositiveNumber(rawQty)) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: "Every item must have a valid product and positive quantity"
                });
            }

            const product = await Product.findById(productId).session(session);
            if (!product || !product.isActive) {
                await session.abortTransaction();
                return res.status(404).json({
                    success: false,
                    message: "One or more selected products were not found"
                });
            }

            const resolvedSaleUnit = rawItem.saleUnit
                ? normalizeUnit(rawItem.saleUnit, product.unit)
                : product.unit;
            const qty = convertToBaseUnit(rawQty, resolvedSaleUnit, product.unit);

            if (roundQty(product.stockQuantity) < qty) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: `Insufficient stock for "${product.name}". Available: ${product.stockQuantity} ${product.unit}`
                });
            }

            const unitPrice =
                rawItem.unitPrice !== undefined && rawItem.unitPrice !== ""
                    ? roundMoney(rawItem.unitPrice)
                    : roundMoney(product.sellingPrice);

            if (!isNonNegativeNumber(unitPrice)) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: `Invalid selling price for "${product.name}"`
                });
            }

            const { totalCost, averageUnitCost } = await consumeFifoBatches({
                product,
                quantity: qty,
                session
            });

            const lineTotal = roundMoney(qty * unitPrice);
            subtotal = roundMoney(subtotal + lineTotal);

            const stockBefore = roundQty(product.stockQuantity);
            const stockAfter = roundQty(stockBefore - qty);
            product.stockQuantity = stockAfter;
            await product.save({ session });

            preparedItems.push({
                product,
                stockBefore,
                stockAfter,
                name: product.name,
                unit: product.unit,
                quantity: qty,
                displayQuantity: rawQty,
                displayUnit: resolvedSaleUnit,
                unitPrice,
                unitCost: averageUnitCost,
                lineTotal,
                totalCost
            });
        }

        if (discountAmount > subtotal) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Discount cannot exceed subtotal"
            });
        }

        const finalAmount = roundMoney(subtotal - discountAmount);
        const totalPaid = roundMoney(cleanSplits.reduce((sum, s) => sum + s.amount, 0));

        if (totalPaid > finalAmount + 0.001) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: `Total paid (₹${totalPaid}) cannot exceed final bill amount (₹${finalAmount})`
            });
        }

        // Quick sales cannot generate Udhaar
        const remainingAmount = roundMoney(Math.max(0, finalAmount - totalPaid));
        if (isQuickSale && remainingAmount > 0) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Quick Sale requires full payment. Use regular billing for Udhaar."
            });
        }

        const paymentStatus =
            remainingAmount <= 0
                ? "PAID"
                : totalPaid <= 0
                  ? "UNPAID"
                  : "PARTIAL";

        const settings = await getOrCreateShopSettings();
        const invoiceNumber = await getNextInvoiceNumber(
            settings.invoicePrefix || "MPT",
            session
        );

        const invoiceDate = new Date();
        const totalCostAll = roundMoney(
            preparedItems.reduce((sum, i) => sum + i.totalCost, 0)
        );
        const grossProfit = roundMoney(finalAmount - totalCostAll);

        // Create invoice shell first to get its _id for Sale & Payment references
        const [invoice] = await Invoice.create(
            [
                {
                    invoiceNumber,
                    saleType: isQuickSale ? "QUICK_SALE" : "REGULAR",
                    customer: customer ? customer._id : null,
                    customerSnapshot: customer
                        ? {
                              name: customer.name,
                              phone: customer.phone,
                              address: customer.address || "",
                              landmark: customer.landmark || ""
                          }
                        : {
                              name: "Walk-in Customer",
                              phone: "",
                              address: "",
                              landmark: ""
                          },
                    shopSnapshot: {
                        shopName: settings.shopName || "MAA PITAMBARA TRADERS",
                        shopNameHi: settings.shopNameHi || "माँ पीताम्बरा ट्रेडर्स",
                        address: settings.address || "",
                        phone: settings.phone || "",
                        gstin: settings.gstin || "",
                        logoUrl: settings.logoUrl || "",
                        upiId: settings.upiId || ""
                    },
                    items: preparedItems.map((i) => ({
                        product: i.product._id,
                        name: i.name,
                        unit: i.unit,
                        quantity: i.quantity,
                        displayQuantity: i.displayQuantity,
                        displayUnit: i.displayUnit,
                        unitPrice: i.unitPrice,
                        unitCost: i.unitCost,
                        lineTotal: i.lineTotal,
                        totalCost: i.totalCost,
                        profit: roundMoney(i.lineTotal - i.totalCost)
                    })),
                    subtotal,
                    discount: discountAmount,
                    finalAmount,
                    totalCost: totalCostAll,
                    grossProfit,
                    paidAmount: totalPaid,
                    remainingAmount,
                    paymentStatus,
                    initialPaymentBreakdown: cleanSplits,
                    notes: notes ? notes.trim() : "",
                    idempotencyKey: idempotencyKey || undefined,
                    createdBy: req.user?._id || null,
                    invoiceDate
                }
            ],
            { session }
        );

        // Allocate discount & paidAmount proportionally across Sale line items
        // so product analytics, profit, and customer balances reconcile exactly to the rupee.
        let discountLeft = discountAmount;
        let paidLeft = totalPaid;
        const invoiceItemsWithSales = [];

        for (let idx = 0; idx < preparedItems.length; idx++) {
            const item = preparedItems[idx];
            const isLast = idx === preparedItems.length - 1;
            const weight = subtotal > 0 ? item.lineTotal / subtotal : 1 / preparedItems.length;

            const itemDiscount = isLast
                ? roundMoney(discountLeft)
                : roundMoney(discountAmount * weight);
            discountLeft = roundMoney(discountLeft - itemDiscount);

            const netLineTotal = roundMoney(Math.max(0, item.lineTotal - itemDiscount));

            const itemPaid = isLast
                ? roundMoney(Math.min(netLineTotal, Math.max(0, paidLeft)))
                : roundMoney(Math.min(netLineTotal, totalPaid * weight));
            paidLeft = roundMoney(paidLeft - itemPaid);

            const itemRemaining = roundMoney(Math.max(0, netLineTotal - itemPaid));
            const itemProfit = roundMoney(netLineTotal - item.totalCost);

            const itemStatus =
                itemRemaining <= 0
                    ? "PAID"
                    : itemPaid <= 0
                      ? "CREDIT"
                      : "PARTIAL";

            const [sale] = await Sale.create(
                [
                    {
                        customer: customer ? customer._id : null,
                        saleType: isQuickSale ? "QUICK_SALE" : "REGULAR",
                        invoice: invoice._id,
                        product: item.product._id,
                        quantity: item.quantity,
                        displayQuantity: item.displayQuantity,
                        displayUnit: item.displayUnit,
                        sellingPrice: item.unitPrice,
                        discountAmount: itemDiscount,
                        totalAmount: netLineTotal,
                        totalCost: item.totalCost,
                        profit: itemProfit,
                        paymentStatus: itemStatus,
                        paidAmount: itemPaid,
                        remainingAmount: itemRemaining,
                        notes: notes ? notes.trim() : `${invoiceNumber}`,
                        createdBy: req.user?._id || null,
                        updatedBy: req.user?._id || null
                    }
                ],
                { session }
            );

            await logStockTransaction({
                productId: item.product._id,
                type: isQuickSale ? "QUICK_SALE" : "SALE",
                quantityChange: -item.quantity,
                stockBefore: item.stockBefore,
                stockAfter: item.stockAfter,
                unitCost: item.unitCost,
                referenceModel: "Invoice",
                referenceId: invoice._id,
                note: isQuickSale
                    ? `Quick Sale ${invoiceNumber}`
                    : `Invoice ${invoiceNumber} (${customer.name})`,
                createdBy: req.user?._id || null,
                session
            });

            invoiceItemsWithSales.push({
                product: item.product._id,
                sale: sale._id,
                name: item.name,
                unit: item.unit,
                quantity: item.quantity,
                displayQuantity: item.displayQuantity,
                displayUnit: item.displayUnit,
                unitPrice: item.unitPrice,
                unitCost: item.unitCost,
                lineTotal: item.lineTotal,
                totalCost: item.totalCost,
                profit: itemProfit
            });
        }

        invoice.items = invoiceItemsWithSales;
        await invoice.save({ session });

        // Record every actual split payment as its own Payment row
        for (const split of cleanSplits) {
            await Payment.create(
                [
                    {
                        customer: customer ? customer._id : null,
                        invoice: invoice._id,
                        amount: split.amount,
                        paymentMethod: split.method,
                        paymentType: isQuickSale ? "QUICK_SALE" : "BILL_PAYMENT",
                        referenceId: split.referenceId,
                        receivedAt: invoiceDate,
                        recordedBy: req.user?._id || null,
                        notes: `${isQuickSale ? "Quick Sale" : "Invoice"} ${invoiceNumber}`
                    }
                ],
                { session }
            );
        }

        await session.commitTransaction();

        await recordAudit({
            actor: req.user?._id || null,
            action: isQuickSale ? "QUICK_SALE_CREATED" : "INVOICE_CREATED",
            module: "Sales",
            description: isQuickSale
                ? `Quick Sale ${invoiceNumber} · ₹${finalAmount}`
                : `Invoice ${invoiceNumber} generated for ${invoice.customerSnapshot.name} · ₹${finalAmount}`,
            entityType: "Invoice",
            entityId: invoice._id,
            after: {
                invoiceNumber,
                saleType: invoice.saleType,
                customer: invoice.customerSnapshot.name,
                finalAmount,
                paidAmount: totalPaid,
                remainingAmount,
                paymentStatus
            },
            req
        });

        const populated = await Invoice.findById(invoice._id)
            .populate("customer", "name phone address landmark email")
            .populate("createdBy", "name adminId")
            .populate("updatedBy", "name adminId");

        res.status(201).json({
            success: true,
            message: isQuickSale
                ? `Quick sale ${invoiceNumber} recorded`
                : `Invoice ${invoiceNumber} generated successfully`,
            invoice: populated
        });
    } catch (error) {
        await session.abortTransaction();
        console.error("Create invoice error:", error);
        if (error.code === 11000 && req.body.idempotencyKey) {
            const existing = await Invoice.findOne({
                idempotencyKey: req.body.idempotencyKey
            }).populate("customer", "name phone address landmark email");
            if (existing) {
                return res.status(200).json({
                    success: true,
                    duplicate: true,
                    message: "Invoice already created",
                    invoice: existing
                });
            }
        }
        res.status(error.status || 500).json({
            success: false,
            message: error.message || "Failed to generate invoice"
        });
    } finally {
        await session.endSession();
    }
};

/**
 * Mode B: Quick Amount Sale / केवल राशि से बिक्री
 * Records a fast manual sale amount without requiring customer or product selection.
 * If costAmount is omitted, records as unitemized sales revenue (costKnown: false, profit: 0)
 * so the full amount is NEVER falsely counted as profit.
 */
export const createManualAmountSale = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        session.startTransaction();

        const {
            amount,
            description = "",
            paymentMethod = "CASH",
            costAmount,
            referenceId = "",
            idempotencyKey
        } = req.body;

        if (idempotencyKey) {
            const existing = await Invoice.findOne({ idempotencyKey })
                .populate("createdBy", "name adminId")
                .session(session);
            if (existing) {
                await session.abortTransaction();
                return res.status(200).json({
                    success: true,
                    duplicate: true,
                    message: "Manual sale already recorded",
                    invoice: existing
                });
            }
        }

        const saleAmount = roundMoney(amount);
        if (!isPositiveNumber(saleAmount)) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Sale amount must be greater than 0"
            });
        }

        const hasCost =
            costAmount !== undefined && costAmount !== null && String(costAmount).trim() !== "";
        const parsedCost = hasCost ? roundMoney(costAmount) : 0;
        if (hasCost && !isNonNegativeNumber(parsedCost)) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Cost amount must be a non-negative number"
            });
        }

        const method = PAYMENT_METHODS.includes(paymentMethod) ? paymentMethod : "CASH";
        const desc = String(description || "").trim() || "Counter Sale";
        const profit = hasCost ? roundMoney(saleAmount - parsedCost) : 0;
        const invoiceDate = new Date();

        const settings = await getOrCreateShopSettings();
        const invoiceNumber = await getNextInvoiceNumber(
            settings.invoicePrefix || "MPT",
            session
        );

        const [invoice] = await Invoice.create(
            [
                {
                    invoiceNumber,
                    saleType: "MANUAL_AMOUNT",
                    isUnitemized: true,
                    costKnown: hasCost,
                    customer: null,
                    customerSnapshot: {
                        name: "Walk-in Customer",
                        phone: "",
                        address: "",
                        landmark: ""
                    },
                    shopSnapshot: {
                        shopName: settings.shopName || "MAA PITAMBARA TRADERS",
                        shopNameHi: settings.shopNameHi || "माँ पीताम्बरा ट्रेडर्स",
                        address: settings.address || "",
                        phone: settings.phone || "",
                        gstin: settings.gstin || "",
                        logoUrl: settings.logoUrl || "",
                        upiId: settings.upiId || ""
                    },
                    items: [
                        {
                            product: null,
                            isManual: true,
                            name: desc,
                            unit: "lump_sum",
                            quantity: 1,
                            displayQuantity: 1,
                            displayUnit: "lump_sum",
                            unitPrice: saleAmount,
                            unitCost: parsedCost,
                            lineTotal: saleAmount,
                            totalCost: parsedCost,
                            profit
                        }
                    ],
                    subtotal: saleAmount,
                    discount: 0,
                    finalAmount: saleAmount,
                    totalCost: parsedCost,
                    grossProfit: profit,
                    paidAmount: saleAmount,
                    remainingAmount: 0,
                    paymentStatus: "PAID",
                    initialPaymentBreakdown: [
                        {
                            method,
                            amount: saleAmount,
                            referenceId: String(referenceId || "").trim()
                        }
                    ],
                    notes: desc,
                    idempotencyKey: idempotencyKey || undefined,
                    createdBy: req.user?._id || null,
                    updatedBy: req.user?._id || null,
                    invoiceDate
                }
            ],
            { session }
        );

        const [sale] = await Sale.create(
            [
                {
                    customer: null,
                    saleType: "MANUAL_AMOUNT",
                    invoice: invoice._id,
                    product: null,
                    isUnitemized: true,
                    costKnown: hasCost,
                    description: desc,
                    quantity: 1,
                    displayQuantity: 1,
                    displayUnit: "lump_sum",
                    sellingPrice: saleAmount,
                    discountAmount: 0,
                    totalAmount: saleAmount,
                    totalCost: parsedCost,
                    profit,
                    paymentStatus: "PAID",
                    paidAmount: saleAmount,
                    remainingAmount: 0,
                    notes: desc,
                    createdBy: req.user?._id || null,
                    updatedBy: req.user?._id || null
                }
            ],
            { session }
        );

        invoice.items[0].sale = sale._id;
        await invoice.save({ session });

        await Payment.create(
            [
                {
                    customer: null,
                    sale: sale._id,
                    invoice: invoice._id,
                    amount: saleAmount,
                    paymentMethod: method,
                    paymentType: "QUICK_SALE",
                    referenceId: String(referenceId || "").trim(),
                    receivedAt: invoiceDate,
                    recordedBy: req.user?._id || null,
                    notes: `Quick Amount Sale: ${desc} (${invoiceNumber})`
                }
            ],
            { session }
        );

        await session.commitTransaction();

        await recordAudit({
            actor: req.user?._id || null,
            action: "MANUAL_SALE_CREATED",
            module: "Sales",
            description: `Manual Amount Sale ${invoiceNumber}: ₹${saleAmount} (${desc})${
                hasCost ? ` · Cost ₹${parsedCost}` : " · Unitemized"
            }`,
            entityType: "Invoice",
            entityId: invoice._id,
            after: {
                invoiceNumber,
                saleType: "MANUAL_AMOUNT",
                description: desc,
                amount: saleAmount,
                costKnown: hasCost,
                paymentMethod: method
            },
            req
        });

        const populated = await Invoice.findById(invoice._id)
            .populate("createdBy", "name adminId")
            .populate("updatedBy", "name adminId");

        res.status(201).json({
            success: true,
            message: `Manual sale ${invoiceNumber} saved successfully`,
            invoice: populated,
            sale
        });
    } catch (error) {
        await session.abortTransaction();
        console.error("Create manual amount sale error:", error);
        if (error.code === 11000 && req.body.idempotencyKey) {
            const existing = await Invoice.findOne({
                idempotencyKey: req.body.idempotencyKey
            }).populate("createdBy", "name adminId");
            if (existing) {
                return res.status(200).json({
                    success: true,
                    duplicate: true,
                    message: "Manual sale already recorded",
                    invoice: existing
                });
            }
        }
        res.status(error.status || 500).json({
            success: false,
            message: error.message || "Failed to save manual sale"
        });
    } finally {
        await session.endSession();
    }
};

export const getInvoices = async (req, res) => {
    try {
        const { saleType, paymentStatus, customerId, search } = req.query;
        const filter = {};

        if (saleType) {
            const allowed = saleType
                .split(",")
                .map((s) => s.trim())
                .filter((s) => ["REGULAR", "QUICK_SALE", "MANUAL_AMOUNT"].includes(s));
            if (allowed.length === 1) filter.saleType = allowed[0];
            else if (allowed.length > 1) filter.saleType = { $in: allowed };
        }
        if (paymentStatus && ["PAID", "PARTIAL", "UNPAID"].includes(paymentStatus)) {
            filter.paymentStatus = paymentStatus;
        }
        if (customerId) {
            filter.customer = customerId;
        }
        if (search && search.trim()) {
            const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
            filter.$or = [
                { invoiceNumber: regex },
                { "customerSnapshot.name": regex },
                { "customerSnapshot.phone": regex },
                { notes: regex }
            ];
        }

        const invoices = await Invoice.find(filter)
            .populate("customer", "name phone address landmark email")
            .populate("createdBy", "name adminId")
            .populate("updatedBy", "name adminId")
            .sort({ invoiceDate: -1, createdAt: -1 })
            .limit(300);

        res.json({
            success: true,
            count: invoices.length,
            invoices
        });
    } catch (error) {
        console.error("Get invoices error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch invoices"
        });
    }
};

export const getInvoiceById = async (req, res) => {
    try {
        const invoice = await Invoice.findById(req.params.id).populate(
            "customer",
            "name phone address landmark email"
        );

        if (!invoice) {
            return res.status(404).json({
                success: false,
                message: "Invoice not found"
            });
        }

        // RBAC: Customer can only read their own invoice
        if (
            req.user.role !== "ADMIN" &&
            (!invoice.customer || invoice.customer._id.toString() !== req.user._id.toString())
        ) {
            return res.status(403).json({
                success: false,
                message: "Access denied"
            });
        }

        const payments = await Payment.find({ invoice: invoice._id }).sort({
            receivedAt: -1,
            createdAt: -1
        });

        const settings = await getOrCreateShopSettings();

        const obj = invoice.toObject();
        if (req.user.role !== "ADMIN") {
            delete obj.totalCost;
            delete obj.grossProfit;
            obj.items = obj.items.map(({ totalCost, unitCost, profit, ...rest }) => rest);
        }

        res.json({
            success: true,
            invoice: obj,
            payments,
            shopSettings: settings
        });
    } catch (error) {
        console.error("Get invoice by id error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch invoice"
        });
    }
};

export const getMyInvoices = async (req, res) => {
    try {
        const invoices = await Invoice.find({ customer: req.user._id })
            .select("-totalCost -grossProfit -items.unitCost -items.totalCost -items.profit")
            .sort({ invoiceDate: -1, createdAt: -1 });

        res.json({
            success: true,
            count: invoices.length,
            invoices
        });
    } catch (error) {
        console.error("Get my invoices error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch your invoices"
        });
    }
};

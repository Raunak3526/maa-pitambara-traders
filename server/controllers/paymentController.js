import mongoose from "mongoose";
import Payment from "../models/Payment.js";
import Sale from "../models/Sale.js";
import Invoice from "../models/Invoice.js";
import User from "../models/User.js";
import { roundMoney } from "../utils/money.js";
import { isPositiveNumber, PAYMENT_METHODS } from "../utils/validators.js";
import { recordAudit } from "../utils/audit.js";

/**
 * Supports:
 * 1. Specific Invoice repayment (invoiceId)
 * 2. Specific legacy Sale repayment (saleId)
 * 3. General customer-level Udhaar repayment (allocates oldest pending sales/invoices first)
 * Never modifies historical invoice line items or totals — only updates paid/remaining/status.
 */
export const createPayment = async (req, res) => {
    const session = await mongoose.startSession();

    try {
        session.startTransaction();

        const {
            customerId,
            saleId,
            invoiceId,
            amount,
            paymentMethod,
            referenceId,
            receivedAt,
            notes
        } = req.body;

        if (!customerId || amount === undefined) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Customer and amount are required"
            });
        }

        if (!isPositiveNumber(amount)) {
            await session.abortTransaction();
            return res.status(400).json({
                success: false,
                message: "Payment amount must be greater than 0"
            });
        }

        const method = PAYMENT_METHODS.includes(paymentMethod) ? paymentMethod : "CASH";
        const paymentAmount = roundMoney(amount);
        const txDate = receivedAt ? new Date(receivedAt) : new Date();

        const customer = await User.findOne({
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

        const createdPayments = [];

        if (invoiceId) {
            const invoice = await Invoice.findOne({
                _id: invoiceId,
                customer: customerId
            }).session(session);

            if (!invoice) {
                await session.abortTransaction();
                return res.status(404).json({
                    success: false,
                    message: "Invoice not found for this customer"
                });
            }

            if (roundMoney(invoice.remainingAmount) <= 0) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: "This invoice has no pending Udhaar"
                });
            }

            if (paymentAmount > roundMoney(invoice.remainingAmount)) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: "Payment amount is greater than pending invoice balance"
                });
            }

            // Allocate across the invoice's linked Sale rows so customer/sale aggregates stay 100% synced
            let toAllocate = paymentAmount;
            const linkedSales = await Sale.find({
                invoice: invoice._id,
                remainingAmount: { $gt: 0 }
            })
                .sort({ createdAt: 1 })
                .session(session);

            for (const s of linkedSales) {
                if (toAllocate <= 0) break;
                const apply = roundMoney(Math.min(s.remainingAmount, toAllocate));
                s.paidAmount = roundMoney(s.paidAmount + apply);
                s.remainingAmount = roundMoney(s.remainingAmount - apply);
                s.paymentStatus = s.remainingAmount <= 0 ? "PAID" : "PARTIAL";
                if (s.remainingAmount <= 0) s.remainingAmount = 0;
                await s.save({ session });
                toAllocate = roundMoney(toAllocate - apply);
            }

            invoice.paidAmount = roundMoney(invoice.paidAmount + paymentAmount);
            invoice.remainingAmount = roundMoney(invoice.remainingAmount - paymentAmount);
            if (invoice.remainingAmount <= 0) {
                invoice.remainingAmount = 0;
                invoice.paymentStatus = "PAID";
            } else {
                invoice.paymentStatus = "PARTIAL";
            }
            await invoice.save({ session });

            const [payment] = await Payment.create(
                [
                    {
                        customer: customerId,
                        invoice: invoice._id,
                        amount: paymentAmount,
                        paymentMethod: method,
                        paymentType: "UDHAAR_RECOVERY",
                        referenceId: referenceId ? referenceId.trim() : "",
                        receivedAt: txDate,
                        recordedBy: req.user?._id || null,
                        notes: notes ? notes.trim() : `Repayment for ${invoice.invoiceNumber}`
                    }
                ],
                { session }
            );
            createdPayments.push(payment);
        } else if (saleId) {
            const sale = await Sale.findOne({
                _id: saleId,
                customer: customerId
            }).session(session);

            if (!sale) {
                await session.abortTransaction();
                return res.status(404).json({
                    success: false,
                    message: "Sale not found for this customer"
                });
            }

            if (roundMoney(sale.remainingAmount) <= 0) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: "This sale has no outstanding amount"
                });
            }

            if (paymentAmount > roundMoney(sale.remainingAmount)) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: "Payment amount is greater than outstanding amount"
                });
            }

            const [payment] = await Payment.create(
                [
                    {
                        customer: customerId,
                        sale: saleId,
                        invoice: sale.invoice || null,
                        amount: paymentAmount,
                        paymentMethod: method,
                        paymentType: "UDHAAR_RECOVERY",
                        referenceId: referenceId ? referenceId.trim() : "",
                        receivedAt: txDate,
                        recordedBy: req.user?._id || null,
                        notes: notes ? notes.trim() : ""
                    }
                ],
                { session }
            );
            createdPayments.push(payment);

            sale.paidAmount = roundMoney(sale.paidAmount + paymentAmount);
            sale.remainingAmount = roundMoney(sale.remainingAmount - paymentAmount);
            if (sale.remainingAmount <= 0) {
                sale.remainingAmount = 0;
                sale.paymentStatus = "PAID";
            } else {
                sale.paymentStatus = "PARTIAL";
            }
            await sale.save({ session });

            if (sale.invoice) {
                const inv = await Invoice.findById(sale.invoice).session(session);
                if (inv) {
                    inv.paidAmount = roundMoney(inv.paidAmount + paymentAmount);
                    inv.remainingAmount = roundMoney(Math.max(0, inv.remainingAmount - paymentAmount));
                    inv.paymentStatus = inv.remainingAmount <= 0 ? "PAID" : "PARTIAL";
                    await inv.save({ session });
                }
            }
        } else {
            // General customer repayment: allocate oldest-first across all pending sales
            const pendingSales = await Sale.find({
                customer: customerId,
                remainingAmount: { $gt: 0 }
            })
                .sort({ createdAt: 1 })
                .session(session);

            const totalDue = roundMoney(
                pendingSales.reduce((sum, s) => sum + s.remainingAmount, 0)
            );

            if (totalDue <= 0) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: "This customer has no outstanding Udhaar"
                });
            }

            if (paymentAmount > totalDue) {
                await session.abortTransaction();
                return res.status(400).json({
                    success: false,
                    message: `Payment amount (₹${paymentAmount}) exceeds total pending Udhaar (₹${totalDue})`
                });
            }

            let toAllocate = paymentAmount;
            const invoiceUpdates = new Map();

            for (const s of pendingSales) {
                if (toAllocate <= 0) break;
                const apply = roundMoney(Math.min(s.remainingAmount, toAllocate));
                s.paidAmount = roundMoney(s.paidAmount + apply);
                s.remainingAmount = roundMoney(s.remainingAmount - apply);
                if (s.remainingAmount <= 0) {
                    s.remainingAmount = 0;
                    s.paymentStatus = "PAID";
                } else {
                    s.paymentStatus = "PARTIAL";
                }
                await s.save({ session });

                if (s.invoice) {
                    const key = s.invoice.toString();
                    invoiceUpdates.set(key, roundMoney((invoiceUpdates.get(key) || 0) + apply));
                }

                toAllocate = roundMoney(toAllocate - apply);
            }

            for (const [invId, appliedAmt] of invoiceUpdates.entries()) {
                const inv = await Invoice.findById(invId).session(session);
                if (inv) {
                    inv.paidAmount = roundMoney(inv.paidAmount + appliedAmt);
                    inv.remainingAmount = roundMoney(Math.max(0, inv.remainingAmount - appliedAmt));
                    inv.paymentStatus = inv.remainingAmount <= 0 ? "PAID" : "PARTIAL";
                    await inv.save({ session });
                }
            }

            const [payment] = await Payment.create(
                [
                    {
                        customer: customerId,
                        amount: paymentAmount,
                        paymentMethod: method,
                        paymentType: "UDHAAR_RECOVERY",
                        referenceId: referenceId ? referenceId.trim() : "",
                        receivedAt: txDate,
                        recordedBy: req.user?._id || null,
                        notes: notes ? notes.trim() : "General Udhaar repayment (oldest-first)"
                    }
                ],
                { session }
            );
            createdPayments.push(payment);
        }

        await session.commitTransaction();

        await recordAudit({
            actor: req.user?._id || null,
            action: "PAYMENT_RECORDED",
            module: "Payments",
            description: `Udhaar payment recorded: ${customer.name} (₹${paymentAmount} via ${method})`,
            entityType: "Payment",
            entityId: createdPayments[0]?._id || null,
            after: {
                customer: customer.name,
                amount: paymentAmount,
                paymentMethod: method,
                referenceId: referenceId || "",
                invoiceId: invoiceId || null,
                saleId: saleId || null
            },
            req
        });

        res.status(201).json({
            success: true,
            message: "Payment recorded successfully",
            payment: createdPayments[0]
        });
    } catch (error) {
        await session.abortTransaction();
        console.error("Create payment error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to record payment"
        });
    } finally {
        await session.endSession();
    }
};

export const getPayments = async (req, res) => {
    try {
        const payments = await Payment.find()
            .populate("customer", "name email phone")
            .populate("invoice", "invoiceNumber finalAmount paidAmount remainingAmount paymentStatus saleType")
            .populate("sale", "totalAmount paidAmount remainingAmount saleType")
            .populate("recordedBy", "name adminId")
            .sort({ receivedAt: -1, createdAt: -1 });

        res.json({
            success: true,
            count: payments.length,
            payments
        });
    } catch (error) {
        console.error("Get payments error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch payments"
        });
    }
};

export const getMyPayments = async (req, res) => {
    try {
        const payments = await Payment.find({
            customer: req.user._id
        })
            .populate("invoice", "invoiceNumber finalAmount paidAmount remainingAmount paymentStatus")
            .populate("sale", "totalAmount paidAmount remainingAmount")
            .sort({ receivedAt: -1, createdAt: -1 });

        res.json({
            success: true,
            count: payments.length,
            payments
        });
    } catch (error) {
        console.error("Get my payments error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch your payments"
        });
    }
};

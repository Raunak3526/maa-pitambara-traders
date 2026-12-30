import bcrypt from "bcrypt";
import User from "../models/User.js";
import Sale from "../models/Sale.js";
import Invoice from "../models/Invoice.js";
import Payment from "../models/Payment.js";
import { roundMoney } from "../utils/money.js";
import {
    isValidEmail,
    isValidIndianPhone,
    normalizeIndianPhone
} from "../utils/validators.js";
import { recordAudit } from "../utils/audit.js";

export const getCustomers = async (req, res) => {
    try {
        const customers = await User.find({
            role: "CUSTOMER",
            isActive: true
        })
            .select("-password")
            .sort({ createdAt: -1 });

        // Aggregate from Sale (covers both legacy single-item sales and invoice-linked sales)
        const stats = await Sale.aggregate([
            { $match: { customer: { $ne: null } } },
            {
                $group: {
                    _id: "$customer",
                    totalSpent: { $sum: "$totalAmount" },
                    totalPaid: { $sum: "$paidAmount" },
                    totalOutstanding: { $sum: "$remainingAmount" },
                    salesCount: { $sum: 1 }
                }
            }
        ]);

        const invoiceCounts = await Invoice.aggregate([
            { $match: { customer: { $ne: null } } },
            {
                $group: {
                    _id: "$customer",
                    invoiceCount: { $sum: 1 }
                }
            }
        ]);

        const statsMap = new Map(stats.map((item) => [item._id.toString(), item]));
        const invCountMap = new Map(
            invoiceCounts.map((item) => [item._id.toString(), item.invoiceCount])
        );

        const enrichedCustomers = customers.map((customer) => {
            const customerStats = statsMap.get(customer._id.toString()) || {};
            return {
                ...customer.toObject(),
                totalSpent: roundMoney(customerStats.totalSpent || 0),
                totalPaid: roundMoney(customerStats.totalPaid || 0),
                totalOutstanding: roundMoney(customerStats.totalOutstanding || 0),
                salesCount: customerStats.salesCount || 0,
                invoiceCount: invCountMap.get(customer._id.toString()) || 0
            };
        });

        res.json({
            success: true,
            count: enrichedCustomers.length,
            customers: enrichedCustomers
        });
    } catch (error) {
        console.error("Get customers error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch customers"
        });
    }
};

export const createCustomer = async (req, res) => {
    try {
        const name = req.body.name?.trim();
        const phone = normalizeIndianPhone(req.body.phone);
        const address = req.body.address?.trim();
        const landmark = req.body.landmark?.trim();
        const rawEmail = req.body.email?.trim().toLowerCase();
        const password = req.body.password;

        if (!name || !phone || !address || !landmark) {
            return res.status(400).json({
                success: false,
                message:
                    "Customer name, 10-digit mobile number, complete address and landmark are required"
            });
        }

        if (!isValidIndianPhone(phone)) {
            return res.status(400).json({
                success: false,
                message:
                    "Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9"
            });
        }

        if (rawEmail && !isValidEmail(rawEmail)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address"
            });
        }

        const existingPhone = await User.findOne({ phone });
        if (existingPhone) {
            return res.status(409).json({
                success: false,
                message: `Customer "${existingPhone.name}" is already registered with mobile number ${phone}`
            });
        }

        if (rawEmail) {
            const existingEmail = await User.findOne({ email: rawEmail });
            if (existingEmail) {
                return res.status(409).json({
                    success: false,
                    message: "This email address is already registered"
                });
            }
        }

        let hashedPassword = null;
        let isPortalAccount = false;
        if (rawEmail && password) {
            if (String(password).length < 6) {
                return res.status(400).json({
                    success: false,
                    message: "Password must be at least 6 characters"
                });
            }
            hashedPassword = await bcrypt.hash(password, 12);
            isPortalAccount = true;
        }

        const customer = await User.create({
            name,
            phone,
            address,
            landmark,
            email: rawEmail || undefined,
            password: hashedPassword,
            isPortalAccount,
            role: "CUSTOMER",
            isActive: true,
            createdBy: req.user?._id || null,
            updatedBy: req.user?._id || null
        });

        await recordAudit({
            actor: req.user._id,
            action: "CUSTOMER_CREATED",
            module: "Customers",
            description: `Customer registered: ${name} (${phone})`,
            entityType: "User",
            entityId: customer._id,
            after: { name, phone, address, landmark, email: rawEmail || "" },
            req
        });

        const obj = customer.toObject();
        delete obj.password;

        res.status(201).json({
            success: true,
            message: "Customer registered successfully",
            customer: {
                ...obj,
                totalSpent: 0,
                totalPaid: 0,
                totalOutstanding: 0,
                salesCount: 0,
                invoiceCount: 0
            }
        });
    } catch (error) {
        console.error("Create customer error:", error);
        if (error.code === 11000) {
            const field = error.keyPattern?.phone ? "mobile number" : "email";
            return res.status(409).json({
                success: false,
                message: `A customer with this ${field} already exists`
            });
        }
        res.status(500).json({
            success: false,
            message: "Failed to register customer"
        });
    }
};

export const updateCustomer = async (req, res) => {
    try {
        const customer = await User.findOne({
            _id: req.params.id,
            role: "CUSTOMER"
        });

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        const before = {
            name: customer.name,
            phone: customer.phone,
            address: customer.address,
            landmark: customer.landmark,
            email: customer.email || ""
        };

        const name = req.body.name !== undefined ? req.body.name.trim() : customer.name;
        const phone =
            req.body.phone !== undefined ? normalizeIndianPhone(req.body.phone) : customer.phone;
        const address =
            req.body.address !== undefined ? req.body.address.trim() : customer.address;
        const landmark =
            req.body.landmark !== undefined ? req.body.landmark.trim() : customer.landmark;
        const rawEmail =
            req.body.email !== undefined ? req.body.email.trim().toLowerCase() : customer.email;

        if (!name || !phone || !address || !landmark) {
            return res.status(400).json({
                success: false,
                message: "Name, mobile number, complete address and landmark are required"
            });
        }

        if (!isValidIndianPhone(phone)) {
            return res.status(400).json({
                success: false,
                message:
                    "Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9"
            });
        }

        if (rawEmail && !isValidEmail(rawEmail)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address"
            });
        }

        if (phone !== customer.phone) {
            const dup = await User.findOne({ phone, _id: { $ne: customer._id } });
            if (dup) {
                return res.status(409).json({
                    success: false,
                    message: "Another customer already uses this mobile number"
                });
            }
        }

        if (rawEmail && rawEmail !== customer.email) {
            const dupEmail = await User.findOne({ email: rawEmail, _id: { $ne: customer._id } });
            if (dupEmail) {
                return res.status(409).json({
                    success: false,
                    message: "Another customer already uses this email address"
                });
            }
        }

        customer.name = name;
        customer.phone = phone;
        customer.address = address;
        customer.landmark = landmark;
        customer.email = rawEmail || undefined;
        customer.updatedBy = req.user?._id || null;

        await customer.save();

        await recordAudit({
            actor: req.user._id,
            action: "CUSTOMER_UPDATED",
            module: "Customers",
            description: `Customer details updated: ${name} (${phone})`,
            entityType: "User",
            entityId: customer._id,
            before,
            after: { name, phone, address, landmark, email: rawEmail || "" },
            req
        });

        const obj = customer.toObject();
        delete obj.password;

        res.json({
            success: true,
            message: "Customer updated successfully",
            customer: obj
        });
    } catch (error) {
        console.error("Update customer error:", error);
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "Duplicate mobile number or email"
            });
        }
        res.status(500).json({
            success: false,
            message: "Failed to update customer"
        });
    }
};

export const getCustomerBalance = async (req, res) => {
    try {
        const customer = await User.findOne({
            _id: req.params.id,
            role: "CUSTOMER",
            isActive: true
        }).select("-password");

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        const result = await Sale.aggregate([
            {
                $match: {
                    customer: customer._id,
                    remainingAmount: { $gt: 0 }
                }
            },
            {
                $group: {
                    _id: "$customer",
                    totalOutstanding: { $sum: "$remainingAmount" }
                }
            }
        ]);

        const totalOutstanding = roundMoney(result[0]?.totalOutstanding || 0);

        res.json({
            success: true,
            customer: {
                id: customer._id,
                name: customer.name,
                email: customer.email || "",
                phone: customer.phone,
                address: customer.address || "",
                landmark: customer.landmark || ""
            },
            totalOutstanding
        });
    } catch (error) {
        console.error("Get customer balance error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch customer balance"
        });
    }
};

export const getCustomerProfile = async (req, res) => {
    try {
        const customer = await User.findOne({
            _id: req.params.id,
            role: "CUSTOMER"
        }).select("-password");

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        const [sales, invoices, payments] = await Promise.all([
            Sale.find({ customer: customer._id })
                .populate("product", "name category unit")
                .populate("invoice", "invoiceNumber invoiceDate")
                .sort({ createdAt: -1 }),
            Invoice.find({ customer: customer._id }).sort({ invoiceDate: -1 }),
            Payment.find({ customer: customer._id })
                .populate("invoice", "invoiceNumber")
                .populate("sale", "totalAmount product")
                .sort({ receivedAt: -1, createdAt: -1 })
        ]);

        const totalPurchases = roundMoney(
            sales.reduce((sum, s) => sum + (s.totalAmount || 0), 0)
        );
        const totalPaid = roundMoney(
            sales.reduce((sum, s) => sum + (s.paidAmount || 0), 0)
        );
        const totalOutstanding = roundMoney(
            sales.reduce((sum, s) => sum + (s.remainingAmount || 0), 0)
        );

        // Build chronological Udhaar statement ledger (oldest -> newest with running balance)
        const events = [];

        // Group invoice-backed sales by invoice so bills appear cleanly, keep legacy sales standalone
        for (const inv of invoices) {
            events.push({
                id: `inv-${inv._id}`,
                date: inv.invoiceDate || inv.createdAt,
                type: "INVOICE",
                reference: inv.invoiceNumber,
                description: inv.items
                    .map((i) => `${i.name} (${i.quantity} ${i.unit})`)
                    .join(", "),
                debit: roundMoney(inv.finalAmount),
                credit: 0,
                paymentStatus: inv.paymentStatus,
                invoiceId: inv._id
            });
        }

        for (const s of sales) {
            if (!s.invoice) {
                events.push({
                    id: `sale-${s._id}`,
                    date: s.createdAt,
                    type: "LEGACY_SALE",
                    reference: `SALE-${String(s._id).slice(-6).toUpperCase()}`,
                    description: `${s.product?.name || "Item"} (${s.quantity} ${s.product?.unit || ""})`,
                    debit: roundMoney(s.totalAmount),
                    credit: 0,
                    paymentStatus: s.paymentStatus,
                    saleId: s._id
                });
            }
        }

        for (const p of payments) {
            events.push({
                id: `pay-${p._id}`,
                date: p.receivedAt || p.createdAt,
                type: p.paymentType || "PAYMENT",
                reference:
                    p.referenceId ||
                    p.invoice?.invoiceNumber ||
                    `PAY-${String(p._id).slice(-6).toUpperCase()}`,
                description: `${p.paymentMethod} payment${p.notes ? ` — ${p.notes}` : ""}`,
                debit: 0,
                credit: roundMoney(p.amount),
                paymentMethod: p.paymentMethod
            });
        }

        events.sort((a, b) => new Date(a.date) - new Date(b.date));

        let runningBalance = 0;
        const ledger = events.map((ev) => {
            runningBalance = roundMoney(runningBalance + ev.debit - ev.credit);
            return {
                ...ev,
                balanceAfter: runningBalance
            };
        });

        res.json({
            success: true,
            customer,
            stats: {
                totalPurchases,
                totalPaid,
                totalOutstanding,
                salesCount: sales.length,
                invoicesCount: invoices.length,
                paymentsCount: payments.length
            },
            sales,
            invoices,
            payments,
            ledger: ledger.reverse()
        });
    } catch (error) {
        console.error("Get customer profile error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch customer profile"
        });
    }
};

import ExcelJS from "exceljs";
import Sale from "../models/Sale.js";
import Payment from "../models/Payment.js";
import Expense from "../models/Expense.js";
import Product from "../models/Product.js";
import User from "../models/User.js";
import { resolveDateRange, roundMoney, roundQty } from "../utils/money.js";
import { ONLINE_METHODS } from "../utils/validators.js";

const buildReportDataset = async (type, preset, startDate, endDate) => {
    const range = resolveDateRange(preset || "thisMonth", startDate, endDate);
    const dateFilter = { $gte: range.start, $lte: range.end };

    switch (type) {
        case "daily_sales":
        case "monthly_sales": {
            const sales = await Sale.find({ createdAt: dateFilter })
                .populate("customer", "name phone")
                .populate("product", "name category unit")
                .populate("invoice", "invoiceNumber saleType isUnitemized")
                .populate("createdBy", "name adminId")
                .sort({ createdAt: -1 });

            const rows = sales.map((s) => ({
                date: new Date(s.createdAt).toLocaleString("en-IN"),
                invoice: s.invoice?.invoiceNumber || `SALE-${String(s._id).slice(-6).toUpperCase()}`,
                type: s.saleType || "REGULAR",
                customer: s.customer?.name || "Walk-in Customer",
                product: s.isUnitemized
                    ? `${s.description || "Counter Sale"} (Unitemized)`
                    : s.product?.name || "Unknown",
                quantity: s.isUnitemized
                    ? "-"
                    : s.displayQuantity && s.displayUnit && s.displayUnit !== s.product?.unit
                      ? `${s.displayQuantity} ${s.displayUnit} (${s.quantity} ${s.product?.unit || ""})`
                      : `${s.quantity} ${s.product?.unit || ""}`.trim(),
                unitPrice: roundMoney(s.sellingPrice),
                totalAmount: roundMoney(s.totalAmount),
                cost: s.isUnitemized && !s.costKnown ? "Unknown" : roundMoney(s.totalCost),
                profit: s.isUnitemized && !s.costKnown ? "N/A" : roundMoney(s.profit),
                paid: roundMoney(s.paidAmount),
                due: roundMoney(s.remainingAmount),
                status: s.paymentStatus,
                admin: s.createdBy?.name || "-"
            }));

            const numericProfitRows = sales.filter((s) => !(s.isUnitemized && !s.costKnown));
            const unitemizedRev = roundMoney(
                sales
                    .filter((s) => s.isUnitemized && !s.costKnown)
                    .reduce((a, s) => a + (s.totalAmount || 0), 0)
            );

            const totals = {
                totalSales: roundMoney(rows.reduce((a, r) => a + r.totalAmount, 0)),
                unitemizedRevenue: unitemizedRev,
                totalCost: roundMoney(numericProfitRows.reduce((a, s) => a + (s.totalCost || 0), 0)),
                grossProfit: roundMoney(numericProfitRows.reduce((a, s) => a + (s.profit || 0), 0)),
                totalPaid: roundMoney(rows.reduce((a, r) => a + r.paid, 0)),
                totalDue: roundMoney(rows.reduce((a, r) => a + r.due, 0))
            };

            return {
                title: type === "daily_sales" ? "Daily Sales Report" : "Monthly Sales Report",
                range,
                columns: [
                    { key: "date", label: "Date" },
                    { key: "invoice", label: "Invoice #" },
                    { key: "type", label: "Type" },
                    { key: "customer", label: "Customer" },
                    { key: "product", label: "Product" },
                    { key: "quantity", label: "Qty" },
                    { key: "unitPrice", label: "Rate (₹)" },
                    { key: "totalAmount", label: "Total (₹)" },
                    { key: "cost", label: "Cost (₹)" },
                    { key: "profit", label: "Profit (₹)" },
                    { key: "due", label: "Udhaar (₹)" },
                    { key: "status", label: "Status" },
                    { key: "admin", label: "Admin" }
                ],
                rows,
                totals
            };
        }

        case "profit_loss": {
            const [salesAgg, expAgg, paymentsAgg] = await Promise.all([
                Sale.aggregate([
                    { $match: { createdAt: dateFilter } },
                    {
                        $group: {
                            _id: null,
                            revenue: { $sum: "$totalAmount" },
                            unitemizedRevenue: {
                                $sum: {
                                    $cond: [
                                        {
                                            $and: [
                                                { $eq: ["$isUnitemized", true] },
                                                { $eq: ["$costKnown", false] }
                                            ]
                                        },
                                        "$totalAmount",
                                        0
                                    ]
                                }
                            },
                            cogs: { $sum: "$totalCost" },
                            grossProfit: { $sum: "$profit" },
                            creditGenerated: { $sum: "$remainingAmount" }
                        }
                    }
                ]),
                Expense.aggregate([
                    { $match: { expenseDate: dateFilter } },
                    {
                        $group: {
                            _id: "$category",
                            amount: { $sum: "$amount" }
                        }
                    }
                ]),
                Payment.aggregate([
                    { $match: { receivedAt: dateFilter } },
                    {
                        $group: {
                            _id: "$paymentType",
                            amount: { $sum: "$amount" }
                        }
                    }
                ])
            ]);

            const s = salesAgg[0] || { revenue: 0, unitemizedRevenue: 0, cogs: 0, grossProfit: 0, creditGenerated: 0 };
            const totalExpenses = roundMoney(expAgg.reduce((a, r) => a + r.amount, 0));
            const netProfit = roundMoney(s.grossProfit - totalExpenses);
            const cashCollected = roundMoney(paymentsAgg.reduce((a, r) => a + r.amount, 0));
            const recovered = roundMoney(
                paymentsAgg.find((p) => p._id === "UDHAAR_RECOVERY")?.amount || 0
            );

            const rows = [
                { lineItem: "Total Selling Revenue", amount: roundMoney(s.revenue), note: "Includes itemized & manual sales" },
                { lineItem: "Unitemized Manual Sales (Cost Unknown)", amount: roundMoney(s.unitemizedRevenue || 0), note: "Excluded from profit calculation" },
                { lineItem: "Less: Cost of Goods Sold (FIFO + Known Cost)", amount: roundMoney(s.cogs), note: "Purchase batch cost" },
                { lineItem: "Calculated Gross Profit (Known Cost Only)", amount: roundMoney(s.grossProfit), note: "Itemized Revenue − COGS" },
                ...expAgg.map((e) => ({
                    lineItem: `Expense: ${e._id}`,
                    amount: roundMoney(e.amount),
                    note: "Operating expense"
                })),
                { lineItem: "Total Operating Expenses", amount: totalExpenses, note: "Sum of expenses" },
                { lineItem: "Net Profit", amount: netProfit, note: "Gross Profit − Expenses" },
                { lineItem: "Credit / Udhaar Generated", amount: roundMoney(s.creditGenerated), note: "Not counted as cash received" },
                { lineItem: "Total Money Collected (Cash + Online)", amount: cashCollected, note: "Actual receipts" },
                { lineItem: "Old Udhaar Recovered", amount: recovered, note: "Included in money collected" }
            ];

            return {
                title: "Profit & Loss Report",
                range,
                columns: [
                    { key: "lineItem", label: "Particulars" },
                    { key: "amount", label: "Amount (₹)" },
                    { key: "note", label: "Notes" }
                ],
                rows,
                totals: {
                    totalSales: roundMoney(s.revenue),
                    totalCost: roundMoney(s.cogs),
                    grossProfit: roundMoney(s.grossProfit),
                    totalExpenses,
                    netProfit
                }
            };
        }

        case "cash_collection":
        case "online_collection": {
            const methods = type === "cash_collection" ? ["CASH"] : ONLINE_METHODS;
            const payments = await Payment.find({
                receivedAt: dateFilter,
                paymentMethod: { $in: methods }
            })
                .populate("customer", "name phone")
                .populate("invoice", "invoiceNumber")
                .sort({ receivedAt: -1 });

            const rows = payments.map((p) => ({
                date: new Date(p.receivedAt || p.createdAt).toLocaleString("en-IN"),
                customer: p.customer?.name || "Walk-in Customer",
                invoice: p.invoice?.invoiceNumber || "-",
                method: p.paymentMethod,
                type: p.paymentType,
                reference: p.referenceId || "-",
                amount: roundMoney(p.amount),
                notes: p.notes || "-"
            }));

            return {
                title:
                    type === "cash_collection"
                        ? "Cash Collection Report"
                        : "Online Payment Collection Report",
                range,
                columns: [
                    { key: "date", label: "Date" },
                    { key: "customer", label: "Customer" },
                    { key: "invoice", label: "Invoice #" },
                    { key: "method", label: "Method" },
                    { key: "type", label: "Type" },
                    { key: "reference", label: "Reference ID" },
                    { key: "amount", label: "Amount (₹)" },
                    { key: "notes", label: "Notes" }
                ],
                rows,
                totals: {
                    totalCollected: roundMoney(rows.reduce((a, r) => a + r.amount, 0)),
                    count: rows.length
                }
            };
        }

        case "customer_udhaar": {
            const customers = await User.find({ role: "CUSTOMER", isActive: true }).select(
                "name phone address landmark"
            );
            const stats = await Sale.aggregate([
                { $match: { customer: { $ne: null } } },
                {
                    $group: {
                        _id: "$customer",
                        totalPurchases: { $sum: "$totalAmount" },
                        totalPaid: { $sum: "$paidAmount" },
                        outstanding: { $sum: "$remainingAmount" },
                        orders: { $sum: 1 }
                    }
                }
            ]);
            const map = new Map(stats.map((s) => [String(s._id), s]));
            const rows = customers
                .map((c) => {
                    const st = map.get(String(c._id)) || {};
                    return {
                        name: c.name,
                        phone: c.phone,
                        address: c.address || "-",
                        landmark: c.landmark || "-",
                        orders: st.orders || 0,
                        totalPurchases: roundMoney(st.totalPurchases || 0),
                        totalPaid: roundMoney(st.totalPaid || 0),
                        outstanding: roundMoney(st.outstanding || 0)
                    };
                })
                .sort((a, b) => b.outstanding - a.outstanding);

            return {
                title: "Customer-wise Udhaar Report",
                range,
                columns: [
                    { key: "name", label: "Customer" },
                    { key: "phone", label: "Mobile" },
                    { key: "address", label: "Address" },
                    { key: "landmark", label: "Landmark" },
                    { key: "orders", label: "Items Bought" },
                    { key: "totalPurchases", label: "Total Purchases (₹)" },
                    { key: "totalPaid", label: "Total Paid (₹)" },
                    { key: "outstanding", label: "Pending Udhaar (₹)" }
                ],
                rows,
                totals: {
                    totalOutstanding: roundMoney(rows.reduce((a, r) => a + r.outstanding, 0)),
                    totalPurchases: roundMoney(rows.reduce((a, r) => a + r.totalPurchases, 0)),
                    totalPaid: roundMoney(rows.reduce((a, r) => a + r.totalPaid, 0))
                }
            };
        }

        case "product_sales": {
            const agg = await Sale.aggregate([
                { $match: { createdAt: dateFilter, product: { $ne: null } } },
                {
                    $group: {
                        _id: "$product",
                        qty: { $sum: "$quantity" },
                        revenue: { $sum: "$totalAmount" },
                        cost: { $sum: "$totalCost" },
                        profit: { $sum: "$profit" }
                    }
                },
                {
                    $lookup: {
                        from: "products",
                        localField: "_id",
                        foreignField: "_id",
                        as: "prod"
                    }
                },
                { $unwind: { path: "$prod", preserveNullAndEmptyArrays: true } },
                { $sort: { revenue: -1 } }
            ]);

            const rows = agg.map((a) => ({
                product: a.prod?.name || "Deleted Product",
                category: a.prod?.category || "-",
                unit: a.prod?.unit || "",
                qtySold: roundQty(a.qty),
                revenue: roundMoney(a.revenue),
                cost: roundMoney(a.cost),
                grossProfit: roundMoney(a.profit)
            }));

            return {
                title: "Product-wise Sales & Profit Report",
                range,
                columns: [
                    { key: "product", label: "Product" },
                    { key: "category", label: "Category" },
                    { key: "unit", label: "Unit" },
                    { key: "qtySold", label: "Qty Sold" },
                    { key: "revenue", label: "Revenue (₹)" },
                    { key: "cost", label: "COGS (₹)" },
                    { key: "grossProfit", label: "Gross Profit (₹)" }
                ],
                rows,
                totals: {
                    totalRevenue: roundMoney(rows.reduce((a, r) => a + r.revenue, 0)),
                    totalCost: roundMoney(rows.reduce((a, r) => a + r.cost, 0)),
                    grossProfit: roundMoney(rows.reduce((a, r) => a + r.grossProfit, 0))
                }
            };
        }

        case "inventory": {
            const products = await Product.find({ isActive: true }).sort({ name: 1 });
            const rows = products.map((p) => {
                const status =
                    p.stockQuantity <= 0
                        ? "OUT OF STOCK"
                        : p.stockQuantity <= p.lowStockThreshold
                          ? "LOW STOCK"
                          : "IN STOCK";
                return {
                    sku: p.sku || "-",
                    name: p.name,
                    category: p.category,
                    unit: p.unit,
                    purchasePrice: roundMoney(p.purchasePrice || 0),
                    sellingPrice: roundMoney(p.sellingPrice),
                    stockQuantity: roundQty(p.stockQuantity),
                    threshold: p.lowStockThreshold,
                    stockValue: roundMoney(p.stockQuantity * (p.purchasePrice || 0)),
                    status
                };
            });

            return {
                title: "Inventory Valuation Report",
                range,
                columns: [
                    { key: "sku", label: "SKU" },
                    { key: "name", label: "Product" },
                    { key: "category", label: "Category" },
                    { key: "stockQuantity", label: "Stock" },
                    { key: "unit", label: "Unit" },
                    { key: "purchasePrice", label: "Purchase Price (₹)" },
                    { key: "sellingPrice", label: "Selling Price (₹)" },
                    { key: "stockValue", label: "Stock Value (₹)" },
                    { key: "status", label: "Status" }
                ],
                rows,
                totals: {
                    totalProducts: rows.length,
                    totalStockValue: roundMoney(rows.reduce((a, r) => a + r.stockValue, 0)),
                    lowStockCount: rows.filter((r) => r.status === "LOW STOCK").length,
                    outOfStockCount: rows.filter((r) => r.status === "OUT OF STOCK").length
                }
            };
        }

        case "expenses": {
            const expenses = await Expense.find({ expenseDate: dateFilter }).sort({
                expenseDate: -1
            });
            const rows = expenses.map((e) => ({
                date: new Date(e.expenseDate).toLocaleDateString("en-IN"),
                title: e.title,
                category: e.category,
                paymentMethod: e.paymentMethod,
                reference: e.referenceId || "-",
                amount: roundMoney(e.amount),
                description: e.description || "-"
            }));

            return {
                title: "Expense Report",
                range,
                columns: [
                    { key: "date", label: "Date" },
                    { key: "title", label: "Title" },
                    { key: "category", label: "Category" },
                    { key: "paymentMethod", label: "Method" },
                    { key: "reference", label: "Ref" },
                    { key: "amount", label: "Amount (₹)" },
                    { key: "description", label: "Description" }
                ],
                rows,
                totals: {
                    totalExpenses: roundMoney(rows.reduce((a, r) => a + r.amount, 0)),
                    count: rows.length
                }
            };
        }

        default: {
            const err = new Error("Unsupported report type");
            err.status = 400;
            throw err;
        }
    }
};

export const getReportData = async (req, res) => {
    try {
        const { type = "daily_sales", preset = "thisMonth", startDate, endDate } = req.query;
        const report = await buildReportDataset(type, preset, startDate, endDate);
        res.json({ success: true, report });
    } catch (error) {
        console.error("Get report error:", error);
        res.status(error.status || 500).json({
            success: false,
            message: error.message || "Failed to generate report"
        });
    }
};

export const exportReportExcel = async (req, res) => {
    try {
        const { type = "daily_sales", preset = "thisMonth", startDate, endDate } = req.query;
        const report = await buildReportDataset(type, preset, startDate, endDate);

        const workbook = new ExcelJS.Workbook();
        workbook.creator = "MAA PITAMBARA TRADERS";
        workbook.created = new Date();

        const sheet = workbook.addWorksheet(report.title.slice(0, 31));

        sheet.addRow(["MAA PITAMBARA TRADERS"]);
        sheet.addRow([report.title]);
        sheet.addRow([
            `Period: ${new Date(report.range.start).toLocaleDateString("en-IN")} to ${new Date(
                report.range.end
            ).toLocaleDateString("en-IN")}`
        ]);
        sheet.addRow([]);

        const titleRow = sheet.getRow(1);
        titleRow.font = { bold: true, size: 15, color: { argb: "FF1E3A8A" } };
        sheet.getRow(2).font = { bold: true, size: 12 };

        const headerRow = sheet.addRow(report.columns.map((c) => c.label));
        headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
        headerRow.eachCell((cell) => {
            cell.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: "FF1E40AF" }
            };
        });

        for (const r of report.rows) {
            sheet.addRow(report.columns.map((c) => r[c.key] ?? ""));
        }

        sheet.addRow([]);
        sheet.addRow(["SUMMARY"]);
        for (const [k, v] of Object.entries(report.totals || {})) {
            sheet.addRow([k, v]);
        }

        report.columns.forEach((col, i) => {
            sheet.getColumn(i + 1).width = Math.max(14, col.label.length + 6);
        });

        res.setHeader(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="MPT_${type}_${new Date().toISOString().slice(0, 10)}.xlsx"`
        );

        await workbook.xlsx.write(res);
        res.end();
    } catch (error) {
        console.error("Export Excel error:", error);
        res.status(error.status || 500).json({
            success: false,
            message: error.message || "Failed to export Excel report"
        });
    }
};

import Sale from "../models/Sale.js";
import Invoice from "../models/Invoice.js";
import Payment from "../models/Payment.js";
import Expense from "../models/Expense.js";
import Product from "../models/Product.js";
import User from "../models/User.js";
import { getISTDayBounds, resolveDateRange, roundMoney, roundQty } from "../utils/money.js";
import { ONLINE_METHODS } from "../utils/validators.js";

const buildPeriodMetrics = async (start, end) => {
    const [salesAgg, paymentAgg, expenseAgg, invoiceCount, standaloneSaleCount] =
        await Promise.all([
            Sale.aggregate([
                {
                    $match: {
                        createdAt: { $gte: start, $lte: end }
                    }
                },
                {
                    $group: {
                        _id: null,
                        totalSales: { $sum: "$totalAmount" },
                        itemizedSales: {
                            $sum: {
                                $cond: [{ $eq: ["$isUnitemized", true] }, 0, "$totalAmount"]
                            }
                        },
                        unitemizedSales: {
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
                        manualSalesTotal: {
                            $sum: {
                                $cond: [{ $eq: ["$saleType", "MANUAL_AMOUNT"] }, "$totalAmount", 0]
                            }
                        },
                        totalCost: { $sum: "$totalCost" },
                        grossProfit: { $sum: "$profit" },
                        creditGenerated: { $sum: "$remainingAmount" },
                        productsSold: {
                            $sum: {
                                $cond: [{ $eq: ["$isUnitemized", true] }, 0, "$quantity"]
                            }
                        },
                        saleRows: { $sum: 1 }
                    }
                }
            ]),
            Payment.aggregate([
                {
                    $match: {
                        receivedAt: { $gte: start, $lte: end }
                    }
                },
                {
                    $group: {
                        _id: {
                            method: "$paymentMethod",
                            type: "$paymentType"
                        },
                        amount: { $sum: "$amount" },
                        count: { $sum: 1 }
                    }
                }
            ]),
            Expense.aggregate([
                {
                    $match: {
                        expenseDate: { $gte: start, $lte: end }
                    }
                },
                {
                    $group: {
                        _id: null,
                        totalExpenses: { $sum: "$amount" },
                        expenseCount: { $sum: 1 }
                    }
                }
            ]),
            Invoice.countDocuments({
                invoiceDate: { $gte: start, $lte: end }
            }),
            Sale.countDocuments({
                invoice: null,
                createdAt: { $gte: start, $lte: end }
            })
        ]);

    const s = salesAgg[0] || {};
    const e = expenseAgg[0] || {};

    let cashReceived = 0;
    let upiReceived = 0;
    let onlineOtherReceived = 0;
    let bankTransferReceived = 0;
    let cardReceived = 0;
    let otherReceived = 0;
    let udhaarRecovered = 0;

    for (const row of paymentAgg) {
        const amt = roundMoney(row.amount || 0);
        const method = row._id?.method;
        const type = row._id?.type;

        if (method === "CASH") cashReceived = roundMoney(cashReceived + amt);
        else if (method === "UPI") upiReceived = roundMoney(upiReceived + amt);
        else if (method === "ONLINE") onlineOtherReceived = roundMoney(onlineOtherReceived + amt);
        else if (method === "BANK_TRANSFER")
            bankTransferReceived = roundMoney(bankTransferReceived + amt);
        else if (method === "CARD") cardReceived = roundMoney(cardReceived + amt);
        else otherReceived = roundMoney(otherReceived + amt);

        if (type === "UDHAAR_RECOVERY") {
            udhaarRecovered = roundMoney(udhaarRecovered + amt);
        }
    }

    const totalOnlineCollection = roundMoney(
        upiReceived + onlineOtherReceived + bankTransferReceived + cardReceived
    );
    const totalCollected = roundMoney(
        cashReceived + totalOnlineCollection + otherReceived
    );

    const totalSales = roundMoney(s.totalSales || 0);
    const totalCost = roundMoney(s.totalCost || 0);
    const grossProfit = roundMoney(s.grossProfit || 0);
    const totalExpenses = roundMoney(e.totalExpenses || 0);
    const netProfit = roundMoney(grossProfit - totalExpenses);
    const creditGenerated = roundMoney(s.creditGenerated || 0);

    return {
        totalSales,
        itemizedSales: roundMoney(s.itemizedSales || 0),
        unitemizedRevenue: roundMoney(s.unitemizedSales || 0),
        manualSalesTotal: roundMoney(s.manualSalesTotal || 0),
        totalCost,
        grossProfit,
        totalExpenses,
        netProfit,
        creditGenerated,
        udhaarRecovered,
        totalCollected,
        cashCollection: cashReceived,
        upiCollection: upiReceived,
        onlineCollection: onlineOtherReceived,
        bankTransferCollection: bankTransferReceived,
        cardCollection: cardReceived,
        otherCollection: otherReceived,
        totalOnlineCollection,
        transactionsCount: invoiceCount + standaloneSaleCount,
        productsSold: roundQty(s.productsSold || 0),
        expenseCount: e.expenseCount || 0
    };
};

export const getDashboardSummary = async (req, res) => {
    try {
        const { preset = "today", startDate, endDate } = req.query;
        const todayBounds = getISTDayBounds(new Date());
        const range = resolveDateRange(preset, startDate, endDate);

        const [
            todayMetrics,
            periodMetrics,
            allTimeAgg,
            recentSales,
            recentInvoices,
            lowStockProducts,
            outOfStockCount,
            totalCustomers,
            totalProducts
        ] = await Promise.all([
            buildPeriodMetrics(todayBounds.start, todayBounds.end),
            buildPeriodMetrics(range.start, range.end),
            Sale.aggregate([
                {
                    $group: {
                        _id: null,
                        totalSales: { $sum: "$totalAmount" },
                        totalProfit: { $sum: "$profit" },
                        outstanding: { $sum: "$remainingAmount" }
                    }
                }
            ]),
            Sale.find()
                .populate("customer", "name")
                .populate("product", "name unit")
                .sort({ createdAt: -1 })
                .limit(6),
            Invoice.find()
                .populate("customer", "name phone")
                .populate("createdBy", "name adminId")
                .sort({ invoiceDate: -1 })
                .limit(6),
            Product.find({
                isActive: true,
                $expr: { $lte: ["$stockQuantity", "$lowStockThreshold"] }
            })
                .sort({ stockQuantity: 1 })
                .limit(6),
            Product.countDocuments({ isActive: true, stockQuantity: { $lte: 0 } }),
            User.countDocuments({ role: "CUSTOMER", isActive: true }),
            Product.countDocuments({ isActive: true })
        ]);

        const allTime = allTimeAgg[0] || {};
        const totalOutstanding = roundMoney(allTime.outstanding || 0);

        res.json({
            success: true,
            range: {
                preset: range.preset,
                start: range.start,
                end: range.end
            },
            // Backward-compatible summary fields
            summary: {
                todaySales: todayMetrics.totalSales,
                totalSales: roundMoney(allTime.totalSales || 0),
                totalProfit: roundMoney(allTime.totalProfit || 0),
                outstanding: totalOutstanding
            },
            today: {
                ...todayMetrics,
                totalOutstanding
            },
            period: {
                ...periodMetrics,
                totalOutstanding
            },
            counts: {
                totalCustomers,
                totalProducts,
                lowStockCount: lowStockProducts.length,
                outOfStockCount
            },
            onlineMethods: ONLINE_METHODS,
            recentSales,
            recentInvoices,
            lowStockProducts
        });
    } catch (error) {
        console.error("Dashboard summary error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch dashboard summary"
        });
    }
};

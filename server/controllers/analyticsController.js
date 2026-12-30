import Sale from "../models/Sale.js";
import Payment from "../models/Payment.js";
import Expense from "../models/Expense.js";
import Product from "../models/Product.js";
import { resolveDateRange, roundMoney, roundQty } from "../utils/money.js";

const getGroupFormat = (granularity) => {
    switch (granularity) {
        case "weekly":
            return { format: "%G-W%V", timezone: "Asia/Kolkata" };
        case "monthly":
            return { format: "%Y-%m", timezone: "Asia/Kolkata" };
        case "yearly":
            return { format: "%Y", timezone: "Asia/Kolkata" };
        case "daily":
        default:
            return { format: "%Y-%m-%d", timezone: "Asia/Kolkata" };
    }
};

export const getAnalytics = async (req, res) => {
    try {
        const {
            granularity = "daily",
            preset = "last30",
            startDate,
            endDate
        } = req.query;

        const range = resolveDateRange(preset, startDate, endDate);
        const dateFormat = getGroupFormat(granularity);

        const [
            salesTrend,
            expenseTrend,
            productPerformance,
            paymentMethodBreakdown,
            paymentTrend,
            allProducts
        ] = await Promise.all([
            Sale.aggregate([
                { $match: { createdAt: { $gte: range.start, $lte: range.end } } },
                {
                    $group: {
                        _id: {
                            $dateToString: {
                                format: dateFormat.format,
                                date: "$createdAt",
                                timezone: dateFormat.timezone
                            }
                        },
                        sales: { $sum: "$totalAmount" },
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
                        cost: { $sum: "$totalCost" },
                        grossProfit: { $sum: "$profit" },
                        quantity: {
                            $sum: {
                                $cond: [{ $eq: ["$isUnitemized", true] }, 0, "$quantity"]
                            }
                        },
                        creditGenerated: { $sum: "$remainingAmount" }
                    }
                },
                { $sort: { _id: 1 } }
            ]),
            Expense.aggregate([
                { $match: { expenseDate: { $gte: range.start, $lte: range.end } } },
                {
                    $group: {
                        _id: {
                            $dateToString: {
                                format: dateFormat.format,
                                date: "$expenseDate",
                                timezone: dateFormat.timezone
                            }
                        },
                        expenses: { $sum: "$amount" }
                    }
                },
                { $sort: { _id: 1 } }
            ]),
            Sale.aggregate([
                {
                    $match: {
                        createdAt: { $gte: range.start, $lte: range.end },
                        product: { $ne: null }
                    }
                },
                {
                    $group: {
                        _id: "$product",
                        quantitySold: { $sum: "$quantity" },
                        revenue: { $sum: "$totalAmount" },
                        cost: { $sum: "$totalCost" },
                        grossProfit: { $sum: "$profit" },
                        orders: { $sum: 1 }
                    }
                },
                {
                    $lookup: {
                        from: "products",
                        localField: "_id",
                        foreignField: "_id",
                        as: "productInfo"
                    }
                },
                { $unwind: { path: "$productInfo", preserveNullAndEmptyArrays: true } },
                {
                    $project: {
                        _id: 1,
                        name: { $ifNull: ["$productInfo.name", "Deleted Product"] },
                        category: { $ifNull: ["$productInfo.category", "General"] },
                        unit: { $ifNull: ["$productInfo.unit", "unit"] },
                        purchasePrice: { $ifNull: ["$productInfo.purchasePrice", 0] },
                        sellingPrice: { $ifNull: ["$productInfo.sellingPrice", 0] },
                        quantitySold: 1,
                        revenue: 1,
                        cost: 1,
                        grossProfit: 1,
                        orders: 1
                    }
                }
            ]),
            Payment.aggregate([
                { $match: { receivedAt: { $gte: range.start, $lte: range.end } } },
                {
                    $group: {
                        _id: "$paymentMethod",
                        amount: { $sum: "$amount" },
                        count: { $sum: 1 }
                    }
                },
                { $sort: { amount: -1 } }
            ]),
            Payment.aggregate([
                { $match: { receivedAt: { $gte: range.start, $lte: range.end } } },
                {
                    $group: {
                        _id: {
                            period: {
                                $dateToString: {
                                    format: dateFormat.format,
                                    date: "$receivedAt",
                                    timezone: dateFormat.timezone
                                }
                            },
                            method: "$paymentMethod"
                        },
                        amount: { $sum: "$amount" }
                    }
                },
                { $sort: { "_id.period": 1 } }
            ]),
            Product.find({ isActive: true }).select(
                "name category unit purchasePrice sellingPrice stockQuantity"
            )
        ]);

        // Merge sales & expense trend into unified timeline
        const trendMap = new Map();
        for (const s of salesTrend) {
            trendMap.set(s._id, {
                period: s._id,
                sales: roundMoney(s.sales),
                unitemizedRevenue: roundMoney(s.unitemizedRevenue || 0),
                cost: roundMoney(s.cost),
                grossProfit: roundMoney(s.grossProfit),
                expenses: 0,
                netProfit: roundMoney(s.grossProfit),
                quantity: roundQty(s.quantity),
                creditGenerated: roundMoney(s.creditGenerated)
            });
        }
        for (const e of expenseTrend) {
            const cur = trendMap.get(e._id) || {
                period: e._id,
                sales: 0,
                cost: 0,
                grossProfit: 0,
                expenses: 0,
                netProfit: 0,
                quantity: 0,
                creditGenerated: 0
            };
            cur.expenses = roundMoney(e.expenses);
            cur.netProfit = roundMoney(cur.grossProfit - cur.expenses);
            trendMap.set(e._id, cur);
        }
        const timeline = Array.from(trendMap.values()).sort((a, b) =>
            a.period.localeCompare(b.period)
        );

        // Merge payment collection timeline
        const payTrendMap = new Map();
        for (const row of paymentTrend) {
            const p = row._id.period;
            const cur = payTrendMap.get(p) || {
                period: p,
                CASH: 0,
                UPI: 0,
                ONLINE: 0,
                BANK_TRANSFER: 0,
                CARD: 0,
                OTHER: 0,
                total: 0
            };
            const amt = roundMoney(row.amount);
            cur[row._id.method] = roundMoney((cur[row._id.method] || 0) + amt);
            cur.total = roundMoney(cur.total + amt);
            payTrendMap.set(p, cur);
        }
        const paymentTimeline = Array.from(payTrendMap.values()).sort((a, b) =>
            a.period.localeCompare(b.period)
        );

        // Profitability & rankings
        const profitability = productPerformance.map((p) => {
            const avgCost = p.quantitySold > 0 ? p.cost / p.quantitySold : p.purchasePrice;
            const avgSell = p.quantitySold > 0 ? p.revenue / p.quantitySold : p.sellingPrice;
            return {
                _id: p._id,
                name: p.name,
                category: p.category,
                unit: p.unit,
                purchasePrice: roundMoney(avgCost),
                sellingPrice: roundMoney(avgSell),
                profitPerUnit: roundMoney(avgSell - avgCost),
                quantitySold: roundQty(p.quantitySold),
                revenue: roundMoney(p.revenue),
                cost: roundMoney(p.cost),
                grossProfit: roundMoney(p.grossProfit),
                marginPercent:
                    p.revenue > 0 ? roundMoney((p.grossProfit / p.revenue) * 100) : 0
            };
        });

        const topByQuantity = [...profitability]
            .sort((a, b) => b.quantitySold - a.quantitySold)
            .slice(0, 10);
        const topByRevenue = [...profitability]
            .sort((a, b) => b.revenue - a.revenue)
            .slice(0, 10);
        const topByProfit = [...profitability]
            .sort((a, b) => b.grossProfit - a.grossProfit)
            .slice(0, 10);

        // Low-selling products include active products with 0 sales in period
        const soldMap = new Map(profitability.map((p) => [String(p._id), p]));
        const lowSellingProducts = allProducts
            .map((p) => {
                const sold = soldMap.get(String(p._id));
                return {
                    _id: p._id,
                    name: p.name,
                    category: p.category,
                    unit: p.unit,
                    stockQuantity: p.stockQuantity,
                    quantitySold: sold ? sold.quantitySold : 0,
                    revenue: sold ? sold.revenue : 0,
                    grossProfit: sold ? sold.grossProfit : 0
                };
            })
            .sort((a, b) => a.quantitySold - b.quantitySold)
            .slice(0, 10);

        const totals = timeline.reduce(
            (acc, row) => ({
                sales: roundMoney(acc.sales + row.sales),
                unitemizedRevenue: roundMoney(acc.unitemizedRevenue + (row.unitemizedRevenue || 0)),
                cost: roundMoney(acc.cost + row.cost),
                grossProfit: roundMoney(acc.grossProfit + row.grossProfit),
                expenses: roundMoney(acc.expenses + row.expenses),
                netProfit: roundMoney(acc.netProfit + row.netProfit),
                quantity: roundQty(acc.quantity + row.quantity)
            }),
            { sales: 0, unitemizedRevenue: 0, cost: 0, grossProfit: 0, expenses: 0, netProfit: 0, quantity: 0 }
        );

        res.json({
            success: true,
            granularity,
            range: { preset: range.preset, start: range.start, end: range.end },
            totals,
            timeline,
            paymentMethodBreakdown: paymentMethodBreakdown.map((r) => ({
                method: r._id,
                amount: roundMoney(r.amount),
                count: r.count
            })),
            paymentTimeline,
            topByQuantity,
            topByRevenue,
            topByProfit,
            lowSellingProducts,
            profitability: profitability.sort((a, b) => b.grossProfit - a.grossProfit)
        });
    } catch (error) {
        console.error("Analytics error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to load analytics"
        });
    }
};

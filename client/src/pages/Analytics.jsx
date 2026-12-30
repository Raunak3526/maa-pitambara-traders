import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    LineChart,
    Line,
    PieChart,
    Pie,
    Cell,
    XAxis,
    YAxis,
    Tooltip,
    CartesianGrid,
    Legend
} from "recharts";
import api from "../api/api";
import { formatMoney } from "../utils/format";

const COLORS = ["#2563eb", "#16a34a", "#f59e0b", "#7c3aed", "#0891b2", "#dc2626"];

const Analytics = () => {
    const { t } = useTranslation();
    const [granularity, setGranularity] = useState("daily");
    const [preset, setPreset] = useState("last30");
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);

    const loadAnalytics = async (g = granularity, p = preset) => {
        setLoading(true);
        try {
            const res = await api.get(`/analytics?granularity=${g}&preset=${p}`);
            setData(res.data);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to load analytics");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAnalytics(granularity, preset);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [granularity, preset]);

    if (loading && !data) {
        return <div className="dashboard-loading">{t("common.loading")}</div>;
    }

    const totals = data?.totals || {};
    const timeline = data?.timeline || [];
    const payBreak = (data?.paymentMethodBreakdown || []).map((row) => ({
        name: t(`paymentMethods.${row.method}`, row.method),
        value: row.amount
    }));
    const topQty = data?.topByQuantity || [];
    const topProfit = data?.topByProfit || [];
    const topRevenue = data?.topByRevenue || [];
    const lowSelling = data?.lowSellingProducts || [];
    const profitability = data?.profitability || [];

    return (
        <div className="products-page">
            <div className="products-page-header">
                <div>
                    <p className="page-eyebrow">{t("analytics.eyebrow")}</p>
                    <h1>{t("analytics.title")}</h1>
                    <span>{t("analytics.subtitle")}</span>
                </div>
                <div className="header-btn-group">
                    <select value={preset} onChange={(e) => setPreset(e.target.value)} className="compact-select">
                        <option value="last7">{t("ranges.last7")}</option>
                        <option value="last30">{t("ranges.last30")}</option>
                        <option value="thisMonth">{t("ranges.thisMonth")}</option>
                        <option value="prevMonth">{t("ranges.prevMonth")}</option>
                        <option value="thisYear">{t("ranges.thisYear")}</option>
                        <option value="all">{t("ranges.all")}</option>
                    </select>
                </div>
            </div>

            <div className="filter-strip">
                <div className="filter-pills">
                    {["daily", "weekly", "monthly", "yearly"].map((g) => (
                        <button
                            key={g}
                            type="button"
                            className={`tab-pill ${granularity === g ? "active" : ""}`}
                            onClick={() => setGranularity(g)}
                        >
                            {t(`analytics.${g}`)}
                        </button>
                    ))}
                </div>
            </div>

            <div className="product-summary-grid">
                <div className="product-summary-card">
                    <div className="summary-icon">₹</div>
                    <div>
                        <span>{t("dashboard.totalSales")}</span>
                        <strong>{formatMoney(totals.sales)}</strong>
                    </div>
                </div>
                <div className="product-summary-card">
                    <div className="summary-icon success">↑</div>
                    <div>
                        <span>{t("dashboard.grossProfit")}</span>
                        <strong>{formatMoney(totals.grossProfit)}</strong>
                    </div>
                </div>
                <div className="product-summary-card">
                    <div className="summary-icon warning">−</div>
                    <div>
                        <span>{t("dashboard.expenses")}</span>
                        <strong>{formatMoney(totals.expenses)}</strong>
                    </div>
                </div>
                <div className="product-summary-card">
                    <div className="summary-icon success">✓</div>
                    <div>
                        <span>{t("dashboard.netProfit")}</span>
                        <strong>{formatMoney(totals.netProfit)}</strong>
                    </div>
                </div>
            </div>

            {/* Sales vs Gross Profit vs Net Profit */}
            <div className="dashboard-card" style={{ marginBottom: 20 }}>
                <div className="card-header">
                    <h3>{t("analytics.salesVsProfit")}</h3>
                </div>
                <div style={{ width: "100%", height: 320 }}>
                    {timeline.length === 0 ? (
                        <div className="empty-state"><h4>{t("common.noData")}</h4></div>
                    ) : (
                        <ResponsiveContainer>
                            <LineChart data={timeline}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                <XAxis dataKey="period" tick={{ fontSize: 12 }} />
                                <YAxis tick={{ fontSize: 12 }} />
                                <Tooltip formatter={(v) => formatMoney(v)} />
                                <Legend />
                                <Line type="monotone" dataKey="sales" name={t("dashboard.totalSales")} stroke="#2563eb" strokeWidth={2.5} />
                                <Line type="monotone" dataKey="grossProfit" name={t("dashboard.grossProfit")} stroke="#16a34a" strokeWidth={2.5} />
                                <Line type="monotone" dataKey="netProfit" name={t("dashboard.netProfit")} stroke="#7c3aed" strokeWidth={2.5} />
                                <Line type="monotone" dataKey="expenses" name={t("dashboard.expenses")} stroke="#dc2626" strokeWidth={2} strokeDasharray="4 4" />
                            </LineChart>
                        </ResponsiveContainer>
                    )}
                </div>
            </div>

            <div className="analytics-two-col">
                <div className="dashboard-card">
                    <div className="card-header"><h3>{t("analytics.topQty")}</h3></div>
                    <div style={{ width: "100%", height: 280 }}>
                        {topQty.length === 0 ? (
                            <div className="empty-state"><h4>{t("common.noData")}</h4></div>
                        ) : (
                            <ResponsiveContainer>
                                <BarChart data={topQty} layout="vertical" margin={{ left: 20 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                    <XAxis type="number" tick={{ fontSize: 12 }} />
                                    <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 11 }} />
                                    <Tooltip />
                                    <Bar dataKey="quantitySold" name={t("analytics.qtySold")} fill="#2563eb" radius={[0, 6, 6, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </div>

                <div className="dashboard-card">
                    <div className="card-header"><h3>{t("analytics.paymentDistribution")}</h3></div>
                    <div style={{ width: "100%", height: 280 }}>
                        {payBreak.length === 0 ? (
                            <div className="empty-state"><h4>{t("common.noData")}</h4></div>
                        ) : (
                            <ResponsiveContainer>
                                <PieChart>
                                    <Pie
                                        data={payBreak}
                                        dataKey="value"
                                        nameKey="name"
                                        cx="50%"
                                        cy="50%"
                                        outerRadius={90}
                                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                                    >
                                        {payBreak.map((_, idx) => (
                                            <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip formatter={(v) => formatMoney(v)} />
                                </PieChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </div>
            </div>

            <div className="analytics-two-col" style={{ marginTop: 20 }}>
                <div className="dashboard-card">
                    <div className="card-header"><h3>{t("analytics.topProfit")}</h3></div>
                    <div style={{ width: "100%", height: 280 }}>
                        {topProfit.length === 0 ? (
                            <div className="empty-state"><h4>{t("common.noData")}</h4></div>
                        ) : (
                            <ResponsiveContainer>
                                <BarChart data={topProfit}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                                    <YAxis tick={{ fontSize: 12 }} />
                                    <Tooltip formatter={(v) => formatMoney(v)} />
                                    <Bar dataKey="grossProfit" name={t("dashboard.grossProfit")} fill="#16a34a" radius={[6, 6, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </div>

                <div className="dashboard-card">
                    <div className="card-header"><h3>{t("analytics.topRevenue")}</h3></div>
                    <div style={{ width: "100%", height: 280 }}>
                        {topRevenue.length === 0 ? (
                            <div className="empty-state"><h4>{t("common.noData")}</h4></div>
                        ) : (
                            <ResponsiveContainer>
                                <BarChart data={topRevenue}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                                    <YAxis tick={{ fontSize: 12 }} />
                                    <Tooltip formatter={(v) => formatMoney(v)} />
                                    <Bar dataKey="revenue" name={t("analytics.revenue")} fill="#f59e0b" radius={[6, 6, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </div>
            </div>

            {/* Product Profitability Table */}
            <div className="products-main-card" style={{ marginTop: 20 }}>
                <div className="products-toolbar">
                    <h3>{t("analytics.profitabilityTable")}</h3>
                </div>
                <div className="products-table-wrapper">
                    <table className="products-table">
                        <thead>
                            <tr>
                                <th>{t("billing.product")}</th>
                                <th>{t("analytics.avgCost")}</th>
                                <th>{t("analytics.avgSell")}</th>
                                <th>{t("analytics.profitPerUnit")}</th>
                                <th>{t("analytics.qtySold")}</th>
                                <th>{t("analytics.revenue")}</th>
                                <th>{t("dashboard.grossProfit")}</th>
                                <th>{t("analytics.margin")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {profitability.length === 0 ? (
                                <tr><td colSpan={8} style={{ textAlign: "center", padding: 24 }}>{t("common.noData")}</td></tr>
                            ) : (
                                profitability.map((p) => (
                                    <tr key={p._id}>
                                        <td><strong>{p.name}</strong></td>
                                        <td>{formatMoney(p.purchasePrice)}</td>
                                        <td>{formatMoney(p.sellingPrice)}</td>
                                        <td className="payment-paid">{formatMoney(p.profitPerUnit)}</td>
                                        <td>{p.quantitySold} {t(`units.${p.unit}`, p.unit)}</td>
                                        <td><strong>{formatMoney(p.revenue)}</strong></td>
                                        <td className="payment-paid"><strong>{formatMoney(p.grossProfit)}</strong></td>
                                        <td>{p.marginPercent}%</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Low Selling Products */}
            <div className="products-main-card" style={{ marginTop: 20 }}>
                <div className="products-toolbar">
                    <h3>{t("analytics.lowSelling")}</h3>
                </div>
                <div className="products-table-wrapper">
                    <table className="products-table">
                        <thead>
                            <tr>
                                <th>{t("billing.product")}</th>
                                <th>{t("products.category")}</th>
                                <th>{t("products.stock")}</th>
                                <th>{t("analytics.qtySold")}</th>
                                <th>{t("analytics.revenue")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {lowSelling.length === 0 ? (
                                <tr><td colSpan={5} style={{ textAlign: "center", padding: 24 }}>{t("common.noData")}</td></tr>
                            ) : (
                                lowSelling.map((p) => (
                                    <tr key={p._id}>
                                        <td><strong>{p.name}</strong></td>
                                        <td><span className="category-badge">{p.category}</span></td>
                                        <td>{p.stockQuantity} {t(`units.${p.unit}`, p.unit)}</td>
                                        <td className="payment-pending">{p.quantitySold}</td>
                                        <td>{formatMoney(p.revenue)}</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default Analytics;

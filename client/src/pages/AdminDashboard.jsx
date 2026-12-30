import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
    IndianRupee,
    TrendingUp,
    TrendingDown,
    Banknote,
    Smartphone,
    AlertCircle,
    RefreshCw,
    ShoppingBag,
    Receipt,
    Landmark,
    CreditCard,
    Zap,
    Plus,
    AlertTriangle
} from "lucide-react";
import api from "../api/api";
import { useAuth } from "../context/AuthContext";
import { formatDateTime, formatMoney } from "../utils/format";

const RANGE_OPTIONS = [
    "today",
    "yesterday",
    "last7",
    "last30",
    "thisMonth",
    "prevMonth",
    "thisYear",
    "custom"
];

const AdminDashboard = () => {
    const { user } = useAuth();
    const { t, i18n } = useTranslation();
    const navigate = useNavigate();
    const lang = i18n.language === "hi" ? "hi" : "en";

    const [preset, setPreset] = useState("today");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");

    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchDashboard = async (p = preset, s = startDate, e = endDate) => {
        try {
            setError("");
            const params = new URLSearchParams({ preset: p });
            if (p === "custom") {
                if (s) params.set("startDate", s);
                if (e) params.set("endDate", e);
            }
            const res = await api.get(`/dashboard/summary?${params.toString()}`);
            setData(res.data);
        } catch (err) {
            setError(err.response?.data?.message || "Failed to load dashboard");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchDashboard();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handlePresetChange = (nextPreset) => {
        setPreset(nextPreset);
        if (nextPreset !== "custom") {
            fetchDashboard(nextPreset, "", "");
        }
    };

    const getGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return t("common.goodMorning");
        if (hour < 17) return t("common.goodAfternoon");
        return t("common.goodEvening");
    };

    if (loading) {
        return <div className="dashboard-loading">{t("common.loading")}</div>;
    }

    const period = data?.period || {};
    const recentInvoices = data?.recentInvoices || [];
    const lowStockProducts = data?.lowStockProducts || [];

    return (
        <div className="dashboard-page">
            <div className="dashboard-header">
                <div>
                    <p>{getGreeting()} · {t("brand.name")}</p>
                    <h1>{t("common.hello")}, {user?.name}</h1>
                    <span>{t("dashboard.subtitle")}</span>
                </div>

                <div className="header-btn-group">
                    <button
                        className="secondary-action quick-sale-cta"
                        onClick={() => navigate("/admin/quick-sale")}
                    >
                        <Zap size={16} /> {t("nav.quickSale")}
                    </button>
                    <button
                        className="primary-action"
                        onClick={() => navigate("/admin/billing")}
                    >
                        <Plus size={16} /> {t("nav.billing")}
                    </button>
                </div>
            </div>

            {error && <div className="error-message">{error}</div>}

            {/* Date Filter Bar */}
            <div className="filter-strip">
                <div className="filter-pills">
                    {RANGE_OPTIONS.map((opt) => (
                        <button
                            key={opt}
                            type="button"
                            className={`tab-pill ${preset === opt ? "active" : ""}`}
                            onClick={() => handlePresetChange(opt)}
                        >
                            {t(`ranges.${opt}`)}
                        </button>
                    ))}
                </div>
                {preset === "custom" && (
                    <div className="custom-date-row">
                        <input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                        />
                        <span>—</span>
                        <input
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                        />
                        <button
                            type="button"
                            className="primary-action"
                            onClick={() => fetchDashboard("custom", startDate, endDate)}
                        >
                            {t("common.filter")}
                        </button>
                    </div>
                )}
            </div>

            {/* Key KPI Grid */}
            <div className="section-label">
                <h3>{preset === "today" ? t("dashboard.todayOverview") : t("dashboard.periodOverview")}</h3>
            </div>
            <div className="kpi-grid-5">
                <div className="kpi-card blue">
                    <div className="kpi-icon"><IndianRupee size={20} /></div>
                    <span>{preset === "today" ? t("dashboard.todaySales") : t("dashboard.totalSales")}</span>
                    <h2>{formatMoney(period.totalSales)}</h2>
                    <small>{t("dashboard.cogs")}: {formatMoney(period.totalCost)}</small>
                </div>

                <div className="kpi-card green">
                    <div className="kpi-icon"><TrendingUp size={20} /></div>
                    <span>{t("dashboard.grossProfit")}</span>
                    <h2>{formatMoney(period.grossProfit)}</h2>
                    <small>{t("dashboard.netProfit")}: <strong>{formatMoney(period.netProfit)}</strong></small>
                    {period.unitemizedRevenue > 0 && (
                        <small style={{ color: "#92400e", display: "block", marginTop: 2 }}>
                            {t("dashboard.unitemizedRevenue")}: {formatMoney(period.unitemizedRevenue)}
                        </small>
                    )}
                </div>

                <div className="kpi-card amber">
                    <div className="kpi-icon"><TrendingDown size={20} /></div>
                    <span>{preset === "today" ? t("dashboard.todayExpenses") : t("dashboard.expenses")}</span>
                    <h2>{formatMoney(period.totalExpenses)}</h2>
                    <small>{period.expenseCount || 0} entries</small>
                </div>

                <div className="kpi-card red">
                    <div className="kpi-icon"><AlertCircle size={20} /></div>
                    <span>{t("dashboard.totalOutstanding")}</span>
                    <h2>{formatMoney(period.totalOutstanding)}</h2>
                    <small>{t("dashboard.creditSales")}: {formatMoney(period.creditGenerated)}</small>
                </div>

                <div className="kpi-card slate">
                    <div className="kpi-icon"><ShoppingBag size={20} /></div>
                    <span>{t("dashboard.transactions")}</span>
                    <h2>{period.transactionsCount || 0}</h2>
                    <small>{t("dashboard.productsSold")}: {period.productsSold || 0}</small>
                </div>
            </div>

            {/* Payment Breakdown: Actual Money Received vs Credit Generated */}
            <div className="dashboard-card" style={{ marginBottom: 20 }}>
                <div className="card-header">
                    <div>
                        <h3>{t("dashboard.paymentBreakdown")}</h3>
                        <p>{t("dashboard.actualMoneyNote")}</p>
                    </div>
                    <div className="money-in-badge">
                        {t("dashboard.totalMoneyIn")}: <strong>{formatMoney(period.totalCollected)}</strong>
                    </div>
                </div>

                <div className="payment-breakdown-grid">
                    <div className="pay-card cash">
                        <Banknote size={20} />
                        <span>{t("dashboard.cashReceived")}</span>
                        <strong>{formatMoney(period.cashCollection)}</strong>
                    </div>
                    <div className="pay-card upi">
                        <Smartphone size={20} />
                        <span>{t("dashboard.upiReceived")}</span>
                        <strong>{formatMoney(period.upiCollection)}</strong>
                    </div>
                    <div className="pay-card online">
                        <CreditCard size={20} />
                        <span>{t("dashboard.onlineReceived")}</span>
                        <strong>{formatMoney(period.onlineCollection + period.cardCollection)}</strong>
                    </div>
                    <div className="pay-card bank">
                        <Landmark size={20} />
                        <span>{t("dashboard.bankTransferReceived")}</span>
                        <strong>{formatMoney(period.bankTransferCollection)}</strong>
                    </div>
                    <div className="pay-card recovered">
                        <RefreshCw size={20} />
                        <span>{t("dashboard.udhaarRecovered")}</span>
                        <strong>{formatMoney(period.udhaarRecovered)}</strong>
                    </div>
                    <div className="pay-card credit">
                        <AlertCircle size={20} />
                        <span>{t("dashboard.creditGenerated")}</span>
                        <strong>{formatMoney(period.creditGenerated)}</strong>
                    </div>
                </div>
            </div>

            {/* Bottom Grid: Recent Invoices & Low Stock Alerts + Quick Actions */}
            <div className="dashboard-grid">
                <div className="dashboard-card">
                    <div className="card-header">
                        <div>
                            <h3>{t("dashboard.recentInvoices")}</h3>
                            <p>{t("dashboard.recentInvoicesSub")}</p>
                        </div>
                        <button onClick={() => navigate("/admin/invoices")}>
                            {t("dashboard.viewAll")}
                        </button>
                    </div>

                    {recentInvoices.length === 0 ? (
                        <div className="empty-state">
                            <Receipt size={28} />
                            <h4>{t("common.noData")}</h4>
                        </div>
                    ) : (
                        <div className="sales-list">
                            {recentInvoices.map((inv) => (
                                <div
                                    className="sale-row clickable"
                                    key={inv._id}
                                    onClick={() => navigate(`/admin/invoices?view=${inv._id}`)}
                                >
                                    <div>
                                        <strong>
                                            {inv.invoiceNumber} · {inv.customerSnapshot?.name || t("common.walkIn")}
                                        </strong>
                                        <span>
                                            {inv.items?.length || 0} item(s) · {formatDateTime(inv.invoiceDate, lang)}
                                        </span>
                                    </div>
                                    <div className="sale-right">
                                        <strong>{formatMoney(inv.finalAmount)}</strong>
                                        <span
                                            className={
                                                inv.paymentStatus === "PAID"
                                                    ? "payment-paid"
                                                    : "payment-pending"
                                            }
                                        >
                                            {t(`paymentStatus.${inv.paymentStatus}`, inv.paymentStatus)}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="dashboard-card">
                    <div className="card-header">
                        <div>
                            <h3>{t("dashboard.lowStockAlerts")}</h3>
                            <p>{t("dashboard.lowStockSub")}</p>
                        </div>
                        <button onClick={() => navigate("/admin/products")}>
                            {t("dashboard.viewAll")}
                        </button>
                    </div>

                    {lowStockProducts.length === 0 ? (
                        <div className="empty-state">
                            <h4>{t("dashboard.allStockHealthy")}</h4>
                        </div>
                    ) : (
                        <div className="sales-list">
                            {lowStockProducts.map((p) => (
                                <div className="sale-row" key={p._id}>
                                    <div>
                                        <strong>
                                            <AlertTriangle size={14} style={{ color: "#d97706", marginRight: 5 }} />
                                            {p.name}
                                        </strong>
                                        <span>{p.category}</span>
                                    </div>
                                    <div className="sale-right">
                                        <strong className={p.stockQuantity <= 0 ? "payment-pending" : ""}>
                                            {p.stockQuantity} {t(`units.${p.unit}`, p.unit)}
                                        </strong>
                                        <span style={{ fontSize: 11 }}>
                                            {p.stockQuantity <= 0
                                                ? t("products.outOfStock")
                                                : t("products.lowStock")}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    <div style={{ marginTop: 18 }}>
                        <h4 style={{ marginBottom: 10, fontSize: 14 }}>{t("dashboard.quickActions")}</h4>
                        <div className="quick-actions">
                            <button onClick={() => navigate("/admin/quick-sale")}>{t("nav.quickSale")}</button>
                            <button onClick={() => navigate("/admin/billing")}>{t("nav.billing")}</button>
                            <button onClick={() => navigate("/admin/payments")}>{t("nav.payments")}</button>
                            <button onClick={() => navigate("/admin/expenses")}>{t("nav.expenses")}</button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AdminDashboard;

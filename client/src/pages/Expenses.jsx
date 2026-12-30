import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { TrendingDown, Trash2, Receipt } from "lucide-react";
import api from "../api/api";
import {
    EXPENSE_CATEGORY_OPTIONS,
    formatDate,
    formatMoney,
    PAYMENT_METHOD_OPTIONS
} from "../utils/format";

const Expenses = () => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language === "hi" ? "hi" : "en";

    const [expenses, setExpenses] = useState([]);
    const [totalAmount, setTotalAmount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [preset, setPreset] = useState("thisMonth");

    const [form, setForm] = useState({
        title: "",
        amount: "",
        category: "ELECTRICITY",
        paymentMethod: "CASH",
        expenseDate: new Date().toISOString().slice(0, 10),
        description: ""
    });

    const loadExpenses = async (p = preset) => {
        try {
            const res = await api.get(`/expenses?preset=${p}`);
            setExpenses(res.data.expenses || []);
            setTotalAmount(res.data.totalAmount || 0);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to load expenses");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadExpenses(preset);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [preset]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!form.title.trim() || Number(form.amount) <= 0) {
            toast.error(t("validation.positiveAmount"));
            return;
        }
        setSaving(true);
        try {
            await api.post("/expenses", {
                ...form,
                title: form.title.trim(),
                amount: Number(form.amount),
                description: form.description.trim()
            });
            toast.success("Expense recorded successfully!");
            setForm({
                title: "",
                amount: "",
                category: "ELECTRICITY",
                paymentMethod: "CASH",
                expenseDate: new Date().toISOString().slice(0, 10),
                description: ""
            });
            await loadExpenses(preset);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to record expense");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm(t("expenses.confirmDelete"))) return;
        try {
            await api.delete(`/expenses/${id}`);
            toast.success("Expense deleted");
            await loadExpenses(preset);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to delete expense");
        }
    };

    if (loading) return <div className="dashboard-loading">{t("common.loading")}</div>;

    return (
        <div className="purchases-page">
            <div className="purchases-page-header">
                <div>
                    <p className="page-eyebrow">{t("expenses.eyebrow")}</p>
                    <h1>{t("expenses.title")}</h1>
                    <span>{t("expenses.subtitle")}</span>
                </div>
                <select value={preset} onChange={(e) => setPreset(e.target.value)} className="compact-select">
                    <option value="today">{t("ranges.today")}</option>
                    <option value="last7">{t("ranges.last7")}</option>
                    <option value="thisMonth">{t("ranges.thisMonth")}</option>
                    <option value="prevMonth">{t("ranges.prevMonth")}</option>
                    <option value="thisYear">{t("ranges.thisYear")}</option>
                    <option value="all">{t("ranges.all")}</option>
                </select>
            </div>

            <div className="product-summary-grid">
                <div className="product-summary-card">
                    <div className="summary-icon danger"><TrendingDown size={20} /></div>
                    <div>
                        <span>{t("expenses.totalExpenses")}</span>
                        <strong>{formatMoney(totalAmount)}</strong>
                    </div>
                </div>
                <div className="product-summary-card">
                    <div className="summary-icon"><Receipt size={20} /></div>
                    <div>
                        <span>{t("expenses.expenseCount")}</span>
                        <strong>{expenses.length}</strong>
                    </div>
                </div>
            </div>

            <div className="purchase-layout">
                <div className="purchase-form-card">
                    <div className="purchase-card-header">
                        <h3>{t("expenses.addExpense")}</h3>
                    </div>

                    <form onSubmit={handleSubmit}>
                        <div className="purchase-form-group">
                            <label>{t("expenses.expenseTitle")} *</label>
                            <input
                                type="text"
                                value={form.title}
                                onChange={(e) => setForm({ ...form, title: e.target.value })}
                                placeholder={t("expenses.titlePlaceholder")}
                                required
                            />
                        </div>

                        <div className="purchase-form-row">
                            <div className="purchase-form-group">
                                <label>{t("common.amount")} (₹) *</label>
                                <input
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    value={form.amount}
                                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                                    placeholder="₹0"
                                    required
                                />
                            </div>
                            <div className="purchase-form-group">
                                <label>{t("expenses.expenseDate")}</label>
                                <input
                                    type="date"
                                    value={form.expenseDate}
                                    onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
                                />
                            </div>
                        </div>

                        <div className="purchase-form-row">
                            <div className="purchase-form-group">
                                <label>{t("expenses.category")}</label>
                                <select
                                    value={form.category}
                                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                                >
                                    {EXPENSE_CATEGORY_OPTIONS.map((cat) => (
                                        <option key={cat} value={cat}>
                                            {t(`expenseCategories.${cat}`)}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="purchase-form-group">
                                <label>{t("expenses.paymentMethod")}</label>
                                <select
                                    value={form.paymentMethod}
                                    onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                                >
                                    {PAYMENT_METHOD_OPTIONS.map((m) => (
                                        <option key={m} value={m}>
                                            {t(`paymentMethods.${m}`)}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="purchase-form-group">
                            <label>{t("expenses.description")}</label>
                            <textarea
                                rows="2"
                                value={form.description}
                                onChange={(e) => setForm({ ...form, description: e.target.value })}
                                placeholder={t("expenses.descPlaceholder")}
                            />
                        </div>

                        <button type="submit" className="purchase-submit-button" disabled={saving}>
                            {saving ? t("common.saving") : t("expenses.addExpense")}
                        </button>
                    </form>
                </div>

                <div className="purchase-history-card">
                    <div className="purchase-card-header">
                        <h3>{t("expenses.history")}</h3>
                    </div>

                    <div className="purchase-table-wrapper">
                        <table className="purchase-table">
                            <thead>
                                <tr>
                                    <th>{t("expenses.expenseTitle")}</th>
                                    <th>{t("expenses.category")}</th>
                                    <th>{t("expenses.paymentMethod")}</th>
                                    <th>{t("common.amount")}</th>
                                    <th>{t("common.date")}</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                {expenses.length === 0 ? (
                                    <tr><td colSpan={6} style={{ textAlign: "center", padding: 24 }}>{t("common.noData")}</td></tr>
                                ) : (
                                    expenses.map((exp) => (
                                        <tr key={exp._id}>
                                            <td>
                                                <strong>{exp.title}</strong>
                                                {exp.description && <div className="tiny-sub">{exp.description}</div>}
                                            </td>
                                            <td>
                                                <span className="category-badge">
                                                    {t(`expenseCategories.${exp.category}`, exp.category)}
                                                </span>
                                            </td>
                                            <td>{t(`paymentMethods.${exp.paymentMethod}`, exp.paymentMethod)}</td>
                                            <td className="payment-pending"><strong>{formatMoney(exp.amount)}</strong></td>
                                            <td>{formatDate(exp.expenseDate, lang)}</td>
                                            <td>
                                                <button
                                                    type="button"
                                                    className="icon-action delete"
                                                    onClick={() => handleDelete(exp._id)}
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Expenses;

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { Wallet, IndianRupee, Clock, AlertTriangle } from "lucide-react";
import api from "../api/api";
import { formatDateTime, formatMoney, PAYMENT_METHOD_OPTIONS } from "../utils/format";

const Payments = () => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language === "hi" ? "hi" : "en";

    const [payments, setPayments] = useState([]);
    const [customers, setCustomers] = useState([]);
    const [invoices, setInvoices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [mode, setMode] = useState("general"); // "general" | "specific"
    const [form, setForm] = useState({
        customerId: "",
        invoiceId: "",
        amount: "",
        paymentMethod: "CASH",
        referenceId: "",
        notes: ""
    });

    const fetchData = async () => {
        try {
            const [payRes, custRes, invRes] = await Promise.all([
                api.get("/payments"),
                api.get("/customers"),
                api.get("/invoices")
            ]);
            setPayments(payRes.data.payments || []);
            setCustomers(custRes.data.customers || []);
            setInvoices(invRes.data.invoices || []);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to load payments");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const customersWithDue = useMemo(
        () => customers.filter((c) => (c.totalOutstanding || 0) > 0),
        [customers]
    );

    const selectedCustomer = useMemo(
        () => customersWithDue.find((c) => c._id === form.customerId),
        [customersWithDue, form.customerId]
    );

    const pendingInvoicesForCustomer = useMemo(
        () =>
            invoices.filter(
                (inv) =>
                    inv.remainingAmount > 0 &&
                    (inv.customer?._id === form.customerId || inv.customer === form.customerId)
            ),
        [invoices, form.customerId]
    );

    const totalCollected = useMemo(
        () => payments.reduce((sum, p) => sum + (p.amount || 0), 0),
        [payments]
    );
    const totalPendingInvoices = useMemo(
        () => invoices.filter((i) => i.remainingAmount > 0).length,
        [invoices]
    );
    const totalOutstanding = useMemo(
        () => customers.reduce((sum, c) => sum + (c.totalOutstanding || 0), 0),
        [customers]
    );

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!form.customerId) {
            toast.error(t("validation.selectCustomer"));
            return;
        }
        const amt = Number(form.amount);
        if (!Number.isFinite(amt) || amt <= 0) {
            toast.error(t("validation.positiveAmount"));
            return;
        }

        setSaving(true);
        try {
            await api.post("/payments", {
                customerId: form.customerId,
                invoiceId: mode === "specific" ? form.invoiceId || undefined : undefined,
                amount: amt,
                paymentMethod: form.paymentMethod,
                referenceId: form.referenceId.trim(),
                notes: form.notes.trim()
            });
            toast.success("Payment recorded successfully!");
            setForm({
                customerId: "",
                invoiceId: "",
                amount: "",
                paymentMethod: "CASH",
                referenceId: "",
                notes: ""
            });
            await fetchData();
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to record payment");
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <div className="dashboard-loading">{t("common.loading")}</div>;

    return (
        <div className="purchases-page">
            <div className="purchases-page-header">
                <div>
                    <p className="page-eyebrow">{t("payments.eyebrow")}</p>
                    <h1>{t("payments.title")}</h1>
                    <span>{t("payments.subtitle")}</span>
                </div>
            </div>

            <div className="product-summary-grid">
                <div className="product-summary-card">
                    <div className="summary-icon"><Wallet size={20} /></div>
                    <div>
                        <span>{t("payments.totalPayments")}</span>
                        <strong>{payments.length}</strong>
                    </div>
                </div>
                <div className="product-summary-card">
                    <div className="summary-icon success"><IndianRupee size={20} /></div>
                    <div>
                        <span>{t("payments.totalCollected")}</span>
                        <strong>{formatMoney(totalCollected)}</strong>
                    </div>
                </div>
                <div className="product-summary-card">
                    <div className="summary-icon warning"><Clock size={20} /></div>
                    <div>
                        <span>{t("payments.pendingBills")}</span>
                        <strong>{totalPendingInvoices}</strong>
                    </div>
                </div>
                <div className="product-summary-card">
                    <div className="summary-icon danger"><AlertTriangle size={20} /></div>
                    <div>
                        <span>{t("payments.totalOutstanding")}</span>
                        <strong>{formatMoney(totalOutstanding)}</strong>
                    </div>
                </div>
            </div>

            <div className="purchase-layout">
                <div className="purchase-form-card">
                    <div className="purchase-card-header">
                        <div>
                            <h3>{t("payments.recordPayment")}</h3>
                            <p>{t("payments.subtitle")}</p>
                        </div>
                    </div>

                    <div className="tab-bar" style={{ marginBottom: 14 }}>
                        <button
                            type="button"
                            className={`tab-pill ${mode === "general" ? "active" : ""}`}
                            onClick={() => setMode("general")}
                        >
                            {t("payments.modeGeneral")}
                        </button>
                        <button
                            type="button"
                            className={`tab-pill ${mode === "specific" ? "active" : ""}`}
                            onClick={() => setMode("specific")}
                        >
                            {t("payments.modeSpecific")}
                        </button>
                    </div>

                    <form onSubmit={handleSubmit}>
                        <div className="purchase-form-group">
                            <label>{t("payments.selectCustomer")} *</label>
                            <select
                                value={form.customerId}
                                onChange={(e) => {
                                    const cid = e.target.value;
                                    const cust = customersWithDue.find((c) => c._id === cid);
                                    setForm((prev) => ({
                                        ...prev,
                                        customerId: cid,
                                        invoiceId: "",
                                        amount: mode === "general" && cust ? String(cust.totalOutstanding) : ""
                                    }));
                                }}
                                required
                            >
                                <option value="">{t("billing.chooseCustomer")}</option>
                                {customersWithDue.map((c) => (
                                    <option key={c._id} value={c._id}>
                                        {c.name} ({c.phone}) — {formatMoney(c.totalOutstanding)}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {mode === "specific" && (
                            <div className="purchase-form-group">
                                <label>{t("payments.selectBill")} *</label>
                                <select
                                    value={form.invoiceId}
                                    onChange={(e) => {
                                        const iid = e.target.value;
                                        const inv = pendingInvoicesForCustomer.find((i) => i._id === iid);
                                        setForm((prev) => ({
                                            ...prev,
                                            invoiceId: iid,
                                            amount: inv ? String(inv.remainingAmount) : ""
                                        }));
                                    }}
                                    disabled={!form.customerId}
                                    required
                                >
                                    <option value="">{t("payments.selectBill")}</option>
                                    {pendingInvoicesForCustomer.map((inv) => (
                                        <option key={inv._id} value={inv._id}>
                                            {inv.invoiceNumber} — {t("common.remaining")}: {formatMoney(inv.remainingAmount)}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {selectedCustomer && (
                            <div className="sale-estimate-box">
                                <span>{t("customers.outstanding")}</span>
                                <strong>{formatMoney(selectedCustomer.totalOutstanding)}</strong>
                            </div>
                        )}

                        <div className="purchase-form-row">
                            <div className="purchase-form-group">
                                <label>{t("common.amount")} (₹) *</label>
                                <input
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    value={form.amount}
                                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                                    required
                                />
                            </div>
                            <div className="purchase-form-group">
                                <label>{t("payments.method")}</label>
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
                            <label>{t("common.reference")}</label>
                            <input
                                type="text"
                                placeholder={t("payments.refPlaceholder")}
                                value={form.referenceId}
                                onChange={(e) => setForm({ ...form, referenceId: e.target.value })}
                            />
                        </div>

                        <div className="purchase-form-group">
                            <label>{t("common.notes")}</label>
                            <textarea
                                rows="2"
                                placeholder={t("common.optional")}
                                value={form.notes}
                                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                            />
                        </div>

                        <button
                            type="submit"
                            className="purchase-submit-button"
                            disabled={saving || customersWithDue.length === 0}
                        >
                            {saving ? t("common.saving") : t("payments.recordPayment")}
                        </button>
                    </form>
                </div>

                <div className="purchase-history-card">
                    <div className="purchase-card-header">
                        <div>
                            <h3>{t("payments.history")}</h3>
                            <p>{payments.length}</p>
                        </div>
                    </div>

                    <div className="purchase-table-wrapper">
                        <table className="purchase-table">
                            <thead>
                                <tr>
                                    <th>{t("customers.customer")}</th>
                                    <th>{t("common.amount")}</th>
                                    <th>{t("payments.method")}</th>
                                    <th>{t("payments.paymentType")}</th>
                                    <th>{t("common.reference")}</th>
                                    <th>{t("common.date")}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {payments.length === 0 ? (
                                    <tr><td colSpan={6} style={{ textAlign: "center", padding: 24 }}>{t("common.noData")}</td></tr>
                                ) : (
                                    payments.map((p) => (
                                        <tr key={p._id}>
                                            <td><strong>{p.customer?.name || t("common.walkIn")}</strong></td>
                                            <td className="payment-paid"><strong>{formatMoney(p.amount)}</strong></td>
                                            <td>
                                                <span className="category-badge">
                                                    {t(`paymentMethods.${p.paymentMethod}`, p.paymentMethod)}
                                                </span>
                                            </td>
                                            <td>{t(`payments.types.${p.paymentType}`, p.paymentType)}</td>
                                            <td>{p.referenceId || p.invoice?.invoiceNumber || "-"}</td>
                                            <td>{formatDateTime(p.receivedAt || p.createdAt, lang)}</td>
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

export default Payments;

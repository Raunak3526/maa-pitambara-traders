import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { ArrowLeft, Printer, MessageCircle, Wallet, Phone, MapPin, Landmark } from "lucide-react";
import api from "../api/api";
import { formatDate, formatDateTime, formatMoney, PAYMENT_METHOD_OPTIONS } from "../utils/format";
import { openWhatsAppChat } from "../utils/invoicePdf";

const CustomerProfile = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { t, i18n } = useTranslation();
    const lang = i18n.language === "hi" ? "hi" : "en";

    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState("ledger");

    const [showPayModal, setShowPayModal] = useState(false);
    const [payAmount, setPayAmount] = useState("");
    const [payMethod, setPayMethod] = useState("CASH");
    const [payRef, setPayRef] = useState("");
    const [payNotes, setPayNotes] = useState("");
    const [savingPay, setSavingPay] = useState(false);

    const loadProfile = async () => {
        try {
            const res = await api.get(`/customers/${id}/profile`);
            setData(res.data);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to load customer profile");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadProfile();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    const handleRepay = async (e) => {
        e.preventDefault();
        const amt = Number(payAmount);
        if (!Number.isFinite(amt) || amt <= 0) {
            toast.error(t("validation.positiveAmount"));
            return;
        }
        setSavingPay(true);
        try {
            await api.post("/payments", {
                customerId: id,
                amount: amt,
                paymentMethod: payMethod,
                referenceId: payRef.trim(),
                notes: payNotes.trim()
            });
            toast.success("Repayment recorded successfully!");
            setShowPayModal(false);
            setPayAmount("");
            setPayRef("");
            setPayNotes("");
            await loadProfile();
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to record repayment");
        } finally {
            setSavingPay(false);
        }
    };

    const handleWhatsApp = async () => {
        const c = data.customer;
        const msg = t("communications.templates.udhaarBody", {
            name: c.name,
            amount: Number(data.stats.totalOutstanding || 0).toLocaleString("en-IN")
        });
        openWhatsAppChat(c.phone, msg);
        try {
            await api.post("/communications/whatsapp", {
                customerId: c._id,
                phone: c.phone,
                messageType: "UDHAAR_BALANCE",
                language: lang,
                message: msg
            });
        } catch {
            // silent
        }
    };

    if (loading) {
        return <div className="dashboard-loading">{t("common.loading")}</div>;
    }
    if (!data?.customer) {
        return (
            <div className="products-page">
                <button className="table-pill-btn" onClick={() => navigate("/admin/customers")}>
                    <ArrowLeft size={16} /> {t("common.back")}
                </button>
                <div className="error-message">Customer not found</div>
            </div>
        );
    }

    const { customer, stats, ledger, invoices, payments, sales } = data;

    return (
        <div className="products-page">
            <div className="products-page-header no-print">
                <div>
                    <button className="table-pill-btn" onClick={() => navigate("/admin/customers")} style={{ marginBottom: 8 }}>
                        <ArrowLeft size={15} /> {t("common.back")}
                    </button>
                    <p className="page-eyebrow">{t("customerProfile.eyebrow")}</p>
                    <h1>{customer.name}</h1>
                    <div className="profile-meta-row">
                        <span><Phone size={14} /> +91 {customer.phone}</span>
                        {customer.address && <span><MapPin size={14} /> {customer.address}</span>}
                        {customer.landmark && <span><Landmark size={14} /> {customer.landmark}</span>}
                    </div>
                </div>
                <div className="header-btn-group">
                    {stats.totalOutstanding > 0 && (
                        <button
                            className="primary-action"
                            onClick={() => {
                                setPayAmount(String(stats.totalOutstanding));
                                setShowPayModal(true);
                            }}
                        >
                            <Wallet size={17} /> {t("customerProfile.recordRepayment")}
                        </button>
                    )}
                    <button className="secondary-action whatsapp-btn" onClick={handleWhatsApp}>
                        <MessageCircle size={17} /> {t("common.shareWhatsapp")}
                    </button>
                    <button className="secondary-action" onClick={() => window.print()}>
                        <Printer size={17} /> {t("customerProfile.printStatement")}
                    </button>
                </div>
            </div>

            <div className="product-summary-grid">
                <div className="product-summary-card">
                    <div className="summary-icon">₹</div>
                    <div>
                        <span>{t("customerProfile.totalPurchases")}</span>
                        <strong>{formatMoney(stats.totalPurchases)}</strong>
                    </div>
                </div>
                <div className="product-summary-card">
                    <div className="summary-icon success">✓</div>
                    <div>
                        <span>{t("customerProfile.totalPaid")}</span>
                        <strong>{formatMoney(stats.totalPaid)}</strong>
                    </div>
                </div>
                <div className="product-summary-card">
                    <div className={`summary-icon ${stats.totalOutstanding > 0 ? "danger" : "success"}`}>!</div>
                    <div>
                        <span>{t("customerProfile.outstandingUdhaar")}</span>
                        <strong>{formatMoney(stats.totalOutstanding)}</strong>
                    </div>
                </div>
                <div className="product-summary-card">
                    <div className="summary-icon">🧾</div>
                    <div>
                        <span>{t("customerProfile.tabInvoices")}</span>
                        <strong>{stats.invoicesCount}</strong>
                    </div>
                </div>
            </div>

            <div className="products-main-card">
                <div className="tab-bar tab-bar-pad no-print">
                    {[
                        { key: "ledger", label: t("customerProfile.tabLedger") },
                        { key: "invoices", label: `${t("customerProfile.tabInvoices")} (${invoices.length})` },
                        { key: "payments", label: `${t("customerProfile.tabPayments")} (${payments.length})` },
                        { key: "items", label: `${t("customerProfile.tabItems")} (${sales.length})` }
                    ].map((tab) => (
                        <button
                            key={tab.key}
                            type="button"
                            className={`tab-pill ${activeTab === tab.key ? "active" : ""}`}
                            onClick={() => setActiveTab(tab.key)}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {activeTab === "ledger" && (
                    <div className="products-table-wrapper">
                        <table className="products-table">
                            <thead>
                                <tr>
                                    <th>{t("common.date")}</th>
                                    <th>{t("common.reference")}</th>
                                    <th>{t("customerProfile.particulars")}</th>
                                    <th>{t("customerProfile.debit")}</th>
                                    <th>{t("customerProfile.credit")}</th>
                                    <th>{t("customerProfile.balance")}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {ledger.length === 0 ? (
                                    <tr><td colSpan={6} style={{ textAlign: "center", padding: 28 }}>{t("common.noData")}</td></tr>
                                ) : (
                                    ledger.map((row) => (
                                        <tr key={row.id}>
                                            <td>{formatDateTime(row.date, lang)}</td>
                                            <td><strong>{row.reference}</strong></td>
                                            <td>{row.description}</td>
                                            <td className="payment-pending">
                                                {row.debit > 0 ? formatMoney(row.debit) : "-"}
                                            </td>
                                            <td className="payment-paid">
                                                {row.credit > 0 ? formatMoney(row.credit) : "-"}
                                            </td>
                                            <td><strong>{formatMoney(row.balanceAfter)}</strong></td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                )}

                {activeTab === "invoices" && (
                    <div className="products-table-wrapper">
                        <table className="products-table">
                            <thead>
                                <tr>
                                    <th>{t("billing.invoiceNumber")}</th>
                                    <th>{t("common.date")}</th>
                                    <th>{t("common.total")}</th>
                                    <th>{t("common.paid")}</th>
                                    <th>{t("common.remaining")}</th>
                                    <th>{t("common.status")}</th>
                                    <th>{t("common.actions")}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {invoices.length === 0 ? (
                                    <tr><td colSpan={7} style={{ textAlign: "center", padding: 28 }}>{t("common.noData")}</td></tr>
                                ) : (
                                    invoices.map((inv) => (
                                        <tr key={inv._id}>
                                            <td><strong>{inv.invoiceNumber}</strong></td>
                                            <td>{formatDate(inv.invoiceDate, lang)}</td>
                                            <td>{formatMoney(inv.finalAmount)}</td>
                                            <td className="payment-paid">{formatMoney(inv.paidAmount)}</td>
                                            <td className="payment-pending">{formatMoney(inv.remainingAmount)}</td>
                                            <td>
                                                <span className={`product-status ${inv.paymentStatus === "PAID" ? "good" : inv.paymentStatus === "PARTIAL" ? "low" : "out"}`}>
                                                    <i></i>{t(`paymentStatus.${inv.paymentStatus}`, inv.paymentStatus)}
                                                </span>
                                            </td>
                                            <td>
                                                <button
                                                    className="table-pill-btn primary"
                                                    onClick={() => navigate(`/admin/invoices?view=${inv._id}`)}
                                                >
                                                    {t("common.view")}
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                )}

                {activeTab === "payments" && (
                    <div className="products-table-wrapper">
                        <table className="products-table">
                            <thead>
                                <tr>
                                    <th>{t("common.date")}</th>
                                    <th>{t("common.amount")}</th>
                                    <th>{t("payments.method")}</th>
                                    <th>{t("payments.paymentType")}</th>
                                    <th>{t("common.reference")}</th>
                                    <th>{t("common.notes")}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {payments.length === 0 ? (
                                    <tr><td colSpan={6} style={{ textAlign: "center", padding: 28 }}>{t("common.noData")}</td></tr>
                                ) : (
                                    payments.map((p) => (
                                        <tr key={p._id}>
                                            <td>{formatDateTime(p.receivedAt || p.createdAt, lang)}</td>
                                            <td className="payment-paid"><strong>{formatMoney(p.amount)}</strong></td>
                                            <td><span className="category-badge">{t(`paymentMethods.${p.paymentMethod}`, p.paymentMethod)}</span></td>
                                            <td>{t(`payments.types.${p.paymentType}`, p.paymentType)}</td>
                                            <td>{p.referenceId || p.invoice?.invoiceNumber || "-"}</td>
                                            <td>{p.notes || "-"}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                )}

                {activeTab === "items" && (
                    <div className="products-table-wrapper">
                        <table className="products-table">
                            <thead>
                                <tr>
                                    <th>{t("common.date")}</th>
                                    <th>{t("billing.product")}</th>
                                    <th>{t("billing.qty")}</th>
                                    <th>{t("common.total")}</th>
                                    <th>{t("common.paid")}</th>
                                    <th>{t("common.remaining")}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sales.length === 0 ? (
                                    <tr><td colSpan={6} style={{ textAlign: "center", padding: 28 }}>{t("common.noData")}</td></tr>
                                ) : (
                                    sales.map((s) => (
                                        <tr key={s._id}>
                                            <td>{formatDate(s.createdAt, lang)}</td>
                                            <td><strong>{s.product?.name || "-"}</strong></td>
                                            <td>{s.quantity} {s.product?.unit || ""}</td>
                                            <td>{formatMoney(s.totalAmount)}</td>
                                            <td className="payment-paid">{formatMoney(s.paidAmount)}</td>
                                            <td className="payment-pending">{formatMoney(s.remainingAmount)}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {showPayModal && (
                <div className="product-modal-overlay" onMouseDown={() => !savingPay && setShowPayModal(false)}>
                    <div className="product-modal" onMouseDown={(e) => e.stopPropagation()}>
                        <div className="product-modal-header">
                            <div>
                                <h3>{t("customerProfile.recordRepayment")}</h3>
                                <p>{customer.name} · {t("customerProfile.outstandingUdhaar")}: {formatMoney(stats.totalOutstanding)}</p>
                            </div>
                            <button className="modal-close-button" onClick={() => setShowPayModal(false)}>×</button>
                        </div>
                        <form onSubmit={handleRepay}>
                            <div className="purchase-form-row">
                                <div className="purchase-form-group">
                                    <label>{t("common.amount")} (₹) *</label>
                                    <input
                                        type="number"
                                        min="0.01"
                                        step="0.01"
                                        max={stats.totalOutstanding}
                                        value={payAmount}
                                        onChange={(e) => setPayAmount(e.target.value)}
                                        required
                                    />
                                </div>
                                <div className="purchase-form-group">
                                    <label>{t("payments.method")}</label>
                                    <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                                        {PAYMENT_METHOD_OPTIONS.map((m) => (
                                            <option key={m} value={m}>{t(`paymentMethods.${m}`)}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div className="purchase-form-group">
                                <label>{t("common.reference")}</label>
                                <input
                                    type="text"
                                    value={payRef}
                                    onChange={(e) => setPayRef(e.target.value)}
                                    placeholder={t("payments.refPlaceholder")}
                                />
                            </div>
                            <div className="purchase-form-group">
                                <label>{t("common.notes")}</label>
                                <input
                                    type="text"
                                    value={payNotes}
                                    onChange={(e) => setPayNotes(e.target.value)}
                                    placeholder={t("common.optional")}
                                />
                            </div>
                            <div className="product-modal-actions">
                                <button type="button" className="modal-cancel-button" onClick={() => setShowPayModal(false)}>
                                    {t("common.cancel")}
                                </button>
                                <button type="submit" className="purchase-submit-button" disabled={savingPay}>
                                    {savingPay ? t("common.saving") : t("common.save")}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CustomerProfile;

import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { Bell, MessageCircle, Send } from "lucide-react";
import api from "../api/api";
import { formatDateTime } from "../utils/format";
import { openWhatsAppChat } from "../utils/invoicePdf";

const Notifications = () => {
    const location = useLocation();
    const { t, i18n } = useTranslation();
    const lang = i18n.language === "hi" ? "hi" : "en";

    const [activeTab, setActiveTab] = useState("send");
    const [notifications, setNotifications] = useState([]);
    const [commLogs, setCommLogs] = useState([]);
    const [customers, setCustomers] = useState([]);
    const [status, setStatus] = useState({ sms: { configured: false }, whatsapp: { configured: false } });
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);

    const [formData, setFormData] = useState({
        customerId: location.state?.customerId || "",
        type: "UDHAAR_REMINDER",
        title: "",
        message: ""
    });

    const fetchData = async () => {
        try {
            const [notifRes, custRes, logRes, statRes] = await Promise.all([
                api.get("/notifications"),
                api.get("/customers"),
                api.get("/communications/logs"),
                api.get("/communications/status")
            ]);
            setNotifications(notifRes.data.notifications || []);
            setCustomers(custRes.data.customers || []);
            setCommLogs(logRes.data.logs || []);
            setStatus(statRes.data);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to load notifications");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const selectedCustomer = customers.find((c) => c._id === formData.customerId);

    const applyTemplate = (type) => {
        const name = selectedCustomer?.name || (lang === "hi" ? "ग्राहक" : "Customer");
        const due = Number(selectedCustomer?.totalOutstanding || 0).toLocaleString("en-IN");

        if (type === "UDHAAR_REMINDER") {
            setFormData((prev) => ({
                ...prev,
                type,
                title: t("communications.templates.udhaarTitle"),
                message: t("communications.templates.udhaarBody", { name, amount: due })
            }));
        } else if (type === "PAYMENT_REMINDER") {
            setFormData((prev) => ({
                ...prev,
                type,
                title: t("communications.templates.udhaarTitle"),
                message: t("communications.templates.paymentConfirm", {
                    name,
                    amount: "0",
                    due
                })
            }));
        } else {
            setFormData((prev) => ({
                ...prev,
                type: "GENERAL",
                title: lang === "hi" ? "दुकान सूचना" : "Shop Update",
                message:
                    lang === "hi"
                        ? `नमस्ते ${name}, MAA PITAMBARA TRADERS में नया स्टॉक आ गया है। आज ही पधारें!`
                        : `Dear ${name}, fresh stock has arrived at MAA PITAMBARA TRADERS. Visit us today!`
            }));
        }
    };

    const handleSendInApp = async (e) => {
        e.preventDefault();
        if (!formData.customerId || !formData.title.trim() || !formData.message.trim()) {
            toast.error(t("validation.requiredField"));
            return;
        }
        setSending(true);
        try {
            await api.post("/notifications", {
                customerId: formData.customerId,
                type: formData.type,
                title: formData.title.trim(),
                message: formData.message.trim()
            });
            toast.success("In-app notification sent!");
            await fetchData();
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to send notification");
        } finally {
            setSending(false);
        }
    };

    const handleSendWhatsApp = async () => {
        if (!selectedCustomer || !formData.message.trim()) {
            toast.error(t("validation.selectCustomer"));
            return;
        }
        setSending(true);
        try {
            openWhatsAppChat(selectedCustomer.phone, formData.message.trim());
            await api.post("/communications/whatsapp", {
                customerId: selectedCustomer._id,
                phone: selectedCustomer.phone,
                messageType: formData.type === "GENERAL" ? "GENERAL" : "PAYMENT_REMINDER",
                language: lang,
                subject: formData.title.trim(),
                message: formData.message.trim()
            });
            toast.success("WhatsApp opened & logged in history");
            await fetchData();
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to log WhatsApp share");
        } finally {
            setSending(false);
        }
    };

    const handleSendSms = async () => {
        if (!selectedCustomer || !formData.message.trim()) {
            toast.error(t("validation.selectCustomer"));
            return;
        }
        setSending(true);
        try {
            const res = await api.post("/communications/sms", {
                customerId: selectedCustomer._id,
                phone: selectedCustomer.phone,
                messageType: formData.type === "GENERAL" ? "GENERAL" : "PAYMENT_REMINDER",
                language: lang,
                subject: formData.title.trim(),
                message: formData.message.trim()
            });
            if (res.data.success) {
                toast.success(res.data.message);
            } else {
                toast(res.data.message, { duration: 5000 });
            }
            await fetchData();
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to send SMS");
        } finally {
            setSending(false);
        }
    };

    if (loading) return <div className="dashboard-loading">{t("common.loading")}</div>;

    return (
        <div className="purchases-page">
            <div className="purchases-page-header">
                <div>
                    <p className="page-eyebrow">{t("communications.eyebrow")}</p>
                    <h1>{t("communications.title")}</h1>
                    <span>{t("communications.subtitle")}</span>
                </div>
                <div className="header-btn-group">
                    <span className={`product-status ${status.sms?.configured ? "good" : "low"}`}>
                        <i></i> {t("communications.smsStatus")}:{" "}
                        {status.sms?.configured ? status.sms.provider : t("communications.manualMode")}
                    </span>
                    <span className={`product-status ${status.whatsapp?.configured ? "good" : "low"}`}>
                        <i></i> {t("communications.waStatus")}:{" "}
                        {status.whatsapp?.configured ? t("communications.configured") : t("communications.manualMode")}
                    </span>
                </div>
            </div>

            <div className="tab-bar" style={{ marginBottom: 16 }}>
                <button
                    type="button"
                    className={`tab-pill ${activeTab === "send" ? "active" : ""}`}
                    onClick={() => setActiveTab("send")}
                >
                    {t("communications.inAppTab")}
                </button>
                <button
                    type="button"
                    className={`tab-pill ${activeTab === "history" ? "active" : ""}`}
                    onClick={() => setActiveTab("history")}
                >
                    {t("communications.historyTab")} ({commLogs.length})
                </button>
            </div>

            {activeTab === "send" ? (
                <div className="purchase-layout">
                    <div className="purchase-form-card">
                        <form onSubmit={handleSendInApp}>
                            <div className="purchase-form-group">
                                <label>{t("customers.customer")} *</label>
                                <select
                                    value={formData.customerId}
                                    onChange={(e) => setFormData({ ...formData, customerId: e.target.value })}
                                    required
                                >
                                    <option value="">{t("billing.chooseCustomer")}</option>
                                    {customers.map((c) => (
                                        <option key={c._id} value={c._id}>
                                            {c.name} ({c.phone})
                                            {c.totalOutstanding > 0 ? ` — Due ₹${c.totalOutstanding}` : ""}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="purchase-form-group">
                                <div className="purchase-product-label-row">
                                    <label>{t("communications.templateType")}</label>
                                    <button
                                        type="button"
                                        className="table-pill-btn primary"
                                        onClick={() => applyTemplate(formData.type)}
                                    >
                                        {t("communications.useTemplate")}
                                    </button>
                                </div>
                                <select
                                    value={formData.type}
                                    onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                                >
                                    <option value="UDHAAR_REMINDER">Udhaar Reminder</option>
                                    <option value="PAYMENT_REMINDER">Payment Confirmation</option>
                                    <option value="GENERAL">General Update</option>
                                </select>
                            </div>

                            <div className="purchase-form-group">
                                <label>Title *</label>
                                <input
                                    type="text"
                                    value={formData.title}
                                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                                    maxLength={150}
                                    required
                                />
                            </div>

                            <div className="purchase-form-group">
                                <label>Message *</label>
                                <textarea
                                    rows="5"
                                    value={formData.message}
                                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                                    maxLength={1000}
                                    required
                                />
                            </div>

                            <div className="comm-btn-stack">
                                <button type="submit" className="purchase-submit-button" disabled={sending}>
                                    <Bell size={16} /> {t("communications.sendInApp")}
                                </button>
                                <button
                                    type="button"
                                    className="secondary-action whatsapp-btn"
                                    onClick={handleSendWhatsApp}
                                    disabled={sending}
                                >
                                    <MessageCircle size={16} /> {t("communications.openWhatsapp")}
                                </button>
                                <button
                                    type="button"
                                    className="secondary-action"
                                    onClick={handleSendSms}
                                    disabled={sending}
                                >
                                    <Send size={16} /> {t("communications.sendSmsBtn")}
                                </button>
                            </div>
                        </form>
                    </div>

                    <div className="purchase-history-card">
                        <div className="purchase-card-header">
                            <h3>{t("communications.sentList")} ({notifications.length})</h3>
                        </div>
                        {notifications.length === 0 ? (
                            <div className="purchase-empty"><p>{t("common.noData")}</p></div>
                        ) : (
                            <div className="notification-list">
                                {notifications.map((item) => (
                                    <div className="notification-card" key={item._id}>
                                        <div className="notification-card-top">
                                            <div>
                                                <strong>{item.title}</strong>
                                                <span className="notification-meta">
                                                    {item.recipient?.name || "Customer"} · {formatDateTime(item.createdAt, lang)}
                                                </span>
                                            </div>
                                            <span className={`product-status ${item.read ? "good" : "low"}`}>
                                                <i></i>{item.read ? "Read" : "Unread"}
                                            </span>
                                        </div>
                                        <p>{item.message}</p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                <div className="products-main-card">
                    <div className="products-table-wrapper">
                        <table className="products-table">
                            <thead>
                                <tr>
                                    <th>{t("common.date")}</th>
                                    <th>{t("customers.customer")}</th>
                                    <th>Channel</th>
                                    <th>Type</th>
                                    <th>Message</th>
                                    <th>{t("common.status")}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {commLogs.length === 0 ? (
                                    <tr><td colSpan={6} style={{ textAlign: "center", padding: 24 }}>{t("common.noData")}</td></tr>
                                ) : (
                                    commLogs.map((log) => (
                                        <tr key={log._id}>
                                            <td>{formatDateTime(log.createdAt, lang)}</td>
                                            <td>
                                                <strong>{log.customer?.name || "-"}</strong>
                                                <div className="tiny-sub">{log.recipientPhone}</div>
                                            </td>
                                            <td><span className="category-badge">{log.channel}</span></td>
                                            <td>{log.messageType}</td>
                                            <td style={{ maxWidth: 320, whiteSpace: "pre-line", fontSize: 12.5 }}>{log.message}</td>
                                            <td>
                                                <span className={`product-status ${log.status === "SENT" || log.status === "SHARED" ? "good" : log.status === "NOT_CONFIGURED" ? "low" : "out"}`}>
                                                    <i></i>{log.status}
                                                </span>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Notifications;

import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import api from "../api/api";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import LanguageSwitcher from "../components/LanguageSwitcher";
import ProfilePanel from "../components/ProfilePanel";
import InvoicePreview from "../components/InvoicePreview";
import { downloadPdfFromElement } from "../utils/invoicePdf";

const CustomerDashboard = () => {
    const navigate = useNavigate();
    const { t, i18n } = useTranslation();
    const lang = i18n.language === "hi" ? "hi" : "en";
    const { user, logout } = useAuth();
    const { theme, toggleTheme } = useTheme();
    const messagesEndRef = useRef(null);
    const invoicePreviewRef = useRef(null);

    const [activeTab, setActiveTab] = useState("purchases");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [sales, setSales] = useState([]);
    const [invoices, setInvoices] = useState([]);
    const [payments, setPayments] = useState([]);
    const [products, setProducts] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [shopSettings, setShopSettings] = useState(null);
    const [selectedInvoice, setSelectedInvoice] = useState(null);

    const [conversation, setConversation] = useState(null);
    const [messages, setMessages] = useState([]);
    const [chatDraft, setChatDraft] = useState("");
    const [chatLoading, setChatLoading] = useState(false);
    const [sendingMessage, setSendingMessage] = useState(false);
    const [chatError, setChatError] = useState("");

    const [productSearch, setProductSearch] = useState("");

    useEffect(() => {
        let active = true;
        Promise.all([
            api.get("/sales/my-sales"),
            api.get("/invoices/my-invoices"),
            api.get("/payments/my-payments"),
            api.get("/products"),
            api.get("/notifications/my-notifications"),
            api.get("/notifications/unread-count"),
            api.get("/settings")
        ])
            .then(([salesRes, invRes, paymentsRes, productsRes, notifRes, unreadRes, setRes]) => {
                if (!active) return;
                setSales(salesRes.data.sales || []);
                setInvoices(invRes.data.invoices || []);
                setPayments(paymentsRes.data.payments || []);
                setProducts(productsRes.data.products || []);
                setNotifications(notifRes.data.notifications || []);
                setUnreadCount(unreadRes.data.unreadCount || 0);
                setShopSettings(setRes.data.settings || null);
            })
            .catch((err) => {
                if (!active) return;
                console.error("Failed to load customer dashboard:", err);
                setError(
                    err.response?.data?.message || t("customerPortal.loadError")
                );
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const loadChat = async () => {
        setChatLoading(true);
        setChatError("");
        try {
            const convRes = await api.get("/chat/my-conversation");
            const conv = convRes.data.conversation;
            setConversation(conv);

            const msgRes = await api.get(`/chat/${conv._id}/messages`);
            setMessages(msgRes.data.messages || []);
            await api.patch(`/chat/${conv._id}/read`);
        } catch (err) {
            console.error("Failed to load chat:", err);
            setChatError(
                err.response?.data?.message || t("customerPortal.chatUnavailable")
            );
        } finally {
            setChatLoading(false);
        }
    };

    const handleOpenChatTab = () => {
        setActiveTab("chat");
        if (!conversation && !chatLoading) {
            loadChat();
        }
    };

    useEffect(() => {
        if (activeTab === "chat") {
            messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }
    }, [messages, activeTab]);

    const totalSpent = useMemo(
        () => sales.reduce((sum, s) => sum + (s.totalAmount || 0), 0),
        [sales]
    );

    const totalPaid = useMemo(
        () => sales.reduce((sum, s) => sum + (s.paidAmount || 0), 0),
        [sales]
    );

    const totalDue = useMemo(
        () => sales.reduce((sum, s) => sum + (s.remainingAmount || 0), 0),
        [sales]
    );

    const filteredProducts = useMemo(() => {
        const query = productSearch.toLowerCase();
        return products.filter(
            (p) =>
                p.name?.toLowerCase().includes(query) ||
                p.category?.toLowerCase().includes(query)
        );
    }, [products, productSearch]);

    const handleMarkRead = async (id) => {
        try {
            await api.patch(`/notifications/${id}/read`);
            setNotifications((prev) =>
                prev.map((n) => (n._id === id ? { ...n, read: true } : n))
            );
            setUnreadCount((count) => Math.max(0, count - 1));
        } catch (err) {
            console.error("Failed to mark notification read:", err);
        }
    };

    const handleSendMessage = async (e) => {
        e.preventDefault();
        if (!chatDraft.trim() || !conversation) return;

        setSendingMessage(true);
        setChatError("");

        try {
            const res = await api.post("/chat/messages", {
                conversationId: conversation._id,
                message: chatDraft.trim()
            });
            setMessages((prev) => [...prev, res.data.data]);
            setChatDraft("");
        } catch (err) {
            console.error("Failed to send message:", err);
            setChatError(
                err.response?.data?.message || t("customerPortal.chatSendFailed")
            );
        } finally {
            setSendingMessage(false);
        }
    };

    const handleLogout = async () => {
        await logout();
        navigate("/login", { replace: true });
    };

    const formatMoney = (amount) =>
        `₹${Number(amount || 0).toLocaleString("en-IN", {
            minimumFractionDigits: Number(amount || 0) % 1 === 0 ? 0 : 2,
            maximumFractionDigits: 2
        })}`;

    const formatDate = (date) =>
        new Date(date).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });

    const formatTime = (date) =>
        new Date(date).toLocaleTimeString(lang === "hi" ? "hi-IN" : "en-IN", {
            hour: "2-digit",
            minute: "2-digit"
        });

    if (loading) {
        return <div className="dashboard-loading">{t("customerPortal.loadingDashboard")}</div>;
    }

    return (
        <div className="customer-portal">
            <header className="topbar">
                <div className="topbar-brand-group">
                    <img
                        src="/mpt-logo.jpeg"
                        alt="MAA PITAMBARA TRADERS"
                        className="topbar-logo-img"
                    />
                    <div>
                        <p className="topbar-welcome">{t("customerPortal.portalLabel")}</p>
                        <h2>{t("common.hello")}, {user?.name}</h2>
                    </div>
                </div>

                <div className="topbar-right">
                    <LanguageSwitcher compact />
                    <button
                        type="button"
                        className="theme-toggle"
                        onClick={toggleTheme}
                        title={t("common.toggleTheme")}
                        aria-label={t("common.toggleTheme")}
                    >
                        {theme === "light" ? "🌙" : "☀️"}
                    </button>

                    <button
                        type="button"
                        className="user-info-btn"
                        onClick={() => setActiveTab("profile")}
                        title={t("customerPortal.myProfile")}
                    >
                        <div className="user-info">
                            <strong>{user?.name}</strong>
                            <span>{user?.phone || user?.email}</span>
                        </div>
                        {user?.profilePhoto ? (
                            <img
                                src={user.profilePhoto}
                                alt={user?.name}
                                className="user-avatar-sm"
                            />
                        ) : (
                            <div className="user-avatar-fallback">
                                {(user?.name || "C").charAt(0).toUpperCase()}
                            </div>
                        )}
                    </button>

                    <button
                        type="button"
                        className="logout-button"
                        onClick={handleLogout}
                    >
                        {t("common.logout")}
                    </button>
                </div>
            </header>

            <main className="customer-content">
                {error && <div className="error-message">{error}</div>}

                <div className="product-summary-grid">
                    <div className="product-summary-card">
                        <div className="summary-icon">🧾</div>
                        <div>
                            <span>{t("customerPortal.totalPurchases")}</span>
                            <strong>{formatMoney(totalSpent)}</strong>
                        </div>
                    </div>

                    <div className="product-summary-card">
                        <div className="summary-icon success">✓</div>
                        <div>
                            <span>{t("customerPortal.totalPaid")}</span>
                            <strong>{formatMoney(totalPaid)}</strong>
                        </div>
                    </div>

                    <div className="product-summary-card">
                        <div className="summary-icon danger">₹</div>
                        <div>
                            <span>{t("customerPortal.pendingUdhaar")}</span>
                            <strong>{formatMoney(totalDue)}</strong>
                        </div>
                    </div>

                    <div className="product-summary-card">
                        <div className="summary-icon warning">🔔</div>
                        <div>
                            <span>{t("customerPortal.unreadAlerts")}</span>
                            <strong>{unreadCount}</strong>
                        </div>
                    </div>
                </div>

                <div className="customer-tabs">
                    <button
                        type="button"
                        className={activeTab === "purchases" ? "active" : ""}
                        onClick={() => setActiveTab("purchases")}
                    >
                        {t("customerPortal.myPurchases")} ({sales.length})
                    </button>
                    <button
                        type="button"
                        className={activeTab === "invoices" ? "active" : ""}
                        onClick={() => { setActiveTab("invoices"); setSelectedInvoice(null); }}
                    >
                        {t("customerPortal.myInvoices")} ({invoices.length})
                    </button>
                    <button
                        type="button"
                        className={activeTab === "payments" ? "active" : ""}
                        onClick={() => setActiveTab("payments")}
                    >
                        {t("customerPortal.payments")} ({payments.length})
                    </button>
                    <button
                        type="button"
                        className={activeTab === "catalog" ? "active" : ""}
                        onClick={() => setActiveTab("catalog")}
                    >
                        {t("customerPortal.shopItems")} ({products.length})
                    </button>
                    <button
                        type="button"
                        className={activeTab === "notifications" ? "active" : ""}
                        onClick={() => setActiveTab("notifications")}
                    >
                        {t("customerPortal.alerts")}
                        {unreadCount > 0 && (
                            <span className="chat-unread-badge">
                                {unreadCount}
                            </span>
                        )}
                    </button>
                    <button
                        type="button"
                        className={activeTab === "chat" ? "active" : ""}
                        onClick={handleOpenChatTab}
                    >
                        {t("customerPortal.chat")}
                    </button>
                    <button
                        type="button"
                        className={activeTab === "profile" ? "active" : ""}
                        onClick={() => setActiveTab("profile")}
                    >
                        {t("customerPortal.myProfile")}
                    </button>
                </div>

                {activeTab === "purchases" && (
                    <div className="products-main-card">
                        <div className="products-toolbar">
                            <div>
                                <h3>{t("customerPortal.purchaseHistory")}</h3>
                                <p>{t("customerPortal.purchaseHistorySub")}</p>
                            </div>
                        </div>

                        {sales.length === 0 ? (
                            <div className="products-empty">
                                <div>🛒</div>
                                <h3>{t("customerPortal.noPurchasesTitle")}</h3>
                                <p>{t("customerPortal.noPurchasesSub")}</p>
                            </div>
                        ) : (
                            <div className="products-table-wrapper">
                                <table className="products-table">
                                    <thead>
                                        <tr>
                                            <th>{t("customerPortal.colProduct")}</th>
                                            <th>{t("customerPortal.colQty")}</th>
                                            <th>{t("customerPortal.colTotal")}</th>
                                            <th>{t("customerPortal.colPaid")}</th>
                                            <th>{t("customerPortal.colDue")}</th>
                                            <th>{t("customerPortal.colStatus")}</th>
                                            <th>{t("customerPortal.colDate")}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {sales.map((sale) => (
                                            <tr key={sale._id}>
                                                <td>
                                                    <strong>
                                                        {sale.product?.name ||
                                                            sale.description ||
                                                            t("customerPortal.productFallback")}
                                                    </strong>
                                                </td>
                                                <td>
                                                    {sale.displayQuantity && sale.displayUnit
                                                        ? `${sale.displayQuantity} ${t(`units.${sale.displayUnit}`, sale.displayUnit)}`
                                                        : `${sale.quantity} ${t(`units.${sale.product?.unit}`, sale.product?.unit || "")}`}
                                                </td>
                                                <td>
                                                    <strong>
                                                        {formatMoney(sale.totalAmount)}
                                                    </strong>
                                                </td>
                                                <td>{formatMoney(sale.paidAmount)}</td>
                                                <td>
                                                    <span
                                                        className={
                                                            sale.remainingAmount > 0
                                                                ? "payment-pending"
                                                                : ""
                                                        }
                                                    >
                                                        {formatMoney(sale.remainingAmount)}
                                                    </span>
                                                </td>
                                                <td>
                                                    <span
                                                        className={`product-status ${
                                                            sale.paymentStatus === "PAID"
                                                                ? "good"
                                                                : sale.paymentStatus === "PARTIAL"
                                                                  ? "low"
                                                                  : "out"
                                                        }`}
                                                    >
                                                        <i></i>
                                                        {t(`paymentStatus.${sale.paymentStatus}`, sale.paymentStatus)}
                                                    </span>
                                                </td>
                                                <td>{formatDate(sale.createdAt)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}

                {activeTab === "invoices" && (
                    <div className="products-main-card">
                        {selectedInvoice ? (
                            <>
                                <div className="products-toolbar no-print">
                                    <h3>{selectedInvoice.invoiceNumber}</h3>
                                    <div className="header-btn-group">
                                        <button
                                            type="button"
                                            className="primary-action"
                                            onClick={() =>
                                                downloadPdfFromElement(
                                                    invoicePreviewRef.current,
                                                    `${selectedInvoice.invoiceNumber}.pdf`
                                                )
                                            }
                                        >
                                            <Download size={15} /> {t("customerPortal.downloadBill")}
                                        </button>
                                        <button
                                            type="button"
                                            className="secondary-action"
                                            onClick={() => setSelectedInvoice(null)}
                                        >
                                            {t("common.back")}
                                        </button>
                                    </div>
                                </div>
                                <div className="invoice-preview-wrap">
                                    <InvoicePreview
                                        ref={invoicePreviewRef}
                                        invoice={selectedInvoice}
                                        shopSettings={shopSettings}
                                    />
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="products-toolbar">
                                    <div>
                                        <h3>{t("customerPortal.invoiceHistory")}</h3>
                                        <p>{t("customerPortal.billingInfo")}</p>
                                    </div>
                                </div>
                                {invoices.length === 0 ? (
                                    <div className="products-empty">
                                        <div>🧾</div>
                                        <h3>{t("customerPortal.noInvoices")}</h3>
                                    </div>
                                ) : (
                                    <div className="products-table-wrapper">
                                        <table className="products-table">
                                            <thead>
                                                <tr>
                                                    <th>{t("customerPortal.invoiceNumber")}</th>
                                                    <th>{t("customerPortal.colDate")}</th>
                                                    <th>{t("customerPortal.colTotal")}</th>
                                                    <th>{t("customerPortal.colPaid")}</th>
                                                    <th>{t("customerPortal.colDue")}</th>
                                                    <th>{t("customerPortal.colStatus")}</th>
                                                    <th>{t("common.actions")}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {invoices.map((inv) => (
                                                    <tr key={inv._id}>
                                                        <td><strong>{inv.invoiceNumber}</strong></td>
                                                        <td>{formatDate(inv.invoiceDate || inv.createdAt)}</td>
                                                        <td><strong>{formatMoney(inv.finalAmount)}</strong></td>
                                                        <td>{formatMoney(inv.paidAmount)}</td>
                                                        <td className={inv.remainingAmount > 0 ? "payment-pending" : ""}>
                                                            {formatMoney(inv.remainingAmount)}
                                                        </td>
                                                        <td>
                                                            <span
                                                                className={`product-status ${
                                                                    inv.paymentStatus === "PAID"
                                                                        ? "good"
                                                                        : inv.paymentStatus === "PARTIAL"
                                                                          ? "low"
                                                                          : "out"
                                                                }`}
                                                            >
                                                                <i></i>
                                                                {t(`paymentStatus.${inv.paymentStatus}`, inv.paymentStatus)}
                                                            </span>
                                                        </td>
                                                        <td>
                                                            <button
                                                                type="button"
                                                                className="table-pill-btn primary"
                                                                onClick={() => setSelectedInvoice(inv)}
                                                            >
                                                                {t("customerPortal.viewBill")}
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                )}

                {activeTab === "payments" && (
                    <div className="products-main-card">
                        <div className="products-toolbar">
                            <div>
                                <h3>{t("customerPortal.paymentHistory")}</h3>
                                <p>{t("customerPortal.paymentHistorySub")}</p>
                            </div>
                        </div>

                        {payments.length === 0 ? (
                            <div className="products-empty">
                                <div>💳</div>
                                <h3>{t("customerPortal.noPaymentsTitle")}</h3>
                                <p>{t("customerPortal.noPaymentsSub")}</p>
                            </div>
                        ) : (
                            <div className="products-table-wrapper">
                                <table className="products-table">
                                    <thead>
                                        <tr>
                                            <th>{t("customerPortal.colAmount")}</th>
                                            <th>{t("customerPortal.colMethod")}</th>
                                            <th>{t("customerPortal.colBillTotal")}</th>
                                            <th>{t("customerPortal.colRemaining")}</th>
                                            <th>{t("customerPortal.colNotes")}</th>
                                            <th>{t("customerPortal.colDate")}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {payments.map((payment) => (
                                            <tr key={payment._id}>
                                                <td className="payment-paid">
                                                    <strong>
                                                        {formatMoney(payment.amount)}
                                                    </strong>
                                                </td>
                                                <td>
                                                    <span className="category-badge">
                                                        {t(`paymentMethods.${payment.paymentMethod}`, payment.paymentMethod)}
                                                    </span>
                                                </td>
                                                <td>
                                                    {formatMoney(
                                                        payment.invoice?.finalAmount ?? payment.sale?.totalAmount
                                                    )}
                                                </td>
                                                <td>
                                                    {formatMoney(
                                                        payment.invoice?.remainingAmount ?? payment.sale?.remainingAmount
                                                    )}
                                                </td>
                                                <td>{payment.notes || "-"}</td>
                                                <td>{formatDate(payment.receivedAt || payment.createdAt)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}

                {activeTab === "catalog" && (
                    <div className="products-main-card">
                        <div className="products-toolbar">
                            <div>
                                <h3>{t("customerPortal.availableItems")}</h3>
                                <p>{t("customerPortal.availableItemsSub")}</p>
                            </div>
                            <div className="product-filters">
                                <div className="product-search">
                                    <span>⌕</span>
                                    <input
                                        type="text"
                                        placeholder={t("customerPortal.searchItems")}
                                        value={productSearch}
                                        onChange={(e) => setProductSearch(e.target.value)}
                                    />
                                </div>
                            </div>
                        </div>

                        {filteredProducts.length === 0 ? (
                            <div className="products-empty">
                                <div>📦</div>
                                <h3>{t("customerPortal.noItemsTitle")}</h3>
                                <p>{t("customerPortal.noItemsSub")}</p>
                            </div>
                        ) : (
                            <div className="catalog-grid">
                                {filteredProducts.map((product) => (
                                    <div className="catalog-card" key={product._id}>
                                        <div className="catalog-card-top">
                                            <span className="category-badge">
                                                {product.category}
                                            </span>
                                            <span
                                                className={`product-status ${
                                                    product.stockQuantity > 0
                                                        ? "good"
                                                        : "out"
                                                }`}
                                            >
                                                <i></i>
                                                {product.stockQuantity > 0
                                                    ? t("customerPortal.itemAvailable")
                                                    : t("customerPortal.itemOutOfStock")}
                                            </span>
                                        </div>
                                        <h4>{product.name}</h4>
                                        <p>
                                            {product.description ||
                                                t("customerPortal.defaultItemDesc")}
                                        </p>
                                        <div className="catalog-price">
                                            <strong>
                                                {formatMoney(product.sellingPrice)}
                                            </strong>
                                            <span>/ {t(`units.${product.unit}`, product.unit)}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {activeTab === "notifications" && (
                    <div className="products-main-card">
                        <div className="products-toolbar">
                            <div>
                                <h3>{t("customerPortal.notificationsTitle")}</h3>
                                <p>{t("customerPortal.notificationsSub")}</p>
                            </div>
                        </div>

                        {notifications.length === 0 ? (
                            <div className="products-empty">
                                <div>🔔</div>
                                <h3>{t("customerPortal.noNotificationsTitle")}</h3>
                                <p>{t("customerPortal.noNotificationsSub")}</p>
                            </div>
                        ) : (
                            <div className="notification-list">
                                {notifications.map((item) => (
                                    <div
                                        key={item._id}
                                        className={`notification-card ${
                                            item.read ? "" : "unread"
                                        }`}
                                    >
                                        <div className="notification-card-top">
                                            <div>
                                                <strong>{item.title}</strong>
                                                <span className="notification-meta">
                                                    {formatDate(item.createdAt)} ·{" "}
                                                    {formatTime(item.createdAt)}
                                                </span>
                                            </div>
                                            {!item.read ? (
                                                <button
                                                    type="button"
                                                    className="table-pill-btn"
                                                    onClick={() => handleMarkRead(item._id)}
                                                >
                                                    {t("customerPortal.markRead")}
                                                </button>
                                            ) : (
                                                <span className="product-status good">
                                                    <i></i>
                                                    {t("customerPortal.read")}
                                                </span>
                                            )}
                                        </div>
                                        <p>{item.message}</p>
                                        <span className="category-badge">
                                            {t(
                                                `customerPortal.notificationTypes.${item.type}`,
                                                String(item.type || "").replace("_", " ")
                                            )}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {activeTab === "chat" && (
                    <section className="chat-panel customer-chat-panel">
                        <div className="chat-panel-header">
                            <div>
                                <h3>{t("customerPortal.chatTitle")}</h3>
                                <p>{t("customerPortal.chatSub")}</p>
                            </div>
                            <button
                                type="button"
                                className="table-pill-btn"
                                onClick={loadChat}
                            >
                                {t("common.refresh")}
                            </button>
                        </div>

                        {chatError && (
                            <div className="error-message" style={{ margin: 16 }}>
                                {chatError}
                            </div>
                        )}

                        <div className="chat-messages">
                            {chatLoading ? (
                                <div className="chat-empty-small">
                                    {t("customerPortal.chatLoading")}
                                </div>
                            ) : messages.length === 0 ? (
                                <div className="chat-empty-small">
                                    {t("customerPortal.chatEmpty")}
                                </div>
                            ) : (
                                messages.map((msg) => {
                                    const isMine =
                                        msg.sender?._id === user?.id ||
                                        msg.sender === user?.id;
                                    return (
                                        <div
                                            key={msg._id}
                                            className={`chat-bubble-row ${
                                                isMine ? "mine" : "theirs"
                                            }`}
                                        >
                                            <div className="chat-bubble">
                                                <p>{msg.message}</p>
                                                <span>{formatTime(msg.createdAt)}</span>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                            <div ref={messagesEndRef} />
                        </div>

                        <form
                            className="chat-input-bar"
                            onSubmit={handleSendMessage}
                        >
                            <input
                                type="text"
                                value={chatDraft}
                                onChange={(e) => setChatDraft(e.target.value)}
                                placeholder={t("chat.typePlaceholder")}
                                disabled={!conversation}
                                maxLength={2000}
                            />
                            <button
                                type="submit"
                                disabled={
                                    sendingMessage ||
                                    !conversation ||
                                    !chatDraft.trim()
                                }
                            >
                                {sendingMessage ? t("chat.sending") : t("chat.send")}
                            </button>
                        </form>
                    </section>
                )}

                {activeTab === "profile" && <ProfilePanel />}
            </main>
        </div>
    );
};

export default CustomerDashboard;

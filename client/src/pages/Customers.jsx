import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { Users, AlertTriangle, IndianRupee, CheckCircle2, Plus, Search, MessageCircle, Edit2, Eye, Bell } from "lucide-react";
import api from "../api/api";
import { formatDate, formatMoney, isValidIndianPhone, normalizePhone } from "../utils/format";
import { openWhatsAppChat } from "../utils/invoicePdf";

const EMPTY_FORM = {
    name: "",
    phone: "",
    address: "",
    landmark: "",
    email: "",
    password: ""
};

const Customers = () => {
    const navigate = useNavigate();
    const { t, i18n } = useTranslation();
    const lang = i18n.language === "hi" ? "hi" : "en";

    const [customers, setCustomers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [filterDue, setFilterDue] = useState("ALL");

    const [showModal, setShowModal] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState("");

    const fetchCustomers = async () => {
        try {
            const response = await api.get("/customers");
            setCustomers(response.data.customers || []);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to load customers");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCustomers();
    }, []);

    const filteredCustomers = useMemo(() => {
        const query = search.trim().toLowerCase();
        return customers.filter((c) => {
            const matchesSearch =
                !query ||
                c.name?.toLowerCase().includes(query) ||
                c.email?.toLowerCase().includes(query) ||
                c.phone?.includes(query) ||
                c.landmark?.toLowerCase().includes(query) ||
                c.address?.toLowerCase().includes(query);

            const due = c.totalOutstanding || 0;
            const matchesDue =
                filterDue === "ALL" ||
                (filterDue === "DUE" && due > 0) ||
                (filterDue === "CLEAR" && due === 0);

            return matchesSearch && matchesDue;
        });
    }, [customers, search, filterDue]);

    const totalOutstanding = useMemo(
        () => customers.reduce((sum, c) => sum + (c.totalOutstanding || 0), 0),
        [customers]
    );
    const customersWithDue = useMemo(
        () => customers.filter((c) => (c.totalOutstanding || 0) > 0).length,
        [customers]
    );

    const openAdd = () => {
        setEditingId(null);
        setForm(EMPTY_FORM);
        setFormError("");
        setShowModal(true);
    };

    const openEdit = (c) => {
        setEditingId(c._id);
        setForm({
            name: c.name || "",
            phone: c.phone || "",
            address: c.address || "",
            landmark: c.landmark || "",
            email: c.email || "",
            password: ""
        });
        setFormError("");
        setShowModal(true);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setFormError("");

        const cleanPhone = normalizePhone(form.phone);
        if (!form.name.trim() || !cleanPhone || !form.address.trim() || !form.landmark.trim()) {
            setFormError(t("validation.requiredField"));
            return;
        }
        if (!isValidIndianPhone(cleanPhone)) {
            setFormError(t("validation.invalidPhone"));
            return;
        }
        if (form.password && form.password.length < 6) {
            setFormError(t("validation.passwordMin"));
            return;
        }

        setSaving(true);
        try {
            const payload = {
                name: form.name.trim(),
                phone: cleanPhone,
                address: form.address.trim(),
                landmark: form.landmark.trim(),
                email: form.email.trim(),
                password: form.password || undefined
            };
            if (editingId) {
                await api.put(`/customers/${editingId}`, payload);
                toast.success("Customer updated successfully");
            } else {
                await api.post("/customers", payload);
                toast.success("Customer registered successfully");
            }
            setShowModal(false);
            await fetchCustomers();
        } catch (err) {
            setFormError(err.response?.data?.message || "Failed to save customer");
        } finally {
            setSaving(false);
        }
    };

    const handleWhatsAppRemind = async (c) => {
        const msg = t("communications.templates.udhaarBody", {
            name: c.name,
            amount: Number(c.totalOutstanding || 0).toLocaleString("en-IN")
        });
        openWhatsAppChat(c.phone, msg);
        try {
            await api.post("/communications/whatsapp", {
                customerId: c._id,
                phone: c.phone,
                messageType: "PAYMENT_REMINDER",
                language: lang,
                message: msg
            });
        } catch {
            // silent log failure
        }
    };

    if (loading) {
        return <div className="dashboard-loading">{t("common.loading")}</div>;
    }

    return (
        <div className="products-page">
            <div className="products-page-header">
                <div>
                    <p className="page-eyebrow">{t("customers.eyebrow")}</p>
                    <h1>{t("customers.title")}</h1>
                    <span>{t("customers.subtitle")}</span>
                </div>
                <button className="primary-action" onClick={openAdd}>
                    <Plus size={18} />
                    {t("customers.addCustomer").replace("+ ", "")}
                </button>
            </div>

            <div className="product-summary-grid">
                <div className="product-summary-card">
                    <div className="summary-icon"><Users size={20} /></div>
                    <div>
                        <span>{t("customers.totalCustomers")}</span>
                        <strong>{customers.length}</strong>
                    </div>
                </div>
                <div className="product-summary-card">
                    <div className="summary-icon warning"><AlertTriangle size={20} /></div>
                    <div>
                        <span>{t("customers.withDue")}</span>
                        <strong>{customersWithDue}</strong>
                    </div>
                </div>
                <div className="product-summary-card">
                    <div className="summary-icon danger"><IndianRupee size={20} /></div>
                    <div>
                        <span>{t("customers.totalOutstanding")}</span>
                        <strong>{formatMoney(totalOutstanding)}</strong>
                    </div>
                </div>
                <div className="product-summary-card">
                    <div className="summary-icon success"><CheckCircle2 size={20} /></div>
                    <div>
                        <span>{t("customers.clearedAccounts")}</span>
                        <strong>{customers.length - customersWithDue}</strong>
                    </div>
                </div>
            </div>

            <div className="products-main-card">
                <div className="products-toolbar">
                    <div>
                        <h3>{t("customers.title")}</h3>
                        <p>{filteredCustomers.length} {t("customers.customer").toLowerCase()}</p>
                    </div>
                    <div className="product-filters">
                        <div className="product-search">
                            <Search size={16} />
                            <input
                                type="text"
                                placeholder={t("customers.searchPlaceholder")}
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <select value={filterDue} onChange={(e) => setFilterDue(e.target.value)}>
                            <option value="ALL">{t("customers.allCustomers")}</option>
                            <option value="DUE">{t("customers.hasUdhaar")}</option>
                            <option value="CLEAR">{t("customers.noDue")}</option>
                        </select>
                    </div>
                </div>

                {filteredCustomers.length === 0 ? (
                    <div className="products-empty">
                        <Users size={36} />
                        <h3>{t("common.noData")}</h3>
                        <p>{t("customers.subtitle")}</p>
                    </div>
                ) : (
                    <div className="products-table-wrapper">
                        <table className="products-table">
                            <thead>
                                <tr>
                                    <th>{t("customers.customer")}</th>
                                    <th>{t("customers.phone")}</th>
                                    <th>{t("customers.orders")}</th>
                                    <th>{t("customers.totalSpent")}</th>
                                    <th>{t("customers.outstanding")}</th>
                                    <th>{t("customers.joined")}</th>
                                    <th>{t("common.actions")}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredCustomers.map((c) => (
                                    <tr key={c._id}>
                                        <td>
                                            <div className="product-name-cell">
                                                <div className="product-avatar">
                                                    {c.name?.charAt(0).toUpperCase()}
                                                </div>
                                                <div>
                                                    <strong>{c.name}</strong>
                                                    <span>
                                                        {[c.landmark, c.address].filter(Boolean).join(" · ") || c.email || "-"}
                                                    </span>
                                                </div>
                                            </div>
                                        </td>
                                        <td>+91 {c.phone}</td>
                                        <td>{c.salesCount || 0}</td>
                                        <td><strong>{formatMoney(c.totalSpent)}</strong></td>
                                        <td>
                                            {c.totalOutstanding > 0 ? (
                                                <span className="product-status out">
                                                    <i></i>
                                                    {formatMoney(c.totalOutstanding)}
                                                </span>
                                            ) : (
                                                <span className="product-status good">
                                                    <i></i>
                                                    {t("customers.cleared")}
                                                </span>
                                            )}
                                        </td>
                                        <td>{formatDate(c.createdAt, lang)}</td>
                                        <td>
                                            <div className="product-actions">
                                                <button
                                                    type="button"
                                                    className="table-pill-btn primary"
                                                    onClick={() => navigate(`/admin/customers/${c._id}`)}
                                                    title={t("customers.viewProfile")}
                                                >
                                                    <Eye size={14} /> {t("customers.viewProfile")}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="icon-action"
                                                    onClick={() => openEdit(c)}
                                                    title={t("common.edit")}
                                                >
                                                    <Edit2 size={15} />
                                                </button>
                                                <button
                                                    type="button"
                                                    className="icon-action whatsapp"
                                                    onClick={() => handleWhatsAppRemind(c)}
                                                    title={t("common.shareWhatsapp")}
                                                >
                                                    <MessageCircle size={15} />
                                                </button>
                                                <button
                                                    type="button"
                                                    className="icon-action"
                                                    onClick={() =>
                                                        navigate("/admin/notifications", {
                                                            state: { customerId: c._id }
                                                        })
                                                    }
                                                    title={t("customers.remind")}
                                                >
                                                    <Bell size={15} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {showModal && (
                <div className="product-modal-overlay" onMouseDown={() => !saving && setShowModal(false)}>
                    <div className="product-modal" onMouseDown={(e) => e.stopPropagation()}>
                        <div className="product-modal-header">
                            <div>
                                <h3>
                                    {editingId
                                        ? t("customers.editCustomer")
                                        : t("customers.addCustomer").replace("+ ", "")}
                                </h3>
                                <p>{t("customers.portalHint")}</p>
                            </div>
                            <button
                                type="button"
                                className="modal-close-button"
                                onClick={() => !saving && setShowModal(false)}
                            >
                                ×
                            </button>
                        </div>

                        <form onSubmit={handleSave}>
                            <div className="purchase-form-row">
                                <div className="purchase-form-group">
                                    <label>{t("auth.name")} *</label>
                                    <input
                                        type="text"
                                        value={form.name}
                                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                                        placeholder={t("auth.namePlaceholder")}
                                        required
                                    />
                                </div>
                                <div className="purchase-form-group">
                                    <label>{t("auth.phone")} *</label>
                                    <input
                                        type="tel"
                                        value={form.phone}
                                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                                        placeholder={t("auth.phonePlaceholder")}
                                        maxLength={14}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="purchase-form-group">
                                <label>{t("auth.address")} *</label>
                                <input
                                    type="text"
                                    value={form.address}
                                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                                    placeholder={t("auth.addressPlaceholder")}
                                    required
                                />
                            </div>

                            <div className="purchase-form-group">
                                <label>{t("auth.landmark")} *</label>
                                <input
                                    type="text"
                                    value={form.landmark}
                                    onChange={(e) => setForm({ ...form, landmark: e.target.value })}
                                    placeholder={t("auth.landmarkPlaceholder")}
                                    required
                                />
                            </div>

                            <div className="purchase-form-row">
                                <div className="purchase-form-group">
                                    <label>{t("auth.email")} ({t("common.optional")})</label>
                                    <input
                                        type="email"
                                        value={form.email}
                                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                                        placeholder={t("auth.emailPlaceholder")}
                                    />
                                </div>
                                {!editingId && (
                                    <div className="purchase-form-group">
                                        <label>{t("auth.password")} ({t("common.optional")})</label>
                                        <input
                                            type="password"
                                            value={form.password}
                                            onChange={(e) => setForm({ ...form, password: e.target.value })}
                                            placeholder={t("auth.passwordPlaceholder")}
                                            minLength={6}
                                        />
                                    </div>
                                )}
                            </div>

                            {formError && <div className="error-message">{formError}</div>}

                            <div className="product-modal-actions">
                                <button
                                    type="button"
                                    className="modal-cancel-button"
                                    onClick={() => setShowModal(false)}
                                    disabled={saving}
                                >
                                    {t("common.cancel")}
                                </button>
                                <button type="submit" className="purchase-submit-button" disabled={saving}>
                                    {saving ? t("common.saving") : t("common.save")}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Customers;

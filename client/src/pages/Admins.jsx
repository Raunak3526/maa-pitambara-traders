import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { ShieldCheck, UserPlus, Edit2, Power } from "lucide-react";
import api from "../api/api";
import { useAuth } from "../context/AuthContext";
import { formatDate, isValidIndianPhone, normalizePhone } from "../utils/format";

const EMPTY_ADMIN = {
    name: "",
    phone: "",
    email: "",
    password: "",
    adminRole: "ADMIN"
};

const Admins = () => {
    const { t, i18n } = useTranslation();
    const { user } = useAuth();
    const lang = i18n.language === "hi" ? "hi" : "en";
    const isSuperAdmin = (user?.adminRole || "SUPER_ADMIN") === "SUPER_ADMIN";

    const [admins, setAdmins] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(EMPTY_ADMIN);
    const [saving, setSaving] = useState(false);

    const loadAdmins = async () => {
        try {
            const res = await api.get("/admins");
            setAdmins(res.data.admins || []);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to load admin accounts");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        let active = true;
        api.get("/admins")
            .then((res) => {
                if (active) setAdmins(res.data.admins || []);
            })
            .catch((err) => {
                if (active) {
                    toast.error(err.response?.data?.message || "Failed to load admin accounts");
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const openAdd = () => {
        setEditingId(null);
        setForm(EMPTY_ADMIN);
        setShowModal(true);
    };

    const openEdit = (adm) => {
        setEditingId(adm._id || adm.id);
        setForm({
            name: adm.name || "",
            phone: adm.phone || "",
            email: adm.email || "",
            password: "",
            adminRole: adm.adminRole || "ADMIN"
        });
        setShowModal(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const cleanPhone = normalizePhone(form.phone);
        if (!form.name.trim() || !isValidIndianPhone(cleanPhone)) {
            toast.error(t("validation.invalidPhone"));
            return;
        }
        if (!editingId && form.password.length < 6) {
            toast.error(t("validation.passwordMin"));
            return;
        }
        if (editingId && form.password && form.password.length < 6) {
            toast.error(t("validation.passwordMin"));
            return;
        }

        setSaving(true);
        try {
            if (editingId) {
                await api.put(`/admins/${editingId}`, {
                    name: form.name.trim(),
                    phone: cleanPhone,
                    email: form.email.trim(),
                    adminRole: form.adminRole,
                    password: form.password || undefined
                });
                toast.success(t("admins.updatedSuccess"));
            } else {
                await api.post("/admins", {
                    name: form.name.trim(),
                    phone: cleanPhone,
                    email: form.email.trim(),
                    adminRole: form.adminRole,
                    password: form.password
                });
                toast.success(t("admins.createdSuccess"));
            }
            setShowModal(false);
            await loadAdmins();
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to save admin");
        } finally {
            setSaving(false);
        }
    };

    const handleToggleStatus = async (adm) => {
        try {
            await api.patch(`/admins/${adm._id || adm.id}/status`, {
                isActive: !adm.isActive
            });
            toast.success(t("admins.statusUpdated"));
            await loadAdmins();
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to update status");
        }
    };

    if (loading) return <div className="dashboard-loading">{t("common.loading")}</div>;

    return (
        <div className="products-page">
            <div className="products-page-header">
                <div>
                    <p className="page-eyebrow">{t("admins.eyebrow")}</p>
                    <h1>
                        <ShieldCheck size={24} style={{ verticalAlign: "middle", marginRight: 6, color: "#2563eb" }} />
                        {t("admins.title")}
                    </h1>
                    <span>{t("admins.subtitle")}</span>
                </div>
                {isSuperAdmin && (
                    <button className="primary-action" onClick={openAdd}>
                        <UserPlus size={16} /> {t("admins.addAdmin")}
                    </button>
                )}
            </div>

            {!isSuperAdmin && (
                <div className="products-main-card" style={{ marginBottom: 16, padding: "12px 16px", background: "#eff6ff", borderColor: "#bfdbfe", color: "#1e40af" }}>
                    {t("admins.superAdminOnly")}
                </div>
            )}

            <div className="products-main-card">
                <div className="products-table-wrapper">
                    <table className="products-table">
                        <thead>
                            <tr>
                                <th>{t("admins.adminId")}</th>
                                <th>{t("admins.fullName")}</th>
                                <th>{t("admins.phone")}</th>
                                <th>{t("admins.email")}</th>
                                <th>{t("admins.role")}</th>
                                <th>{t("admins.status")}</th>
                                <th>{t("admins.createdDate")}</th>
                                {isSuperAdmin && <th>{t("common.actions")}</th>}
                            </tr>
                        </thead>
                        <tbody>
                            {admins.map((adm) => {
                                const isSelf = String(adm._id || adm.id) === String(user?.id || user?._id);
                                const rClass =
                                    adm.adminRole === "SUPER_ADMIN"
                                        ? "category-badge badge-role-super"
                                        : adm.adminRole === "STAFF"
                                          ? "category-badge badge-role-staff"
                                          : "category-badge badge-role-admin";
                                return (
                                    <tr key={adm._id || adm.id}>
                                        <td><strong>{adm.adminId || "ADM-001"}</strong></td>
                                        <td>
                                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                                {adm.profilePhoto ? (
                                                    <img src={adm.profilePhoto} alt={adm.name} className="user-avatar-sm" />
                                                ) : (
                                                    <div className="user-avatar-fallback">{(adm.name || "A").charAt(0).toUpperCase()}</div>
                                                )}
                                                <strong>{adm.name}</strong>
                                            </div>
                                        </td>
                                        <td>{adm.phone}</td>
                                        <td>{adm.email || "-"}</td>
                                        <td><span className={rClass}>{t(`admins.roles.${adm.adminRole || "SUPER_ADMIN"}`, adm.adminRole)}</span></td>
                                        <td>
                                            <span className={`product-status ${adm.isActive ? "good" : "out"}`}>
                                                <i></i>
                                                {adm.isActive ? t("admins.active") : t("admins.inactive")}
                                            </span>
                                        </td>
                                        <td>{formatDate(adm.createdAt, lang)}</td>
                                        {isSuperAdmin && (
                                            <td>
                                                <div className="product-actions">
                                                    <button className="icon-action" title={t("common.edit")} onClick={() => openEdit(adm)}>
                                                        <Edit2 size={14} />
                                                    </button>
                                                    {!isSelf && (
                                                        <button
                                                            className={`icon-action ${adm.isActive ? "delete" : ""}`}
                                                            title={adm.isActive ? t("admins.deactivate") : t("admins.activate")}
                                                            onClick={() => handleToggleStatus(adm)}
                                                        >
                                                            <Power size={14} />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            {showModal && (
                <div className="product-modal-overlay" onMouseDown={() => !saving && setShowModal(false)}>
                    <div className="product-modal" onMouseDown={(e) => e.stopPropagation()}>
                        <div className="product-modal-header">
                            <div>
                                <h3>{editingId ? t("admins.editAdmin") : t("admins.addAdmin")}</h3>
                                <p>{t("admins.subtitle")}</p>
                            </div>
                            <button className="modal-close-button" onClick={() => !saving && setShowModal(false)}>×</button>
                        </div>

                        <form onSubmit={handleSubmit}>
                            <div className="purchase-form-row">
                                <div className="purchase-form-group">
                                    <label>{t("admins.fullName")} *</label>
                                    <input
                                        type="text"
                                        value={form.name}
                                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                                        required
                                    />
                                </div>
                                <div className="purchase-form-group">
                                    <label>{t("admins.phone")} *</label>
                                    <input
                                        type="tel"
                                        maxLength={14}
                                        value={form.phone}
                                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="purchase-form-row">
                                <div className="purchase-form-group">
                                    <label>{t("admins.email")}</label>
                                    <input
                                        type="email"
                                        value={form.email}
                                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                                    />
                                </div>
                                <div className="purchase-form-group">
                                    <label>{t("admins.role")} *</label>
                                    <select
                                        value={form.adminRole}
                                        onChange={(e) => setForm({ ...form, adminRole: e.target.value })}
                                    >
                                        <option value="ADMIN">{t("admins.roles.ADMIN")}</option>
                                        <option value="SUPER_ADMIN">{t("admins.roles.SUPER_ADMIN")}</option>
                                        <option value="STAFF">{t("admins.roles.STAFF")}</option>
                                    </select>
                                </div>
                            </div>

                            <div className="purchase-form-group">
                                <label>{editingId ? t("admins.newPasswordOptional") : `${t("admins.password")} *`}</label>
                                <input
                                    type="password"
                                    minLength={editingId ? 0 : 6}
                                    value={form.password}
                                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                                    required={!editingId}
                                />
                            </div>

                            <div className="product-modal-actions">
                                <button type="button" className="modal-cancel-button" onClick={() => setShowModal(false)} disabled={saving}>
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

export default Admins;

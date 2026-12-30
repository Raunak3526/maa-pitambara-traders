import { useState } from "react";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { Camera, Edit3, Lock, Save, Trash2, X } from "lucide-react";
import api from "../api/api";
import { useAuth } from "../context/AuthContext";
import { formatDate, isValidIndianPhone, normalizePhone } from "../utils/format";

const ProfilePanel = () => {
    const { t, i18n } = useTranslation();
    const { user, setUser } = useAuth();
    const lang = i18n.language === "hi" ? "hi" : "en";
    const isAdmin = user?.role === "ADMIN";

    const [editing, setEditing] = useState(false);
    const [savingProfile, setSavingProfile] = useState(false);
    const [profileForm, setProfileForm] = useState({
        name: user?.name || "",
        phone: user?.phone || "",
        email: user?.email || "",
        address: user?.address || "",
        landmark: user?.landmark || "",
        profilePhoto: user?.profilePhoto || "",
        currentPassword: ""
    });

    const [pwForm, setPwForm] = useState({
        currentPassword: "",
        newPassword: "",
        confirmNewPassword: ""
    });
    const [savingPassword, setSavingPassword] = useState(false);

    const startEdit = () => {
        setProfileForm({
            name: user?.name || "",
            phone: user?.phone || "",
            email: user?.email || "",
            address: user?.address || "",
            landmark: user?.landmark || "",
            profilePhoto: user?.profilePhoto || "",
            currentPassword: ""
        });
        setEditing(true);
    };

    const phoneChanged = normalizePhone(profileForm.phone) !== normalizePhone(user?.phone);

    const handlePhotoUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) {
            toast.error(t("profile.photoTypeError"));
            return;
        }
        if (file.size > 512 * 1024) {
            toast.error(t("profile.photoSizeError"));
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            setProfileForm((prev) => ({ ...prev, profilePhoto: String(reader.result) }));
        };
        reader.readAsDataURL(file);
    };

    const handleSaveProfile = async (e) => {
        e.preventDefault();
        const cleanPhone = normalizePhone(profileForm.phone);
        if (!profileForm.name.trim()) {
            toast.error(t("validation.requiredField"));
            return;
        }
        if (!isValidIndianPhone(cleanPhone)) {
            toast.error(t("validation.invalidPhone"));
            return;
        }
        if (!isAdmin && (!profileForm.address.trim() || !profileForm.landmark.trim())) {
            toast.error(t("validation.requiredField"));
            return;
        }
        if (phoneChanged && !profileForm.currentPassword) {
            toast.error(t("profile.verifyPasswordForPhone"));
            return;
        }

        setSavingProfile(true);
        try {
            const res = await api.put("/auth/profile", {
                name: profileForm.name.trim(),
                phone: cleanPhone,
                email: profileForm.email.trim(),
                address: profileForm.address.trim(),
                landmark: profileForm.landmark.trim(),
                profilePhoto: profileForm.profilePhoto,
                currentPassword: phoneChanged ? profileForm.currentPassword : ""
            });
            setUser(res.data.user);
            setEditing(false);
            toast.success(t("profile.updatedSuccess"));
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to update profile");
        } finally {
            setSavingProfile(false);
        }
    };

    const handleChangePassword = async (e) => {
        e.preventDefault();
        if (!pwForm.currentPassword || !pwForm.newPassword) {
            toast.error(t("validation.requiredField"));
            return;
        }
        if (pwForm.newPassword.length < 6) {
            toast.error(t("validation.passwordMin"));
            return;
        }
        if (pwForm.newPassword !== pwForm.confirmNewPassword) {
            toast.error(t("validation.passwordMismatch"));
            return;
        }

        setSavingPassword(true);
        try {
            await api.put("/auth/change-password", {
                currentPassword: pwForm.currentPassword,
                newPassword: pwForm.newPassword
            });
            setPwForm({
                currentPassword: "",
                newPassword: "",
                confirmNewPassword: ""
            });
            toast.success(t("profile.passwordUpdated"));
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to change password");
        } finally {
            setSavingPassword(false);
        }
    };

    const displayPhoto = editing ? profileForm.profilePhoto : user?.profilePhoto;
    const roleLabel = isAdmin
        ? t(`admins.roles.${user?.adminRole || "SUPER_ADMIN"}`, user?.adminRole || "SUPER_ADMIN")
        : t("customerPortal.portalLabel").split("·")[1]?.trim() || "Customer";

    return (
        <div className="profile-grid">
            {/* Left summary card */}
            <div className="products-main-card">
                <div className="profile-avatar-wrap">
                    {displayPhoto ? (
                        <img
                            src={displayPhoto}
                            alt={user?.name}
                            className="profile-avatar-lg"
                        />
                    ) : (
                        <div className="profile-avatar-lg-fallback">
                            {(user?.name || "U").charAt(0).toUpperCase()}
                        </div>
                    )}

                    <h3 style={{ margin: 0 }}>{user?.name}</h3>
                    <span className="category-badge">{roleLabel}</span>

                    {editing && (
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center", marginTop: 6 }}>
                            <label className="table-pill-btn primary" style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 5 }}>
                                <Camera size={14} /> {t("profile.uploadPhoto")}
                                <input
                                    type="file"
                                    accept="image/*"
                                    style={{ display: "none" }}
                                    onChange={handlePhotoUpload}
                                />
                            </label>
                            {profileForm.profilePhoto && (
                                <button
                                    type="button"
                                    className="table-pill-btn"
                                    onClick={() => setProfileForm((p) => ({ ...p, profilePhoto: "" }))}
                                >
                                    <Trash2 size={14} /> {t("profile.removePhoto")}
                                </button>
                            )}
                        </div>
                    )}
                </div>

                <div className="profile-meta-list">
                    {isAdmin && (
                        <div className="profile-meta-row">
                            <span>{t("profile.adminId")}</span>
                            <strong>{user?.adminId || "ADM-001"}</strong>
                        </div>
                    )}
                    <div className="profile-meta-row">
                        <span>{t("profile.role")}</span>
                        <strong>{roleLabel}</strong>
                    </div>
                    <div className="profile-meta-row">
                        <span>{t("profile.mobile")}</span>
                        <strong>{user?.phone || "-"}</strong>
                    </div>
                    <div className="profile-meta-row">
                        <span>{t("profile.language")}</span>
                        <strong>{user?.preferredLanguage === "hi" ? "हिंदी" : "English"}</strong>
                    </div>
                    <div className="profile-meta-row">
                        <span>{t("profile.memberSince")}</span>
                        <strong>{formatDate(user?.createdAt, lang)}</strong>
                    </div>
                </div>

                <p style={{ fontSize: 12, color: "#64748b", marginTop: 14, lineHeight: 1.45 }}>
                    {t("profile.dataIntegrityNote")}
                </p>
            </div>

            {/* Right forms */}
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                <div className="products-main-card">
                    <div className="products-toolbar">
                        <div>
                            <h3>{t("profile.personalInfo")}</h3>
                            <p>{t("profile.subtitle")}</p>
                        </div>
                        {!editing && (
                            <button type="button" className="primary-action" onClick={startEdit}>
                                <Edit3 size={15} /> {t("profile.editProfile")}
                            </button>
                        )}
                    </div>

                    {!editing ? (
                        <div className="purchase-form-row" style={{ marginTop: 8 }}>
                            <div className="purchase-form-group">
                                <label>{t("profile.fullName")}</label>
                                <div style={{ fontWeight: 600, padding: "8px 0" }}>{user?.name || "-"}</div>
                            </div>
                            <div className="purchase-form-group">
                                <label>{t("profile.mobile")}</label>
                                <div style={{ fontWeight: 600, padding: "8px 0" }}>{user?.phone || "-"}</div>
                            </div>
                            <div className="purchase-form-group">
                                <label>{t("profile.email")}</label>
                                <div style={{ fontWeight: 600, padding: "8px 0" }}>{user?.email || "-"}</div>
                            </div>
                            <div className="purchase-form-group">
                                <label>{t("profile.address")}</label>
                                <div style={{ fontWeight: 600, padding: "8px 0" }}>{user?.address || "-"}</div>
                            </div>
                            <div className="purchase-form-group">
                                <label>{t("profile.landmark")}</label>
                                <div style={{ fontWeight: 600, padding: "8px 0" }}>{user?.landmark || "-"}</div>
                            </div>
                        </div>
                    ) : (
                        <form onSubmit={handleSaveProfile}>
                            <div className="purchase-form-row">
                                <div className="purchase-form-group">
                                    <label>{t("profile.fullName")} *</label>
                                    <input
                                        type="text"
                                        value={profileForm.name}
                                        onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                                        required
                                    />
                                </div>
                                <div className="purchase-form-group">
                                    <label>{t("profile.mobile")} *</label>
                                    <input
                                        type="tel"
                                        maxLength={14}
                                        value={profileForm.phone}
                                        onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>

                            {phoneChanged && (
                                <div className="purchase-form-group" style={{ background: "#fef3c7", padding: 12, borderRadius: 8, border: "1px solid #fcd34d" }}>
                                    <label style={{ color: "#92400e" }}>{t("profile.phoneChangedVerify")} *</label>
                                    <input
                                        type="password"
                                        placeholder={t("profile.verifyPasswordForPhone")}
                                        value={profileForm.currentPassword}
                                        onChange={(e) =>
                                            setProfileForm({ ...profileForm, currentPassword: e.target.value })
                                        }
                                        required
                                    />
                                </div>
                            )}

                            <div className="purchase-form-group">
                                <label>{t("profile.email")}</label>
                                <input
                                    type="email"
                                    value={profileForm.email}
                                    onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                                />
                            </div>

                            <div className="purchase-form-row">
                                <div className="purchase-form-group">
                                    <label>{t("profile.address")} {!isAdmin ? "*" : ""}</label>
                                    <input
                                        type="text"
                                        value={profileForm.address}
                                        onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                                        required={!isAdmin}
                                    />
                                </div>
                                <div className="purchase-form-group">
                                    <label>{t("profile.landmark")} {!isAdmin ? "*" : ""}</label>
                                    <input
                                        type="text"
                                        value={profileForm.landmark}
                                        onChange={(e) => setProfileForm({ ...profileForm, landmark: e.target.value })}
                                        required={!isAdmin}
                                    />
                                </div>
                            </div>

                            <div className="product-modal-actions">
                                <button
                                    type="button"
                                    className="modal-cancel-button"
                                    onClick={() => setEditing(false)}
                                    disabled={savingProfile}
                                >
                                    <X size={15} /> {t("common.cancel")}
                                </button>
                                <button
                                    type="submit"
                                    className="purchase-submit-button"
                                    disabled={savingProfile}
                                >
                                    <Save size={15} /> {savingProfile ? t("common.saving") : t("profile.saveChanges")}
                                </button>
                            </div>
                        </form>
                    )}
                </div>

                {/* Change Password */}
                <div className="products-main-card">
                    <div className="products-toolbar">
                        <div>
                            <h3>
                                <Lock size={16} style={{ verticalAlign: "middle", marginRight: 6 }} />
                                {t("profile.changePassword")}
                            </h3>
                        </div>
                    </div>

                    <form onSubmit={handleChangePassword}>
                        <div className="purchase-form-row">
                            <div className="purchase-form-group">
                                <label>{t("profile.currentPassword")} *</label>
                                <input
                                    type="password"
                                    value={pwForm.currentPassword}
                                    onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                                    autoComplete="current-password"
                                    required
                                />
                            </div>
                            <div className="purchase-form-group">
                                <label>{t("profile.newPassword")} *</label>
                                <input
                                    type="password"
                                    minLength={6}
                                    value={pwForm.newPassword}
                                    onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                                    autoComplete="new-password"
                                    required
                                />
                            </div>
                            <div className="purchase-form-group">
                                <label>{t("profile.confirmNewPassword")} *</label>
                                <input
                                    type="password"
                                    minLength={6}
                                    value={pwForm.confirmNewPassword}
                                    onChange={(e) => setPwForm({ ...pwForm, confirmNewPassword: e.target.value })}
                                    autoComplete="new-password"
                                    required
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            className="purchase-submit-button"
                            disabled={savingPassword}
                        >
                            <Lock size={15} /> {savingPassword ? t("common.saving") : t("profile.updatePassword")}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default ProfilePanel;

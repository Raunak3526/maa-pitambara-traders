import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { Save } from "lucide-react";
import api from "../api/api";

const ShopSettings = () => {
    const { t } = useTranslation();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        shopName: "MAA PITAMBARA TRADERS",
        shopNameHi: "माँ पीताम्बरा ट्रेडर्स",
        tagline: "",
        address: "",
        phone: "",
        alternatePhone: "",
        email: "",
        gstin: "",
        upiId: "",
        invoicePrefix: "MPT",
        invoiceFooter: "",
        invoiceFooterHi: "",
        logoUrl: ""
    });

    useEffect(() => {
        api.get("/settings")
            .then((res) => {
                if (res.data.settings) {
                    setForm((prev) => ({ ...prev, ...res.data.settings }));
                }
            })
            .catch(() => toast.error("Failed to load settings"))
            .finally(() => setLoading(false));
    }, []);

    const handleLogoFile = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 512 * 1024) {
            toast.error("Logo must be smaller than 512 KB");
            return;
        }
        const reader = new FileReader();
        reader.onload = () => setForm((prev) => ({ ...prev, logoUrl: String(reader.result) }));
        reader.readAsDataURL(file);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            const res = await api.put("/settings", form);
            setForm((prev) => ({ ...prev, ...res.data.settings }));
            toast.success(t("settings.saved"));
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to save settings");
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <div className="dashboard-loading">{t("common.loading")}</div>;

    return (
        <div className="products-page">
            <div className="products-page-header">
                <div>
                    <p className="page-eyebrow">{t("settings.eyebrow")}</p>
                    <h1>{t("settings.title")}</h1>
                    <span>{t("settings.subtitle")}</span>
                </div>
            </div>

            <form className="products-main-card card-body-pad" style={{ maxWidth: 820 }} onSubmit={handleSubmit}>
                <div className="purchase-form-row">
                    <div className="purchase-form-group">
                        <label>{t("settings.shopName")} *</label>
                        <input
                            type="text"
                            value={form.shopName}
                            onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                            required
                        />
                    </div>
                    <div className="purchase-form-group">
                        <label>{t("settings.shopNameHi")}</label>
                        <input
                            type="text"
                            value={form.shopNameHi}
                            onChange={(e) => setForm({ ...form, shopNameHi: e.target.value })}
                        />
                    </div>
                </div>

                <div className="purchase-form-group">
                    <label>{t("settings.address")}</label>
                    <input
                        type="text"
                        value={form.address}
                        onChange={(e) => setForm({ ...form, address: e.target.value })}
                    />
                </div>

                <div className="purchase-form-row">
                    <div className="purchase-form-group">
                        <label>{t("settings.phone")}</label>
                        <input
                            type="tel"
                            value={form.phone}
                            onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        />
                    </div>
                    <div className="purchase-form-group">
                        <label>{t("settings.gstin")}</label>
                        <input
                            type="text"
                            value={form.gstin}
                            onChange={(e) => setForm({ ...form, gstin: e.target.value })}
                        />
                    </div>
                </div>

                <div className="purchase-form-row">
                    <div className="purchase-form-group">
                        <label>{t("settings.upiId")}</label>
                        <input
                            type="text"
                            placeholder="example@upi"
                            value={form.upiId}
                            onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                        />
                    </div>
                    <div className="purchase-form-group">
                        <label>{t("settings.invoicePrefix")}</label>
                        <input
                            type="text"
                            value={form.invoicePrefix}
                            onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value.toUpperCase() })}
                            maxLength={8}
                        />
                    </div>
                </div>

                <div className="purchase-form-group">
                    <label>{t("settings.invoiceFooter")}</label>
                    <input
                        type="text"
                        value={form.invoiceFooter}
                        onChange={(e) => setForm({ ...form, invoiceFooter: e.target.value })}
                    />
                </div>

                <div className="purchase-form-group">
                    <label>{t("settings.invoiceFooterHi")}</label>
                    <input
                        type="text"
                        value={form.invoiceFooterHi}
                        onChange={(e) => setForm({ ...form, invoiceFooterHi: e.target.value })}
                    />
                </div>

                <div className="purchase-form-group">
                    <label>{t("settings.logoUpload")}</label>
                    <input type="file" accept="image/*" onChange={handleLogoFile} />
                    <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 12 }}>
                        <img
                            src={form.logoUrl || "/mpt-logo.jpeg"}
                            alt="Shop Logo"
                            style={{
                                width: 52,
                                height: 52,
                                objectFit: "cover",
                                borderRadius: 6,
                                border: "1px solid #cbd5e1"
                            }}
                        />
                        {form.logoUrl && (
                            <button type="button" className="table-pill-btn" onClick={() => setForm({ ...form, logoUrl: "" })}>
                                {t("common.delete")}
                            </button>
                        )}
                    </div>
                </div>

                <button type="submit" className="purchase-submit-button" disabled={saving}>
                    <Save size={16} /> {saving ? t("common.saving") : t("common.save")}
                </button>
            </form>
        </div>
    );
};

export default ShopSettings;

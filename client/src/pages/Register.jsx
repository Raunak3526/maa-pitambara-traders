import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Moon, Sun } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import LanguageSwitcher from "../components/LanguageSwitcher";
import { isValidIndianPhone, normalizePhone } from "../utils/format";

const Register = () => {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const { user, loading: authLoading, register } = useAuth();
    const { theme, toggleTheme } = useTheme();

    const [formData, setFormData] = useState({
        name: "",
        email: "",
        phone: "",
        address: "",
        landmark: "",
        password: "",
        confirmPassword: ""
    });

    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    if (!authLoading && user) {
        return (
            <Navigate
                to={user.role === "ADMIN" ? "/admin" : "/customer"}
                replace
            />
        );
    }

    const handleChange = (e) => {
        setError("");
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        const cleanPhone = normalizePhone(formData.phone);
        if (!isValidIndianPhone(cleanPhone)) {
            setError(t("validation.invalidPhone"));
            return;
        }
        if (!formData.address.trim() || !formData.landmark.trim()) {
            setError(t("validation.requiredField"));
            return;
        }
        if (formData.password.length < 6) {
            setError(t("validation.passwordMin"));
            return;
        }
        if (formData.password !== formData.confirmPassword) {
            setError(t("validation.passwordMismatch"));
            return;
        }

        setLoading(true);

        try {
            const response = await register({
                ...formData,
                phone: cleanPhone
            });
            navigate(
                response.user.role === "ADMIN" ? "/admin" : "/customer",
                { replace: true }
            );
        } catch (err) {
            if (!err.response) {
                setError(t("auth.serverUnreachable"));
            } else {
                setError(err.response?.data?.message || "Registration failed");
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="register-page">
            <div className="auth-top-controls">
                <LanguageSwitcher compact />
                <button
                    type="button"
                    className="theme-toggle"
                    onClick={toggleTheme}
                    title={t("common.toggleTheme")}
                    aria-label={t("common.toggleTheme")}
                >
                    {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
                </button>
            </div>

            <div className="register-card">
                <div className="register-header">
                    <img
                        src="/mpt-logo.jpeg"
                        alt="MAA PITAMBARA TRADERS"
                        className="auth-brand-badge brand-logo-img"
                    />
                    <h1>{t("auth.registerTitle")}</h1>
                    <p>{t("auth.registerSubtitle")}</p>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label htmlFor="register-name">{t("auth.name")} *</label>
                        <input
                            id="register-name"
                            type="text"
                            name="name"
                            value={formData.name}
                            onChange={handleChange}
                            placeholder={t("auth.namePlaceholder")}
                            autoComplete="name"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="register-phone">{t("auth.phone")} *</label>
                        <input
                            id="register-phone"
                            type="tel"
                            name="phone"
                            value={formData.phone}
                            onChange={handleChange}
                            placeholder={t("auth.phonePlaceholder")}
                            maxLength={14}
                            autoComplete="tel"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="register-email">{t("auth.email")} *</label>
                        <input
                            id="register-email"
                            type="email"
                            name="email"
                            value={formData.email}
                            onChange={handleChange}
                            placeholder={t("auth.emailPlaceholder")}
                            autoComplete="email"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="register-address">{t("auth.address")} *</label>
                        <input
                            id="register-address"
                            type="text"
                            name="address"
                            value={formData.address}
                            onChange={handleChange}
                            placeholder={t("auth.addressPlaceholder")}
                            autoComplete="street-address"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="register-landmark">{t("auth.landmark")} *</label>
                        <input
                            id="register-landmark"
                            type="text"
                            name="landmark"
                            value={formData.landmark}
                            onChange={handleChange}
                            placeholder={t("auth.landmarkPlaceholder")}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="register-password">{t("auth.password")} *</label>
                        <input
                            id="register-password"
                            type="password"
                            name="password"
                            value={formData.password}
                            onChange={handleChange}
                            placeholder={t("auth.passwordPlaceholder")}
                            minLength={6}
                            autoComplete="new-password"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="register-confirm-password">
                            {t("auth.confirmPassword")} *
                        </label>
                        <input
                            id="register-confirm-password"
                            type="password"
                            name="confirmPassword"
                            value={formData.confirmPassword}
                            onChange={handleChange}
                            placeholder={t("auth.confirmPasswordPlaceholder")}
                            minLength={6}
                            autoComplete="new-password"
                            required
                        />
                    </div>

                    {error && <div className="error-message">{error}</div>}

                    <button type="submit" disabled={loading}>
                        {loading ? t("auth.creatingAccount") : t("auth.createAccount")}
                    </button>
                </form>

                <p className="login-link">
                    {t("auth.haveAccount")}{" "}
                    <button type="button" onClick={() => navigate("/login")}>
                        {t("auth.login")}
                    </button>
                </p>
            </div>
        </div>
    );
};

export default Register;

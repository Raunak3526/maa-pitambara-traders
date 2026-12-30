import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Moon, Sun } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import LanguageSwitcher from "../components/LanguageSwitcher";

const Login = () => {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const { user, loading: authLoading, login } = useAuth();
    const { theme, toggleTheme } = useTheme();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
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

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);

        try {
            const response = await login(email, password);
            navigate(response.user.role === "ADMIN" ? "/admin" : "/customer", {
                replace: true
            });
        } catch (err) {
            if (!err.response) {
                setError(t("auth.serverUnreachable"));
            } else {
                setError(err.response?.data?.message || "Login failed");
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="login-page">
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

            <div className="login-card">
                <div className="login-header">
                    <img
                        src="/mpt-logo.jpeg"
                        alt="MAA PITAMBARA TRADERS"
                        className="auth-brand-badge brand-logo-img"
                    />
                    <h1>{t("auth.loginTitle")}</h1>
                    <p>{t("auth.loginSubtitle")}</p>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label htmlFor="login-email">{t("auth.emailOrPhone")}</label>
                        <input
                            id="login-email"
                            type="text"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder={t("auth.emailOrPhonePlaceholder")}
                            autoComplete="username"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="login-password">{t("auth.password")}</label>
                        <input
                            id="login-password"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder={t("auth.passwordPlaceholder")}
                            autoComplete="current-password"
                            required
                        />
                    </div>

                    {error && <div className="error-message">{error}</div>}

                    <button type="submit" disabled={loading}>
                        {loading ? t("auth.signingIn") : t("auth.signIn")}
                    </button>
                </form>

                <p className="login-link">
                    {t("auth.noAccount")}{" "}
                    <button type="button" onClick={() => navigate("/register")}>
                        {t("auth.createAccount")}
                    </button>
                </p>
            </div>
        </div>
    );
};

export default Login;

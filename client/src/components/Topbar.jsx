import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Menu, Moon, Sun, LogOut } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import LanguageSwitcher from "./LanguageSwitcher";

const Topbar = ({ onMenuClick }) => {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const { user, logout } = useAuth();
    const { theme, toggleTheme } = useTheme();

    const handleLogout = async () => {
        await logout();
        navigate("/login", { replace: true });
    };

    return (
        <header className="topbar">
            <div className="topbar-left">
                <button
                    type="button"
                    className="mobile-menu-btn"
                    onClick={onMenuClick}
                    aria-label="Toggle menu"
                >
                    <Menu size={22} />
                </button>
                <img
                    src="/mpt-logo.jpeg"
                    alt="MAA PITAMBARA TRADERS"
                    className="topbar-logo-img"
                />
                <div>
                    <p className="topbar-welcome">{t("brand.name")}</p>
                    <h2>
                        {t("common.hello")}, {user?.name}
                    </h2>
                </div>
            </div>

            <div className="topbar-right">
                <LanguageSwitcher />

                <button
                    type="button"
                    className="theme-toggle"
                    onClick={toggleTheme}
                    title={t("common.toggleTheme")}
                    aria-label={t("common.toggleTheme")}
                >
                    {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
                </button>

                <button
                    type="button"
                    className="user-info-btn"
                    onClick={() => navigate("/admin/profile")}
                    title={t("nav.profile")}
                >
                    <div className="user-info">
                        <strong>{user?.name}</strong>
                        <span>{user?.adminRole ? t(`admins.roles.${user.adminRole}`, user.adminRole) : user?.role}</span>
                    </div>
                    {user?.profilePhoto ? (
                        <img
                            src={user.profilePhoto}
                            alt={user?.name}
                            className="user-avatar-sm"
                        />
                    ) : (
                        <div className="user-avatar-fallback">
                            {(user?.name || "A").charAt(0).toUpperCase()}
                        </div>
                    )}
                </button>

                <button
                    type="button"
                    className="logout-button"
                    onClick={handleLogout}
                >
                    <LogOut size={16} />
                    <span className="logout-text">{t("common.logout")}</span>
                </button>
            </div>
        </header>
    );
};

export default Topbar;

import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
    LayoutDashboard,
    Zap,
    Receipt,
    FileText,
    Package,
    ShoppingCart,
    History,
    Users,
    Wallet,
    TrendingDown,
    BarChart3,
    FileSpreadsheet,
    Bell,
    MessageSquare,
    Settings,
    ShieldCheck,
    ClipboardList,
    UserCircle,
    X
} from "lucide-react";

const Sidebar = ({ isOpen, onClose }) => {
    const { t } = useTranslation();

    const sections = [
        {
            title: "",
            items: [
                { name: t("nav.dashboard"), path: "/admin", icon: LayoutDashboard, end: true },
                { name: t("nav.quickSale"), path: "/admin/quick-sale", icon: Zap, highlight: true },
                { name: t("nav.billing"), path: "/admin/billing", icon: Receipt },
                { name: t("nav.invoices"), path: "/admin/invoices", icon: FileText }
            ]
        },
        {
            title: "",
            items: [
                { name: t("nav.customers"), path: "/admin/customers", icon: Users },
                { name: t("nav.payments"), path: "/admin/payments", icon: Wallet },
                { name: t("nav.products"), path: "/admin/products", icon: Package },
                { name: t("nav.purchases"), path: "/admin/purchases", icon: ShoppingCart },
                { name: t("nav.sales"), path: "/admin/sales", icon: History }
            ]
        },
        {
            title: "",
            items: [
                { name: t("nav.expenses"), path: "/admin/expenses", icon: TrendingDown },
                { name: t("nav.analytics"), path: "/admin/analytics", icon: BarChart3 },
                { name: t("nav.reports"), path: "/admin/reports", icon: FileSpreadsheet }
            ]
        },
        {
            title: "",
            items: [
                { name: t("nav.notifications"), path: "/admin/notifications", icon: Bell },
                { name: t("nav.chat"), path: "/admin/chat", icon: MessageSquare },
                { name: t("nav.admins"), path: "/admin/admins", icon: ShieldCheck },
                { name: t("nav.activityLogs"), path: "/admin/activity-logs", icon: ClipboardList },
                { name: t("nav.profile"), path: "/admin/profile", icon: UserCircle },
                { name: t("nav.settings"), path: "/admin/settings", icon: Settings }
            ]
        }
    ];

    return (
        <>
            {isOpen && <div className="sidebar-backdrop" onClick={onClose} />}
            <aside className={`sidebar ${isOpen ? "open" : ""}`}>
                <div className="sidebar-logo">
                    <div className="sidebar-logo-row">
                        <img
                            src="/mpt-logo.jpeg"
                            alt="MAA PITAMBARA TRADERS"
                            className="brand-badge brand-logo-img"
                        />
                        <div>
                            <h2>MAA PITAMBARA</h2>
                            <span>TRADERS · {t("brand.subtitle")}</span>
                        </div>
                        <button
                            type="button"
                            className="sidebar-close-btn"
                            onClick={onClose}
                            aria-label="Close navigation"
                        >
                            <X size={20} />
                        </button>
                    </div>
                </div>

                <nav className="sidebar-nav">
                    {sections.map((section, idx) => (
                        <div className="sidebar-section" key={idx}>
                            {section.items.map((item) => {
                                const Icon = item.icon;
                                return (
                                    <NavLink
                                        key={item.path}
                                        to={item.path}
                                        onClick={onClose}
                                        className={({ isActive }) =>
                                            `sidebar-link ${isActive ? "active" : ""} ${
                                                item.highlight ? "highlight" : ""
                                            }`
                                        }
                                        end={Boolean(item.end)}
                                    >
                                        <Icon size={18} />
                                        <span>{item.name}</span>
                                    </NavLink>
                                );
                            })}
                        </div>
                    ))}
                </nav>
            </aside>
        </>
    );
};

export default Sidebar;

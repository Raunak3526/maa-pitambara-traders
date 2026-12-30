import { Globe } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext";

const LanguageSwitcher = ({ compact = false }) => {
    const { i18n } = useTranslation();
    const { changeLanguage } = useAuth();
    const current = i18n.language === "hi" ? "hi" : "en";

    return (
        <div
            className={`lang-switcher ${compact ? "compact" : ""}`}
            role="group"
            aria-label="Language switcher"
        >
            <Globe size={15} className="lang-icon" />
            <button
                type="button"
                className={current === "en" ? "lang-btn active" : "lang-btn"}
                onClick={() => changeLanguage("en")}
            >
                EN
            </button>
            <button
                type="button"
                className={current === "hi" ? "lang-btn active" : "lang-btn"}
                onClick={() => changeLanguage("hi")}
            >
                हिंदी
            </button>
        </div>
    );
};

export default LanguageSwitcher;

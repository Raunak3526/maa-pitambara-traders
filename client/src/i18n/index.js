import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import hi from "./hi.json";

export const LANGUAGE_STORAGE_KEY = "mpt_language";

export const getUserLanguageStorageKey = (userId) =>
    userId ? `mpt_language_user_${userId}` : LANGUAGE_STORAGE_KEY;

export const getStoredLanguage = (userId = null) => {
    try {
        if (userId) {
            const userStored = localStorage.getItem(getUserLanguageStorageKey(userId));
            if (userStored === "hi" || userStored === "en") return userStored;
        }
        const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
        if (stored === "hi" || stored === "en") return stored;
    } catch {
        // ignore storage errors
    }
    return "en";
};

const getInitialLanguage = () => getStoredLanguage(null);

i18n.use(initReactI18next).init({
    resources: {
        en: { translation: en },
        hi: { translation: hi }
    },
    lng: getInitialLanguage(),
    fallbackLng: "en",
    interpolation: {
        escapeValue: false
    }
});

export const setAppLanguage = (lang, userId = null, persistGuest = false) => {
    const valid = lang === "hi" ? "hi" : "en";
    try {
        if (userId) {
            localStorage.setItem(getUserLanguageStorageKey(userId), valid);
        }
        if (!userId || persistGuest) {
            localStorage.setItem(LANGUAGE_STORAGE_KEY, valid);
        }
    } catch {
        // ignore storage errors
    }
    document.documentElement.lang = valid;
    if (i18n.language !== valid) {
        i18n.changeLanguage(valid);
    }
};

export default i18n;

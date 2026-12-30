import { createContext, useContext, useEffect, useState } from "react";
import api from "../api/api";
import i18n, { getStoredLanguage, setAppLanguage } from "../i18n";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    const syncLanguageFromUser = (u) => {
        if (!u) return;
        const userId = u.id || u._id;
        // Authoritative order: backend user.preferredLanguage -> user-scoped localStorage -> "en"
        // Never allow another user's global guest key to override an authenticated account.
        const backendLang =
            u.preferredLanguage === "hi" || u.preferredLanguage === "en"
                ? u.preferredLanguage
                : null;
        const userLocal = userId ? getStoredLanguage(userId) : null;
        const target = backendLang || userLocal || "en";
        setAppLanguage(target, userId, false);
    };

    const getMe = async () => {
        try {
            const response = await api.get("/auth/me");
            setUser(response.data.user);
            syncLanguageFromUser(response.data.user);
        } catch {
            setUser(null);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        let active = true;
        api.get("/auth/me")
            .then((response) => {
                if (active) {
                    setUser(response.data.user);
                    syncLanguageFromUser(response.data.user);
                }
            })
            .catch(() => {
                if (active) setUser(null);
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, []);

    const login = async (email, password) => {
        const response = await api.post("/auth/login", {
            email: email.trim(),
            password
        });

        setUser(response.data.user);
        syncLanguageFromUser(response.data.user);
        return response.data;
    };

    const register = async (payload) => {
        const preferredLanguage = i18n.language === "hi" ? "hi" : "en";
        const response = await api.post("/auth/register", {
            name: payload.name.trim(),
            email: payload.email.trim(),
            phone: payload.phone.trim(),
            address: payload.address?.trim() || "",
            landmark: payload.landmark?.trim() || "",
            password: payload.password,
            preferredLanguage
        });

        setUser(response.data.user);
        syncLanguageFromUser(response.data.user);
        return response.data;
    };

    const changeLanguage = async (lang) => {
        const valid = lang === "hi" ? "hi" : "en";
        const userId = user?.id || user?._id || null;
        // Persist per-user when logged in; only update guest key when logged out.
        setAppLanguage(valid, userId, !userId);
        if (user) {
            setUser((prev) => (prev ? { ...prev, preferredLanguage: valid } : prev));
            try {
                const res = await api.patch("/auth/language", { language: valid });
                if (res.data?.user) {
                    setUser(res.data.user);
                    setAppLanguage(res.data.user.preferredLanguage || valid, userId, false);
                }
            } catch (err) {
                console.error("Failed to save language preference:", err);
            }
        }
    };

    const logout = async () => {
        try {
            await api.post("/auth/logout");
        } catch (error) {
            console.error("Logout error:", error);
        }
        setUser(null);
        // Restore guest/login-screen language without touching any user's saved key
        setAppLanguage(getStoredLanguage(null), null, false);
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                setUser,
                loading,
                login,
                register,
                logout,
                getMe,
                changeLanguage
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    return useContext(AuthContext);
};

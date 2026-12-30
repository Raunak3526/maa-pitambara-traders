export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

export const normalizePhone = (raw) => {
    let digits = String(raw || "").replace(/\D/g, "");
    if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
    if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
    return digits;
};

export const isValidIndianPhone = (raw) => INDIAN_MOBILE_REGEX.test(normalizePhone(raw));

export const formatMoney = (amount) => {
    const n = Number(amount || 0);
    if (!Number.isFinite(n)) return "₹0";
    return `₹${n.toLocaleString("en-IN", {
        minimumFractionDigits: n % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2
    })}`;
};

export const formatDate = (date, lang = "en") => {
    if (!date) return "-";
    return new Date(date).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
};

export const formatDateTime = (date, lang = "en") => {
    if (!date) return "-";
    return new Date(date).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
};

export const PAYMENT_METHOD_OPTIONS = [
    "CASH",
    "UPI",
    "ONLINE",
    "BANK_TRANSFER",
    "OTHER"
];

export const EXPENSE_CATEGORY_OPTIONS = [
    "ELECTRICITY",
    "RENT",
    "TRANSPORTATION",
    "SALARY",
    "PRODUCT_TRANSPORT",
    "MAINTENANCE",
    "PACKAGING",
    "OTHER"
];

export const PRODUCT_UNIT_OPTIONS = [
    "kg",
    "gram",
    "litre",
    "ml",
    "piece",
    "packet",
    "box",
    "dozen",
    "bottle"
];

export const generateIdempotencyKey = (prefix = "tx") => {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
        return `${prefix}_${crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
};

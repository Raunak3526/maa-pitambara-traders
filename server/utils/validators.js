export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const normalizeIndianPhone = (raw) => {
    if (raw === undefined || raw === null) return "";
    let digits = String(raw).replace(/\D/g, "");
    if (digits.length === 12 && digits.startsWith("91")) {
        digits = digits.slice(2);
    } else if (digits.length === 11 && digits.startsWith("0")) {
        digits = digits.slice(1);
    }
    return digits;
};

export const isValidIndianPhone = (phone) => INDIAN_MOBILE_REGEX.test(phone);

export const isValidEmail = (email) => EMAIL_REGEX.test(String(email || "").trim().toLowerCase());

export const isPositiveNumber = (val) => {
    const n = Number(val);
    return Number.isFinite(n) && n > 0;
};

export const isNonNegativeNumber = (val) => {
    const n = Number(val);
    return Number.isFinite(n) && n >= 0;
};

export const escapeRegex = (str) => String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const PAYMENT_METHODS = [
    "CASH",
    "UPI",
    "ONLINE",
    "BANK_TRANSFER",
    "CARD",
    "OTHER"
];

export const ONLINE_METHODS = ["UPI", "ONLINE", "BANK_TRANSFER", "CARD"];

export const EXPENSE_CATEGORIES = [
    "ELECTRICITY",
    "RENT",
    "TRANSPORTATION",
    "SALARY",
    "PRODUCT_TRANSPORT",
    "MAINTENANCE",
    "PACKAGING",
    "OTHER"
];

export const PRODUCT_UNITS = [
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

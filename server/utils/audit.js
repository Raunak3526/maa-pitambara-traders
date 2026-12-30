import AuditLog from "../models/AuditLog.js";

const SENSITIVE_KEYS = new Set([
    "password",
    "currentPassword",
    "newPassword",
    "confirmPassword",
    "token",
    "jwt",
    "otp",
    "otpHash",
    "secret"
]);

const sanitizeData = (val) => {
    if (!val || typeof val !== "object") return val;
    if (Array.isArray(val)) return val.map(sanitizeData);
    const out = {};
    for (const [k, v] of Object.entries(val)) {
        if (SENSITIVE_KEYS.has(k)) continue;
        out[k] = sanitizeData(v);
    }
    return out;
};

const inferModule = (action = "", entityType = "") => {
    const a = String(action).toUpperCase();
    const e = String(entityType).toUpperCase();
    if (a.includes("PRODUCT") || a.includes("STOCK") || e === "PRODUCT") return "Products";
    if (a.includes("PURCHASE") || e === "PURCHASE") return "Purchases";
    if (a.includes("INVOICE") || a.includes("SALE") || e === "INVOICE" || e === "SALE") return "Sales";
    if (a.includes("PAYMENT") || e === "PAYMENT") return "Payments";
    if (a.includes("EXPENSE") || e === "EXPENSE") return "Expenses";
    if (a.includes("CUSTOMER") || e === "CUSTOMER") return "Customers";
    if (a.includes("ADMIN") || a.includes("PROFILE") || e === "ADMIN") return "Admins";
    if (a.includes("WHATSAPP") || a.includes("SMS") || e === "COMMUNICATION") return "Communication";
    if (a.includes("SETTING") || e === "SHOPSETTINGS") return "Settings";
    if (e === "USER") return "Customers";
    return "General";
};

const buildDescription = (action, after, before, note) => {
    if (note && note.trim()) return note.trim();
    const parts = [];
    const src = after || before;
    if (src && typeof src === "object") {
        if (src.invoiceNumber) parts.push(`Invoice: ${src.invoiceNumber}`);
        if (src.name) parts.push(`Name: ${src.name}`);
        if (src.product) parts.push(`Product: ${src.product}`);
        if (src.customer) parts.push(`Customer: ${src.customer}`);
        if (src.title) parts.push(`Title: ${src.title}`);
        if (src.finalAmount !== undefined) parts.push(`Amount: ₹${src.finalAmount}`);
        else if (src.amount !== undefined) parts.push(`Amount: ₹${src.amount}`);
        else if (src.sellingPrice !== undefined) parts.push(`Price: ₹${src.sellingPrice}`);
        if (src.paymentMethod) parts.push(`Method: ${src.paymentMethod}`);
        if (src.phone) parts.push(`Phone: ${src.phone}`);
    }
    if (parts.length > 0) return parts.join(" · ");
    return String(action || "").replace(/_/g, " ");
};

export const recordAudit = async ({
    actor = null,
    actorName = "",
    action,
    module = "",
    description = "",
    entityType,
    entityId = null,
    before = null,
    after = null,
    note = "",
    req = null,
    session = null
}) => {
    try {
        const resolvedActor = actor || req?.user?._id || null;
        const resolvedActorName =
            actorName || req?.user?.name || "";
        const safeBefore = sanitizeData(before);
        const safeAfter = sanitizeData(after);
        const resolvedModule = module || inferModule(action, entityType);
        const resolvedDescription =
            description || buildDescription(action, safeAfter, safeBefore, note);

        const doc = {
            actor: resolvedActor,
            actorName: resolvedActorName,
            action,
            module: resolvedModule,
            description: resolvedDescription,
            entityType,
            entityId,
            before: safeBefore,
            after: safeAfter,
            note,
            ip: req?.ip || ""
        };
        if (session) {
            await AuditLog.create([doc], { session });
        } else {
            await AuditLog.create(doc);
        }
    } catch (error) {
        // Audit failures should be logged loudly without breaking core flows outside tx
        console.error("Audit log failed:", error.message);
    }
};

import { roundQty } from "./money.js";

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

export const UNIT_ALIASES = {
    kg: "kg",
    kilogram: "kg",
    g: "gram",
    gm: "gram",
    gram: "gram",
    grams: "gram",
    l: "litre",
    lt: "litre",
    ltr: "litre",
    litre: "litre",
    liter: "litre",
    ml: "ml",
    millilitre: "ml",
    milliliter: "ml",
    piece: "piece",
    pc: "piece",
    pcs: "piece",
    packet: "packet",
    pkt: "packet",
    box: "box",
    dozen: "dozen",
    bottle: "bottle",
    btl: "bottle"
};

export const normalizeUnit = (unit, fallback = "piece") => {
    if (!unit) return fallback;
    const key = String(unit).trim().toLowerCase();
    return UNIT_ALIASES[key] || fallback;
};

/**
 * Returns the compatible sale units for a given product base unit.
 * Weight products can be sold in kg or gram; liquid products in litre or ml.
 */
export const getCompatibleSaleUnits = (baseUnit) => {
    const normalized = normalizeUnit(baseUnit);
    if (normalized === "kg" || normalized === "gram") return ["kg", "gram"];
    if (normalized === "litre" || normalized === "ml") return ["litre", "ml"];
    return [normalized];
};

/**
 * Converts a quantity entered in `saleUnit` into the product's `baseUnit`.
 * Examples:
 *  - convertToBaseUnit(250, "gram", "kg") => 0.25
 *  - convertToBaseUnit(500, "ml", "litre") => 0.5
 *  - convertToBaseUnit(1.5, "kg", "gram") => 1500
 *  - convertToBaseUnit(2, "bottle", "bottle") => 2
 */
export const convertToBaseUnit = (quantity, saleUnit, baseUnit) => {
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) return 0;

    const from = normalizeUnit(saleUnit || baseUnit);
    const to = normalizeUnit(baseUnit);

    if (from === to) return roundQty(qty);

    // Weight conversions
    if (from === "gram" && to === "kg") return roundQty(qty / 1000);
    if (from === "kg" && to === "gram") return roundQty(qty * 1000);

    // Liquid conversions
    if (from === "ml" && to === "litre") return roundQty(qty / 1000);
    if (from === "litre" && to === "ml") return roundQty(qty * 1000);

    const err = new Error(`Unit "${from}" is not compatible with product base unit "${to}"`);
    err.status = 400;
    throw err;
};

export const formatUnitShort = (unit) => {
    const u = normalizeUnit(unit);
    if (u === "gram") return "g";
    if (u === "litre") return "L";
    return u;
};

export const UNIT_GROUPS = [
    {
        labelKey: "units.weightGroup",
        units: [
            { value: "kg", labelKey: "units.kgFull" },
            { value: "gram", labelKey: "units.gramFull" }
        ]
    },
    {
        labelKey: "units.liquidGroup",
        units: [
            { value: "litre", labelKey: "units.litreFull" },
            { value: "ml", labelKey: "units.mlFull" }
        ]
    },
    {
        labelKey: "units.otherGroup",
        units: [
            { value: "piece", labelKey: "units.pieceFull" },
            { value: "packet", labelKey: "units.packetFull" },
            { value: "box", labelKey: "units.boxFull" },
            { value: "dozen", labelKey: "units.dozenFull" },
            { value: "bottle", labelKey: "units.bottleFull" }
        ]
    }
];

export const roundQty = (val) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    return Math.round((n + Number.EPSILON) * 1000) / 1000;
};

export const getCompatibleSaleUnits = (baseUnit) => {
    if (baseUnit === "kg" || baseUnit === "gram") return ["kg", "gram"];
    if (baseUnit === "litre" || baseUnit === "ml") return ["litre", "ml"];
    return [baseUnit || "piece"];
};

export const hasSubUnitSupport = (baseUnit) =>
    baseUnit === "kg" || baseUnit === "gram" || baseUnit === "litre" || baseUnit === "ml";

export const getQuickQtyPresets = (baseUnit) => {
    if (baseUnit === "kg" || baseUnit === "gram") {
        return [
            { label: "100g", qty: 100, unit: "gram" },
            { label: "250g", qty: 250, unit: "gram" },
            { label: "500g", qty: 500, unit: "gram" },
            { label: "1kg", qty: 1, unit: "kg" }
        ];
    }
    if (baseUnit === "litre" || baseUnit === "ml") {
        return [
            { label: "100ml", qty: 100, unit: "ml" },
            { label: "250ml", qty: 250, unit: "ml" },
            { label: "500ml", qty: 500, unit: "ml" },
            { label: "1L", qty: 1, unit: "litre" }
        ];
    }
    return [];
};

export const convertToBaseUnit = (qty, saleUnit, baseUnit) => {
    const n = Number(qty);
    if (!Number.isFinite(n) || n <= 0) return 0;
    const from = saleUnit || baseUnit;
    const to = baseUnit;
    if (from === to) return roundQty(n);
    if (from === "gram" && to === "kg") return roundQty(n / 1000);
    if (from === "kg" && to === "gram") return roundQty(n * 1000);
    if (from === "ml" && to === "litre") return roundQty(n / 1000);
    if (from === "litre" && to === "ml") return roundQty(n * 1000);
    return roundQty(n);
};

export const formatLineQtyDisplay = (item, t) => {
    if (!item) return "";
    if (item.isManual || item.unit === "lump_sum") return "-";
    const baseLabel = t ? t(`units.${item.unit}`, item.unit) : item.unit;
    if (
        item.displayQuantity &&
        item.displayUnit &&
        item.displayUnit !== item.unit
    ) {
        const subLabel = t ? t(`units.${item.displayUnit}`, item.displayUnit) : item.displayUnit;
        return `${item.displayQuantity} ${subLabel} (${item.quantity} ${baseLabel})`;
    }
    return `${item.quantity} ${baseLabel}`;
};

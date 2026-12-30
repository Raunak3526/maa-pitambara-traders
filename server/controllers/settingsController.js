import ShopSettings, { getOrCreateShopSettings } from "../models/ShopSettings.js";
import { recordAudit } from "../utils/audit.js";

export const getShopSettings = async (req, res) => {
    try {
        const settings = await getOrCreateShopSettings();
        res.json({
            success: true,
            settings
        });
    } catch (error) {
        console.error("Get shop settings error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch shop settings"
        });
    }
};

export const updateShopSettings = async (req, res) => {
    try {
        const settings = await getOrCreateShopSettings();
        const allowed = [
            "shopName",
            "shopNameHi",
            "tagline",
            "address",
            "phone",
            "alternatePhone",
            "email",
            "gstin",
            "logoUrl",
            "invoicePrefix",
            "invoiceFooter",
            "invoiceFooterHi",
            "upiId"
        ];

        const before = {};
        const after = {};
        for (const field of allowed) {
            if (req.body[field] !== undefined) {
                before[field] = settings[field];
                settings[field] =
                    typeof req.body[field] === "string"
                        ? req.body[field].trim()
                        : req.body[field];
                after[field] = settings[field];
            }
        }

        if (!settings.shopName) {
            settings.shopName = "MAA PITAMBARA TRADERS";
        }
        if (settings.invoicePrefix) {
            settings.invoicePrefix = settings.invoicePrefix.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || "MPT";
        }

        await settings.save();

        await recordAudit({
            actor: req.user._id,
            action: "SETTINGS_UPDATED",
            entityType: "ShopSettings",
            entityId: settings._id,
            before,
            after,
            req
        });

        res.json({
            success: true,
            message: "Shop settings updated successfully",
            settings
        });
    } catch (error) {
        console.error("Update shop settings error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to update shop settings"
        });
    }
};

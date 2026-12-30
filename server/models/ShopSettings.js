import mongoose from "mongoose";

const shopSettingsSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            default: "DEFAULT",
            unique: true
        },
        shopName: {
            type: String,
            default: "MAA PITAMBARA TRADERS",
            trim: true
        },
        shopNameHi: {
            type: String,
            default: "माँ पीताम्बरा ट्रेडर्स",
            trim: true
        },
        tagline: {
            type: String,
            default: "Quality Grocery & General Store",
            trim: true
        },
        address: {
            type: String,
            default: "Main Market, Update Shop Address in Settings",
            trim: true
        },
        phone: {
            type: String,
            default: "",
            trim: true
        },
        alternatePhone: {
            type: String,
            default: "",
            trim: true
        },
        email: {
            type: String,
            default: "",
            trim: true
        },
        gstin: {
            type: String,
            default: "",
            trim: true
        },
        logoUrl: {
            type: String,
            default: ""
        },
        invoicePrefix: {
            type: String,
            default: "MPT",
            trim: true,
            uppercase: true
        },
        invoiceFooter: {
            type: String,
            default: "Thank you for shopping at MAA PITAMBARA TRADERS! Visit again.",
            trim: true
        },
        invoiceFooterHi: {
            type: String,
            default: "माँ पीताम्बरा ट्रेडर्स में खरीदारी के लिए धन्यवाद! फिर से पधारें।",
            trim: true
        },
        currency: {
            type: String,
            default: "INR"
        },
        upiId: {
            type: String,
            default: "",
            trim: true
        }
    },
    { timestamps: true }
);

const ShopSettings = mongoose.model("ShopSettings", shopSettingsSchema);

export const getOrCreateShopSettings = async () => {
    let settings = await ShopSettings.findOne({ key: "DEFAULT" });
    if (!settings) {
        settings = await ShopSettings.create({ key: "DEFAULT" });
    }
    return settings;
};

export default ShopSettings;

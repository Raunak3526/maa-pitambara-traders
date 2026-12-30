import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        category: {
            type: String,
            required: true,
            trim: true
        },

        sku: {
            type: String,
            trim: true,
            default: "",
            index: true
        },

        purchasePrice: {
            type: Number,
            default: 0,
            min: 0
        },

        sellingPrice: {
            type: Number,
            required: true,
            min: 0
        },

        stockQuantity: {
            type: Number,
            required: true,
            default: 0,
            min: 0
        },

        unit: {
            type: String,
            required: true,
            enum: ["kg", "gram", "litre", "ml", "piece", "packet", "box", "dozen", "bottle"],
            default: "piece"
        },

        lowStockThreshold: {
            type: Number,
            default: 5,
            min: 0
        },

        description: {
            type: String,
            trim: true,
            default: ""
        },

        image: {
            type: String,
            default: ""
        },

        isActive: {
            type: Boolean,
            default: true
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        }
    },
    {
        timestamps: true
    }
);

const Product = mongoose.model("Product", productSchema);

export default Product;

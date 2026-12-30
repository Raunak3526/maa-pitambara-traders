import mongoose from "mongoose";

const saleSchema = new mongoose.Schema(
    {
        customer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        saleType: {
            type: String,
            enum: ["REGULAR", "QUICK_SALE", "MANUAL_AMOUNT"],
            default: "REGULAR"
        },

        invoice: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Invoice",
            default: null
        },

        product: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            default: null
        },

        isUnitemized: {
            type: Boolean,
            default: false
        },

        costKnown: {
            type: Boolean,
            default: true
        },

        description: {
            type: String,
            trim: true,
            default: ""
        },

        quantity: {
            type: Number,
            required: true,
            min: 0.001
        },

        displayQuantity: {
            type: Number,
            default: null
        },

        displayUnit: {
            type: String,
            default: ""
        },

        sellingPrice: {
            type: Number,
            required: true,
            min: 0
        },

        discountAmount: {
            type: Number,
            default: 0,
            min: 0
        },

        totalAmount: {
            type: Number,
            required: true,
            min: 0
        },

        totalCost: {
            type: Number,
            required: true,
            min: 0
        },

        profit: {
            type: Number,
            required: true
        },

        paymentStatus: {
            type: String,
            enum: ["PAID", "PARTIAL", "CREDIT", "UNPAID"],
            default: "PAID"
        },

        paidAmount: {
            type: Number,
            default: 0,
            min: 0
        },

        remainingAmount: {
            type: Number,
            default: 0,
            min: 0
        },

        idempotencyKey: {
            type: String,
            unique: true,
            sparse: true
        },

        notes: {
            type: String,
            trim: true,
            default: ""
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

saleSchema.index({ customer: 1, createdAt: -1 });
saleSchema.index({ product: 1, createdAt: -1 });
saleSchema.index({ invoice: 1 });
saleSchema.index({ saleType: 1, createdAt: -1 });
saleSchema.index({ createdBy: 1, createdAt: -1 });

const Sale = mongoose.model("Sale", saleSchema);

export default Sale;

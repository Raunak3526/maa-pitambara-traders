import mongoose from "mongoose";

const stockTransactionSchema = new mongoose.Schema(
    {
        product: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true
        },
        type: {
            type: String,
            enum: ["OPENING_STOCK", "PURCHASE", "SALE", "QUICK_SALE", "ADJUSTMENT", "RETURN"],
            required: true
        },
        quantityChange: {
            type: Number,
            required: true
        },
        stockBefore: {
            type: Number,
            required: true
        },
        stockAfter: {
            type: Number,
            required: true
        },
        unitCost: {
            type: Number,
            default: 0
        },
        referenceModel: {
            type: String,
            default: null
        },
        referenceId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },
        note: {
            type: String,
            trim: true,
            default: ""
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        }
    },
    { timestamps: true }
);

stockTransactionSchema.index({ product: 1, createdAt: -1 });
stockTransactionSchema.index({ type: 1, createdAt: -1 });

const StockTransaction = mongoose.model("StockTransaction", stockTransactionSchema);

export default StockTransaction;

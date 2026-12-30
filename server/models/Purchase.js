import mongoose from "mongoose";

const purchaseSchema = new mongoose.Schema(
    {
        product: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true
        },

        quantity: {
            type: Number,
            required: true,
            min: 0.001
        },

        remainingQuantity: {
            type: Number,
            required: true,
            min: 0
        },

        purchasePrice: {
            type: Number,
            required: true,
            min: 0
        },

        supplier: {
            type: String,
            trim: true,
            default: ""
        },

        purchaseDate: {
            type: Date,
            default: Date.now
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
        }
    },
    {
        timestamps: true
    }
);

purchaseSchema.index({
    product: 1,
    purchaseDate: 1
});

const Purchase = mongoose.model("Purchase", purchaseSchema);

export default Purchase;
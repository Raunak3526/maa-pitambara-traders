import mongoose from "mongoose";

const expenseSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 150
        },
        amount: {
            type: Number,
            required: true,
            min: 0.01
        },
        category: {
            type: String,
            enum: [
                "ELECTRICITY",
                "RENT",
                "TRANSPORTATION",
                "SALARY",
                "PRODUCT_TRANSPORT",
                "MAINTENANCE",
                "PACKAGING",
                "OTHER"
            ],
            default: "OTHER"
        },
        paymentMethod: {
            type: String,
            enum: ["CASH", "UPI", "ONLINE", "BANK_TRANSFER", "CARD", "OTHER"],
            default: "CASH"
        },
        expenseDate: {
            type: Date,
            default: Date.now
        },
        description: {
            type: String,
            trim: true,
            default: "",
            maxlength: 500
        },
        referenceId: {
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
    { timestamps: true }
);

expenseSchema.index({ expenseDate: -1 });
expenseSchema.index({ category: 1, expenseDate: -1 });

const Expense = mongoose.model("Expense", expenseSchema);

export default Expense;

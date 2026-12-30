import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
    {
        customer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        sale: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Sale",
            default: null
        },

        invoice: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Invoice",
            default: null
        },

        amount: {
            type: Number,
            required: true,
            min: 0.01
        },

        paymentMethod: {
            type: String,
            enum: ["CASH", "UPI", "ONLINE", "BANK_TRANSFER", "CARD", "OTHER"],
            default: "CASH"
        },

        paymentType: {
            type: String,
            enum: ["BILL_PAYMENT", "QUICK_SALE", "UDHAAR_RECOVERY"],
            default: "UDHAAR_RECOVERY"
        },

        referenceId: {
            type: String,
            trim: true,
            default: ""
        },

        receivedAt: {
            type: Date,
            default: Date.now
        },

        recordedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        notes: {
            type: String,
            trim: true,
            default: ""
        }
    },
    {
        timestamps: true
    }
);

paymentSchema.index({ customer: 1, receivedAt: -1 });
paymentSchema.index({ sale: 1, createdAt: -1 });
paymentSchema.index({ invoice: 1, createdAt: -1 });
paymentSchema.index({ paymentMethod: 1, receivedAt: -1 });
paymentSchema.index({ paymentType: 1, receivedAt: -1 });

const Payment = mongoose.model("Payment", paymentSchema);

export default Payment;

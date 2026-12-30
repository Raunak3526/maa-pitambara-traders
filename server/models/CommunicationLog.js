import mongoose from "mongoose";

const communicationLogSchema = new mongoose.Schema(
    {
        customer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        channel: {
            type: String,
            enum: ["IN_APP", "WHATSAPP", "SMS"],
            required: true
        },
        messageType: {
            type: String,
            enum: [
                "INVOICE",
                "PURCHASE_DETAILS",
                "PAYMENT_CONFIRMATION",
                "UDHAAR_BALANCE",
                "PAYMENT_REMINDER",
                "GENERAL"
            ],
            default: "PAYMENT_REMINDER"
        },
        language: {
            type: String,
            enum: ["en", "hi"],
            default: "en"
        },
        recipientPhone: {
            type: String,
            trim: true,
            default: ""
        },
        subject: {
            type: String,
            trim: true,
            default: ""
        },
        message: {
            type: String,
            required: true,
            trim: true,
            maxlength: 2000
        },
        relatedInvoice: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Invoice",
            default: null
        },
        status: {
            type: String,
            enum: ["SENT", "DELIVERED", "SHARED", "LOGGED", "FAILED", "NOT_CONFIGURED"],
            default: "LOGGED"
        },
        provider: {
            type: String,
            default: ""
        },
        providerMessageId: {
            type: String,
            default: ""
        },
        error: {
            type: String,
            default: ""
        },
        sentBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        }
    },
    { timestamps: true }
);

communicationLogSchema.index({ customer: 1, createdAt: -1 });
communicationLogSchema.index({ channel: 1, createdAt: -1 });

const CommunicationLog = mongoose.model("CommunicationLog", communicationLogSchema);

export default CommunicationLog;

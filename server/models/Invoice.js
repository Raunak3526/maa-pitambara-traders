import mongoose from "mongoose";

const invoiceItemSchema = new mongoose.Schema(
    {
        product: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            default: null
        },
        isManual: {
            type: Boolean,
            default: false
        },
        sale: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Sale",
            default: null
        },
        name: {
            type: String,
            required: true,
            trim: true
        },
        unit: {
            type: String,
            default: "piece"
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
        unitPrice: {
            type: Number,
            required: true,
            min: 0
        },
        unitCost: {
            type: Number,
            default: 0,
            min: 0
        },
        lineTotal: {
            type: Number,
            required: true,
            min: 0
        },
        totalCost: {
            type: Number,
            default: 0,
            min: 0
        },
        profit: {
            type: Number,
            default: 0
        }
    },
    { _id: false }
);

const paymentSplitSchema = new mongoose.Schema(
    {
        method: {
            type: String,
            enum: ["CASH", "UPI", "ONLINE", "BANK_TRANSFER", "CARD", "OTHER"],
            required: true
        },
        amount: {
            type: Number,
            required: true,
            min: 0.01
        },
        referenceId: {
            type: String,
            default: "",
            trim: true
        }
    },
    { _id: false }
);

const invoiceSchema = new mongoose.Schema(
    {
        invoiceNumber: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        saleType: {
            type: String,
            enum: ["REGULAR", "QUICK_SALE", "MANUAL_AMOUNT"],
            default: "REGULAR"
        },
        isUnitemized: {
            type: Boolean,
            default: false
        },
        costKnown: {
            type: Boolean,
            default: true
        },
        customer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        customerSnapshot: {
            name: { type: String, default: "Walk-in Customer" },
            phone: { type: String, default: "" },
            address: { type: String, default: "" },
            landmark: { type: String, default: "" }
        },
        shopSnapshot: {
            shopName: { type: String, default: "MAA PITAMBARA TRADERS" },
            shopNameHi: { type: String, default: "माँ पीताम्बरा ट्रेडर्स" },
            address: { type: String, default: "" },
            phone: { type: String, default: "" },
            gstin: { type: String, default: "" },
            logoUrl: { type: String, default: "" },
            upiId: { type: String, default: "" }
        },
        items: {
            type: [invoiceItemSchema],
            required: true,
            validate: [(arr) => arr.length > 0, "At least one item is required"]
        },
        subtotal: {
            type: Number,
            required: true,
            min: 0
        },
        discount: {
            type: Number,
            default: 0,
            min: 0
        },
        finalAmount: {
            type: Number,
            required: true,
            min: 0
        },
        totalCost: {
            type: Number,
            default: 0,
            min: 0
        },
        grossProfit: {
            type: Number,
            default: 0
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
        paymentStatus: {
            type: String,
            enum: ["PAID", "PARTIAL", "UNPAID"],
            default: "PAID"
        },
        initialPaymentBreakdown: {
            type: [paymentSplitSchema],
            default: []
        },
        notes: {
            type: String,
            trim: true,
            default: ""
        },
        idempotencyKey: {
            type: String,
            unique: true,
            sparse: true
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
        },
        invoiceDate: {
            type: Date,
            default: Date.now
        }
    },
    { timestamps: true }
);

invoiceSchema.index({ customer: 1, invoiceDate: -1 });
invoiceSchema.index({ saleType: 1, invoiceDate: -1 });
invoiceSchema.index({ paymentStatus: 1, invoiceDate: -1 });

const Invoice = mongoose.model("Invoice", invoiceSchema);

export default Invoice;

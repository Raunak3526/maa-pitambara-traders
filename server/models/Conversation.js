import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema(
    {
        admin: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        customer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        lastMessage: {
            type: String,
            default: ""
        },

        lastMessageAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

conversationSchema.index(
    { admin: 1, customer: 1 },
    { unique: true }
);

const Conversation = mongoose.model(
    "Conversation",
    conversationSchema
);

export default Conversation;
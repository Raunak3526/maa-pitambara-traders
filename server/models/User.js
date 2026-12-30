import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            unique: true,
            sparse: true,
            lowercase: true,
            trim: true,
            default: undefined
        },

        phone: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },

        address: {
            type: String,
            trim: true,
            default: ""
        },

        landmark: {
            type: String,
            trim: true,
            default: ""
        },

        preferredLanguage: {
            type: String,
            enum: ["en", "hi"],
            default: "en"
        },

        profilePhoto: {
            type: String,
            default: ""
        },

        password: {
            type: String,
            minlength: 6,
            default: null
        },

        isPortalAccount: {
            type: Boolean,
            default: true
        },

        role: {
            type: String,
            enum: ["ADMIN", "CUSTOMER"],
            default: "CUSTOMER"
        },

        adminId: {
            type: String,
            unique: true,
            sparse: true,
            trim: true,
            default: undefined
        },

        adminRole: {
            type: String,
            enum: ["SUPER_ADMIN", "ADMIN", "STAFF"],
            default: undefined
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

const User = mongoose.model("User", userSchema);

export default User;

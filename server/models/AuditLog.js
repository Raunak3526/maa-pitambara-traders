import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
    {
        actor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        actorName: {
            type: String,
            trim: true,
            default: ""
        },
        action: {
            type: String,
            required: true,
            trim: true
        },
        module: {
            type: String,
            trim: true,
            default: "General"
        },
        description: {
            type: String,
            trim: true,
            default: ""
        },
        entityType: {
            type: String,
            required: true,
            trim: true
        },
        entityId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },
        before: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },
        after: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },
        note: {
            type: String,
            trim: true,
            default: ""
        },
        ip: {
            type: String,
            default: ""
        }
    },
    { timestamps: true }
);

auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
auditLogSchema.index({ actor: 1, createdAt: -1 });
auditLogSchema.index({ module: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ createdAt: -1 });

const AuditLog = mongoose.model("AuditLog", auditLogSchema);

export default AuditLog;

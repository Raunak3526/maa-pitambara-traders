import bcrypt from "bcrypt";
import User from "../models/User.js";
import AuditLog from "../models/AuditLog.js";
import Counter from "../models/Counter.js";
import { recordAudit } from "../utils/audit.js";
import { resolveDateRange } from "../utils/money.js";
import {
    escapeRegex,
    isValidEmail,
    isValidIndianPhone,
    normalizeIndianPhone
} from "../utils/validators.js";

const ADMIN_ROLES = ["SUPER_ADMIN", "ADMIN", "STAFF"];

const generateAdminId = async () => {
    const seqDoc = await Counter.findOneAndUpdate(
        { key: "ADMIN_ID" },
        { $inc: { seq: 1 } },
        { new: true, upsert: true }
    );
    const num = seqDoc.seq;
    return `ADM-${String(num).padStart(3, "0")}`;
};

const formatAdmin = (u) => ({
    id: u._id,
    _id: u._id,
    adminId: u.adminId || "ADM-001",
    name: u.name,
    phone: u.phone,
    email: u.email || "",
    adminRole: u.adminRole || "SUPER_ADMIN",
    role: u.role,
    isActive: u.isActive !== false,
    profilePhoto: u.profilePhoto || "",
    preferredLanguage: u.preferredLanguage || "en",
    createdAt: u.createdAt,
    updatedAt: u.updatedAt
});

export const getAdmins = async (req, res) => {
    try {
        const admins = await User.find({ role: "ADMIN" })
            .select("-password")
            .sort({ createdAt: 1 });

        res.json({
            success: true,
            count: admins.length,
            admins: admins.map(formatAdmin)
        });
    } catch (error) {
        console.error("Get admins error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch admin accounts"
        });
    }
};

export const createAdmin = async (req, res) => {
    try {
        const name = String(req.body.name || "").trim();
        const phone = normalizeIndianPhone(req.body.phone);
        const rawEmail = String(req.body.email || "").trim().toLowerCase();
        const password = String(req.body.password || "");
        const adminRole = ADMIN_ROLES.includes(req.body.adminRole)
            ? req.body.adminRole
            : "ADMIN";

        if (!name || !phone || !password) {
            return res.status(400).json({
                success: false,
                message: "Full name, 10-digit mobile number and password are required"
            });
        }
        if (!isValidIndianPhone(phone)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid 10-digit Indian mobile number (6-9)"
            });
        }
        if (rawEmail && !isValidEmail(rawEmail)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address"
            });
        }
        if (password.length < 6) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 6 characters"
            });
        }

        const dupPhone = await User.findOne({ phone });
        if (dupPhone) {
            return res.status(409).json({
                success: false,
                message: "An account with this mobile number already exists"
            });
        }
        if (rawEmail) {
            const dupEmail = await User.findOne({ email: rawEmail });
            if (dupEmail) {
                return res.status(409).json({
                    success: false,
                    message: "This email address is already registered"
                });
            }
        }

        const hashedPassword = await bcrypt.hash(password, 12);
        const adminId = await generateAdminId();

        const admin = await User.create({
            adminId,
            name,
            phone,
            email: rawEmail || undefined,
            password: hashedPassword,
            role: "ADMIN",
            adminRole,
            isPortalAccount: true,
            isActive: true,
            address: "MAA PITAMBARA TRADERS",
            landmark: "Main Market",
            createdBy: req.user._id,
            updatedBy: req.user._id
        });

        await recordAudit({
            actor: req.user._id,
            action: "ADMIN_CREATED",
            module: "Admins",
            description: `Admin created: ${name} (${adminId} · ${adminRole})`,
            entityType: "Admin",
            entityId: admin._id,
            after: { adminId, name, phone, email: rawEmail || "", adminRole },
            req
        });

        res.status(201).json({
            success: true,
            message: "Admin account created successfully",
            admin: formatAdmin(admin)
        });
    } catch (error) {
        console.error("Create admin error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to create admin account"
        });
    }
};

export const updateAdmin = async (req, res) => {
    try {
        const admin = await User.findOne({ _id: req.params.id, role: "ADMIN" });
        if (!admin) {
            return res.status(404).json({
                success: false,
                message: "Admin account not found"
            });
        }

        const name = req.body.name !== undefined ? String(req.body.name).trim() : admin.name;
        const phone =
            req.body.phone !== undefined ? normalizeIndianPhone(req.body.phone) : admin.phone;
        const rawEmail =
            req.body.email !== undefined
                ? String(req.body.email).trim().toLowerCase()
                : admin.email || "";
        const adminRole =
            req.body.adminRole && ADMIN_ROLES.includes(req.body.adminRole)
                ? req.body.adminRole
                : admin.adminRole || "SUPER_ADMIN";
        const newPassword = String(req.body.password || "");

        if (!name || !isValidIndianPhone(phone)) {
            return res.status(400).json({
                success: false,
                message: "Valid full name and 10-digit Indian mobile number are required"
            });
        }
        if (rawEmail && !isValidEmail(rawEmail)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address"
            });
        }
        if (newPassword && newPassword.length < 6) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 6 characters"
            });
        }

        if (phone !== admin.phone) {
            const dup = await User.findOne({ phone, _id: { $ne: admin._id } });
            if (dup) {
                return res.status(409).json({
                    success: false,
                    message: "Another account already uses this mobile number"
                });
            }
        }
        if (rawEmail && rawEmail !== (admin.email || "")) {
            const dupEmail = await User.findOne({ email: rawEmail, _id: { $ne: admin._id } });
            if (dupEmail) {
                return res.status(409).json({
                    success: false,
                    message: "Another account already uses this email address"
                });
            }
        }

        const before = {
            name: admin.name,
            phone: admin.phone,
            email: admin.email || "",
            adminRole: admin.adminRole || "SUPER_ADMIN"
        };

        admin.name = name;
        admin.phone = phone;
        admin.email = rawEmail || undefined;
        admin.adminRole = adminRole;
        if (newPassword) {
            admin.password = await bcrypt.hash(newPassword, 12);
        }
        admin.updatedBy = req.user._id;
        await admin.save();

        await recordAudit({
            actor: req.user._id,
            action: "ADMIN_UPDATED",
            module: "Admins",
            description: `Admin updated: ${name} (${admin.adminId || "ADM"})${
                newPassword ? " · password reset" : ""
            }`,
            entityType: "Admin",
            entityId: admin._id,
            before,
            after: { name, phone, email: rawEmail || "", adminRole },
            req
        });

        res.json({
            success: true,
            message: "Admin account updated successfully",
            admin: formatAdmin(admin)
        });
    } catch (error) {
        console.error("Update admin error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to update admin account"
        });
    }
};

export const toggleAdminStatus = async (req, res) => {
    try {
        const admin = await User.findOne({ _id: req.params.id, role: "ADMIN" });
        if (!admin) {
            return res.status(404).json({
                success: false,
                message: "Admin account not found"
            });
        }

        const nextStatus = Boolean(req.body.isActive);
        if (!nextStatus && String(admin._id) === String(req.user._id)) {
            return res.status(400).json({
                success: false,
                message: "You cannot deactivate your own account"
            });
        }

        if (!nextStatus && (admin.adminRole || "SUPER_ADMIN") === "SUPER_ADMIN") {
            const activeSupers = await User.countDocuments({
                role: "ADMIN",
                isActive: true,
                $or: [{ adminRole: "SUPER_ADMIN" }, { adminRole: { $exists: false } }]
            });
            if (activeSupers <= 1) {
                return res.status(400).json({
                    success: false,
                    message: "At least one active Super Admin must remain"
                });
            }
        }

        admin.isActive = nextStatus;
        admin.updatedBy = req.user._id;
        await admin.save();

        await recordAudit({
            actor: req.user._id,
            action: nextStatus ? "ADMIN_ACTIVATED" : "ADMIN_DEACTIVATED",
            module: "Admins",
            description: `Admin ${nextStatus ? "activated" : "deactivated"}: ${admin.name}`,
            entityType: "Admin",
            entityId: admin._id,
            after: { name: admin.name, isActive: nextStatus },
            req
        });

        res.json({
            success: true,
            message: `Admin account ${nextStatus ? "activated" : "deactivated"}`,
            admin: formatAdmin(admin)
        });
    } catch (error) {
        console.error("Toggle admin status error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to update admin status"
        });
    }
};

export const getActivityLogs = async (req, res) => {
    try {
        const {
            adminId,
            action,
            module,
            startDate,
            endDate,
            search,
            limit = 200
        } = req.query;

        const filter = {};
        if (adminId) filter.actor = adminId;
        if (action) filter.action = action;
        if (module) filter.module = module;
        if (startDate || endDate) {
            const range = resolveDateRange("custom", startDate, endDate);
            filter.createdAt = { $gte: range.start, $lte: range.end };
        }
        if (search && search.trim()) {
            const re = new RegExp(escapeRegex(search.trim()), "i");
            filter.$or = [
                { actorName: re },
                { action: re },
                { module: re },
                { description: re },
                { note: re }
            ];
        }

        const safeLimit = Math.min(500, Math.max(10, Number(limit) || 200));

        const [logs, admins, distinctActions, distinctModules] = await Promise.all([
            AuditLog.find(filter)
                .populate("actor", "name adminId role adminRole")
                .sort({ createdAt: -1 })
                .limit(safeLimit),
            User.find({ role: "ADMIN" }).select("_id name adminId").sort({ name: 1 }),
            AuditLog.distinct("action"),
            AuditLog.distinct("module")
        ]);

        res.json({
            success: true,
            count: logs.length,
            logs: logs.map((l) => ({
                _id: l._id,
                actor: l.actor
                    ? {
                          _id: l.actor._id,
                          name: l.actor.name,
                          adminId: l.actor.adminId || "ADM-001",
                          role: l.actor.role
                      }
                    : null,
                actorName: l.actor?.name || l.actorName || "System",
                action: l.action,
                module: l.module || l.entityType || "General",
                description: l.description || l.note || l.action,
                entityType: l.entityType,
                createdAt: l.createdAt
            })),
            filters: {
                admins,
                actions: distinctActions.sort(),
                modules: distinctModules.filter(Boolean).sort()
            }
        });
    } catch (error) {
        console.error("Get activity logs error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch activity logs"
        });
    }
};

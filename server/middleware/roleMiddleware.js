const adminOnly = (req, res, next) => {
    if (!req.user || req.user.role !== "ADMIN") {
        return res.status(403).json({
            success: false,
            message: "Admin access required"
        });
    }

    next();
};

export const superAdminOnly = (req, res, next) => {
    if (!req.user || req.user.role !== "ADMIN") {
        return res.status(403).json({
            success: false,
            message: "Admin access required"
        });
    }
    const effectiveRole = req.user.adminRole || "SUPER_ADMIN";
    if (effectiveRole !== "SUPER_ADMIN") {
        return res.status(403).json({
            success: false,
            message: "Super Admin permission required for this action"
        });
    }
    next();
};

export const canManageInventory = (req, res, next) => {
    if (!req.user || req.user.role !== "ADMIN") {
        return res.status(403).json({
            success: false,
            message: "Admin access required"
        });
    }
    const effectiveRole = req.user.adminRole || "SUPER_ADMIN";
    if (!["SUPER_ADMIN", "ADMIN", "STAFF"].includes(effectiveRole)) {
        return res.status(403).json({
            success: false,
            message: "Insufficient permission"
        });
    }
    next();
};

export default adminOnly;

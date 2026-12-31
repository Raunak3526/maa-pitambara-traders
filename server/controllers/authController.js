import bcrypt from "bcrypt";
import User from "../models/User.js";
import generateToken from "../utils/generateToken.js";
import { recordAudit } from "../utils/audit.js";
import {
    isValidEmail,
    isValidIndianPhone,
    normalizeIndianPhone
} from "../utils/validators.js";

const cookieOptions = () => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax"
});

const setTokenCookie = (res, token) => {
    res.cookie("token", token, {
        ...cookieOptions(),
        maxAge: 7 * 24 * 60 * 60 * 1000
    });
};

const formatUserPayload = (user) => ({
    id: user._id,
    name: user.name,
    email: user.email || "",
    phone: user.phone,
    address: user.address || "",
    landmark: user.landmark || "",
    preferredLanguage: user.preferredLanguage || "en",
    profilePhoto: user.profilePhoto || "",
    role: user.role,
    adminId: user.adminId || (user.role === "ADMIN" ? "ADM-001" : undefined),
    adminRole: user.adminRole || (user.role === "ADMIN" ? "SUPER_ADMIN" : undefined),
    isActive: user.isActive !== false,
    isPortalAccount: user.isPortalAccount !== false,
    createdAt: user.createdAt || null
});

export const register = async (req, res) => {
    try {
        const name = req.body.name?.trim();
        const email = req.body.email?.trim().toLowerCase();
        const phone = normalizeIndianPhone(req.body.phone);
        const password = req.body.password;
        const address = req.body.address?.trim();
        const landmark = req.body.landmark?.trim();
        const preferredLanguage = req.body.preferredLanguage === "hi" ? "hi" : "en";

        if (!name || !email || !phone || !address || !landmark || !password) {
            return res.status(400).json({
                success: false,
                message:
                    "Name, email, mobile number, complete address, landmark and password are required"
            });
        }

        if (!isValidEmail(email)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address"
            });
        }

        if (!isValidIndianPhone(phone)) {
            return res.status(400).json({
                success: false,
                message:
                    "Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9"
            });
        }

        if (String(password).length < 6) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 6 characters"
            });
        }

        const existingByPhone = await User.findOne({ phone });
        if (existingByPhone) {
            return res.status(409).json({
                success: false,
                message: "A customer with this mobile number already exists"
            });
        }

        const existingByEmail = await User.findOne({ email });
        if (existingByEmail) {
            return res.status(409).json({
                success: false,
                message: "Email is already registered"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const user = await User.create({
            name,
            email,
            phone,
            password: hashedPassword,
            address,
            landmark,
            preferredLanguage,
            isPortalAccount: true,
            role: "CUSTOMER"
        });

        const token = generateToken(user._id);
        setTokenCookie(res, token);

        res.status(201).json({
            success: true,
            message: "Registration successful",
            user: formatUserPayload(user)
        });
    } catch (error) {
        console.error("Register error:", error);

        if (error.code === 11000) {
            const field = error.keyPattern?.phone ? "mobile number" : "email";
            return res.status(409).json({
                success: false,
                message: `This ${field} is already registered`
            });
        }

        if (error.name === "ValidationError") {
            const firstMessage = Object.values(error.errors)[0]?.message;
            return res.status(400).json({
                success: false,
                message: firstMessage || "Invalid registration details"
            });
        }

        res.status(500).json({
            success: false,
            message: "Registration failed"
        });
    }
};

export const login = async (req, res) => {
    try {
        const identifier = req.body.email?.trim().toLowerCase();
        const password = req.body.password;

        if (!identifier || !password) {
            return res.status(400).json({
                success: false,
                message: "Email/mobile and password are required"
            });
        }

        const maybePhone = normalizeIndianPhone(identifier);
        const query = isValidIndianPhone(maybePhone)
            ? { phone: maybePhone }
            : { email: identifier };

        const user = await User.findOne(query);

        if (!user || !user.password) {
            return res.status(401).json({
                success: false,
                message: "Invalid credentials"
            });
        }

        const passwordMatch = await bcrypt.compare(password, user.password);

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid credentials"
            });
        }

        if (!user.isActive) {
            return res.status(403).json({
                success: false,
                message: "Account is inactive"
            });
        }

        const token = generateToken(user._id);
        setTokenCookie(res, token);

        res.json({
            success: true,
            message: "Login successful",
            user: formatUserPayload(user)
        });
    } catch (error) {
        console.error("Login error:", error);

        res.status(500).json({
            success: false,
            message: "Login failed"
        });
    }
};

export const logout = (req, res) => {
    res.cookie("token", "", {
        ...cookieOptions(),
        expires: new Date(0)
    });

    res.json({
        success: true,
        message: "Logout successful"
    });
};

export const getMe = async (req, res) => {
    res.json({
        success: true,
        user: formatUserPayload(req.user)
    });
};

export const updateLanguagePreference = async (req, res) => {
    try {
        const lang = req.body.language === "hi" ? "hi" : req.body.language === "en" ? "en" : null;
        if (!lang) {
            return res.status(400).json({
                success: false,
                message: "Language must be 'en' or 'hi'"
            });
        }

        const user = await User.findByIdAndUpdate(
            req.user._id,
            { preferredLanguage: lang },
            { new: true }
        ).select("-password");

        res.json({
            success: true,
            preferredLanguage: user.preferredLanguage,
            user: formatUserPayload(user)
        });
    } catch (error) {
        console.error("Update language error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to save language preference"
        });
    }
};

export const updateMyProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user || !user.isActive) {
            return res.status(404).json({
                success: false,
                message: "Account not found"
            });
        }

        const name = req.body.name !== undefined ? String(req.body.name).trim() : user.name;
        const phone =
            req.body.phone !== undefined ? normalizeIndianPhone(req.body.phone) : user.phone;
        const rawEmail =
            req.body.email !== undefined
                ? String(req.body.email).trim().toLowerCase()
                : user.email || "";
        const address =
            req.body.address !== undefined ? String(req.body.address).trim() : user.address;
        const landmark =
            req.body.landmark !== undefined ? String(req.body.landmark).trim() : user.landmark;
        const profilePhoto =
            req.body.profilePhoto !== undefined ? String(req.body.profilePhoto) : user.profilePhoto;
        const currentPassword = req.body.currentPassword || "";

        if (!name) {
            return res.status(400).json({
                success: false,
                message: "Full name is required"
            });
        }

        if (!isValidIndianPhone(phone)) {
            return res.status(400).json({
                success: false,
                message:
                    "Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9"
            });
        }

        if (rawEmail && !isValidEmail(rawEmail)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address"
            });
        }

        if (user.role === "CUSTOMER" && (!address || !landmark)) {
            return res.status(400).json({
                success: false,
                message: "Complete address and landmark are required"
            });
        }

        if (profilePhoto && profilePhoto.length > 1_000_000) {
            return res.status(400).json({
                success: false,
                message: "Profile photo is too large (max ~512 KB)"
            });
        }

        if (
            profilePhoto &&
            !profilePhoto.startsWith("data:image/") &&
            !profilePhoto.startsWith("http://") &&
            !profilePhoto.startsWith("https://")
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid profile photo format"
            });
        }

        // Security check: require current password when changing registered mobile number
        // (secure fallback workflow when an SMS OTP service is not configured).
        if (phone !== user.phone) {
            if (!user.password) {
                return res.status(400).json({
                    success: false,
                    message: "Please contact shop admin to change mobile number for this account"
                });
            }
            if (!currentPassword) {
                return res.status(400).json({
                    success: false,
                    message: "Current password is required to verify mobile number change"
                });
            }
            const ok = await bcrypt.compare(currentPassword, user.password);
            if (!ok) {
                return res.status(401).json({
                    success: false,
                    message: "Current password is incorrect"
                });
            }

            const existingPhone = await User.findOne({ phone, _id: { $ne: user._id } });
            if (existingPhone) {
                return res.status(409).json({
                    success: false,
                    message: "This mobile number is already registered with another account"
                });
            }
        }

        if (rawEmail && rawEmail !== (user.email || "")) {
            const existingEmail = await User.findOne({
                email: rawEmail,
                _id: { $ne: user._id }
            });
            if (existingEmail) {
                return res.status(409).json({
                    success: false,
                    message: "This email address is already registered"
                });
            }
        }

        const changedFields = [];
        if (name !== user.name) changedFields.push("name");
        if (phone !== user.phone) changedFields.push("phone");
        if ((rawEmail || "") !== (user.email || "")) changedFields.push("email");
        if (address !== (user.address || "")) changedFields.push("address");
        if (landmark !== (user.landmark || "")) changedFields.push("landmark");
        if (profilePhoto !== (user.profilePhoto || "")) changedFields.push("profilePhoto");

        const before = {
            name: user.name,
            phone: user.phone,
            email: user.email || "",
            address: user.address || "",
            landmark: user.landmark || ""
        };

        user.name = name;
        user.phone = phone;
        user.email = rawEmail || undefined;
        user.address = address;
        user.landmark = landmark;
        user.profilePhoto = profilePhoto;
        user.updatedBy = user._id;

        await user.save();

        await recordAudit({
            actor: user._id,
            actorName: user.name,
            action: user.role === "ADMIN" ? "ADMIN_PROFILE_UPDATED" : "CUSTOMER_PROFILE_UPDATED",
            module: user.role === "ADMIN" ? "Admins" : "Customers",
            description: `${user.role === "ADMIN" ? "Admin" : "Customer"} updated profile: ${user.name}${
                changedFields.length ? ` (${changedFields.join(", ")})` : ""
            }`,
            entityType: "User",
            entityId: user._id,
            before,
            after: {
                name: user.name,
                phone: user.phone,
                email: user.email || "",
                address: user.address || "",
                landmark: user.landmark || "",
                updatedFields: changedFields
            },
            req
        });

        res.json({
            success: true,
            message: "Profile updated successfully",
            user: formatUserPayload(user)
        });
    } catch (error) {
        console.error("Update profile error:", error);
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "Duplicate mobile number or email"
            });
        }
        res.status(500).json({
            success: false,
            message: "Failed to update profile"
        });
    }
};

export const changeMyPassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) {
            return res.status(400).json({
                success: false,
                message: "Current password and new password are required"
            });
        }
        if (String(newPassword).length < 6) {
            return res.status(400).json({
                success: false,
                message: "New password must be at least 6 characters"
            });
        }

        const user = await User.findById(req.user._id);
        if (!user || !user.password) {
            return res.status(400).json({
                success: false,
                message: "Password change is unavailable for this account"
            });
        }

        const isMatch = await bcrypt.compare(currentPassword, user.password);
        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: "Current password is incorrect"
            });
        }

        user.password = await bcrypt.hash(newPassword, 12);
        user.updatedBy = user._id;
        await user.save();

        await recordAudit({
            actor: user._id,
            actorName: user.name,
            action: "PASSWORD_CHANGED",
            module: user.role === "ADMIN" ? "Admins" : "Customers",
            description: `${user.name} changed their account password`,
            entityType: "User",
            entityId: user._id,
            req
        });

        res.json({
            success: true,
            message: "Password changed successfully"
        });
    } catch (error) {
        console.error("Change password error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to change password"
        });
    }
};

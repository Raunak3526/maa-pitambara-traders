import bcrypt from "bcrypt";
import dotenv from "dotenv";
import mongoose from "mongoose";
import connectDB from "./config/db.js";
import User from "./models/User.js";
import { getOrCreateShopSettings } from "./models/ShopSettings.js";

dotenv.config();

const seedAdmin = async () => {
    try {
        await connectDB();

        const name = (process.env.ADMIN_NAME || "Shop Admin").trim();
        const email = (process.env.ADMIN_EMAIL || "admin@maapitambaratraders.com")
            .trim()
            .toLowerCase();
        const phone = (process.env.ADMIN_PHONE || "9999999999").trim();
        const password = process.env.ADMIN_PASSWORD;

if (!password) {
    throw new Error("ADMIN_PASSWORD is required in environment variables");
}

        const existing = await User.findOne({ $or: [{ email }, { phone }] });

        if (existing) {
            let changed = false;
            if (existing.role !== "ADMIN") {
                existing.role = "ADMIN";
                changed = true;
            }
            if (!existing.adminId) {
                existing.adminId = "ADM-001";
                changed = true;
            }
            if (!existing.adminRole) {
                existing.adminRole = "SUPER_ADMIN";
                changed = true;
            }
            if (changed) {
                await existing.save();
                console.log(`Updated existing admin (${existing.email}) with ADMIN role / ADM-001.`);
            } else {
                console.log(`Admin already exists: ${existing.email}`);
            }
        } else {
            const hashedPassword = await bcrypt.hash(password, 12);
            await User.create({
                adminId: "ADM-001",
                adminRole: "SUPER_ADMIN",
                name,
                email,
                phone,
                password: hashedPassword,
                address: "MAA PITAMBARA TRADERS",
                landmark: "Main Market",
                role: "ADMIN",
                isPortalAccount: true,
                isActive: true
            });
            console.log(`Admin created successfully: ${email}`);
        }

        await getOrCreateShopSettings();
        console.log("Shop settings verified for MAA PITAMBARA TRADERS.");
    } catch (error) {
        console.error("Seed admin failed:", error);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

seedAdmin();

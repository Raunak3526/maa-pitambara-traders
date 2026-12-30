import express from "express";
import {
    register,
    login,
    logout,
    getMe,
    updateLanguagePreference,
    updateMyProfile,
    changeMyPassword
} from "../controllers/authController.js";
import protect from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.post("/logout", logout);
router.get("/me", protect, getMe);
router.patch("/language", protect, updateLanguagePreference);
router.put("/profile", protect, updateMyProfile);
router.put("/change-password", protect, changeMyPassword);

export default router;

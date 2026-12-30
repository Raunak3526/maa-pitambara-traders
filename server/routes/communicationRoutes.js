import express from "express";
import {
    getIntegrationStatus,
    sendSms,
    logWhatsAppShare,
    getCommunicationLogs
} from "../controllers/communicationController.js";
import protect from "../middleware/authMiddleware.js";
import adminOnly from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get("/status", protect, adminOnly, getIntegrationStatus);
router.get("/logs", protect, adminOnly, getCommunicationLogs);
router.post("/sms", protect, adminOnly, sendSms);
router.post("/whatsapp", protect, adminOnly, logWhatsAppShare);

export default router;

import express from "express";

import {
    getAdminConversations,
    getOrCreateCustomerConversation,
    getMyConversation,
    getMessages,
    sendMessage,
    markMessagesAsRead
} from "../controllers/chatController.js";

import protect from "../middleware/authMiddleware.js";
import adminOnly from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get("/admin", protect, adminOnly, getAdminConversations);

router.post(
    "/admin/conversation",
    protect,
    adminOnly,
    getOrCreateCustomerConversation
);

router.get("/my-conversation", protect, getMyConversation);

router.get("/:conversationId/messages", protect, getMessages);

router.post("/messages", protect, sendMessage);

router.patch(
    "/:conversationId/read",
    protect,
    markMessagesAsRead
);

export default router;
import express from "express";

import {
    createNotification,
    getSentNotifications,
    getMyNotifications,
    getUnreadNotificationCount,
    markNotificationAsRead
} from "../controllers/notificationController.js";

import protect from "../middleware/authMiddleware.js";
import adminOnly from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get(
    "/",
    protect,
    adminOnly,
    getSentNotifications
);

router.post(
    "/",
    protect,
    adminOnly,
    createNotification
);

router.get(
    "/my-notifications",
    protect,
    getMyNotifications
);

router.get(
    "/unread-count",
    protect,
    getUnreadNotificationCount
);

router.patch(
    "/:id/read",
    protect,
    markNotificationAsRead
);

export default router;
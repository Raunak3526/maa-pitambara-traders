import Notification from "../models/Notification.js";
import User from "../models/User.js";

export const createNotification = async (req, res) => {
    try {
        const {
            customerId,
            type,
            title,
            message,
            relatedSale
        } = req.body;

        if (!customerId || !title || !message) {
            return res.status(400).json({
                success: false,
                message: "Customer, title and message are required"
            });
        }

        const customer = await User.findOne({
            _id: customerId,
            role: "CUSTOMER",
            isActive: true
        });

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        const notification = await Notification.create({
            recipient: customerId,
            sender: req.user._id,
            type: type || "GENERAL",
            title,
            message,
            relatedSale: relatedSale || null
        });

        const populatedNotification =
            await Notification.findById(notification._id)
                .populate("recipient", "name email phone")
                .populate("sender", "name email role")
                .populate(
                    "relatedSale",
                    "totalAmount paidAmount remainingAmount"
                );

        res.status(201).json({
            success: true,
            message: "Notification sent successfully",
            notification: populatedNotification
        });
    } catch (error) {
        console.error("Create notification error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to send notification"
        });
    }
};

export const getSentNotifications = async (req, res) => {
    try {
        const notifications = await Notification.find({
            sender: req.user._id
        })
            .populate("recipient", "name email phone")
            .populate(
                "relatedSale",
                "totalAmount paidAmount remainingAmount"
            )
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            count: notifications.length,
            notifications
        });
    } catch (error) {
        console.error("Get sent notifications error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch notifications"
        });
    }
};

export const getMyNotifications = async (req, res) => {
    try {
        const notifications = await Notification.find({
            recipient: req.user._id
        })
            .populate("sender", "name email role")
            .populate(
                "relatedSale",
                "totalAmount paidAmount remainingAmount"
            )
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            count: notifications.length,
            notifications
        });
    } catch (error) {
        console.error("Get my notifications error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch notifications"
        });
    }
};

export const getUnreadNotificationCount = async (req, res) => {
    try {
        const count = await Notification.countDocuments({
            recipient: req.user._id,
            read: false
        });

        res.json({
            success: true,
            unreadCount: count
        });
    } catch (error) {
        console.error("Get unread notification count error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch unread notification count"
        });
    }
};

export const markNotificationAsRead = async (req, res) => {
    try {
        const notification = await Notification.findOne({
            _id: req.params.id,
            recipient: req.user._id
        });

        if (!notification) {
            return res.status(404).json({
                success: false,
                message: "Notification not found"
            });
        }

        notification.read = true;

        await notification.save();

        res.json({
            success: true,
            message: "Notification marked as read",
            notification
        });
    } catch (error) {
        console.error("Mark notification read error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to mark notification as read"
        });
    }
};
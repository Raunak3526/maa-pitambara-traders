import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import User from "../models/User.js";

export const getAdminConversations = async (req, res) => {
    try {
        const conversations = await Conversation.find({
            admin: req.user._id
        })
            .populate("customer", "name email phone")
            .sort({ lastMessageAt: -1, updatedAt: -1 });

        const unreadCounts = await Message.aggregate([
            {
                $match: {
                    conversation: {
                        $in: conversations.map((c) => c._id)
                    },
                    sender: { $ne: req.user._id },
                    read: false
                }
            },
            {
                $group: {
                    _id: "$conversation",
                    count: { $sum: 1 }
                }
            }
        ]);

        const unreadMap = new Map(
            unreadCounts.map((item) => [item._id.toString(), item.count])
        );

        const data = conversations.map((conv) => ({
            ...conv.toObject(),
            unreadCount: unreadMap.get(conv._id.toString()) || 0
        }));

        res.json({
            success: true,
            count: data.length,
            conversations: data
        });
    } catch (error) {
        console.error("Get admin conversations error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch conversations"
        });
    }
};

export const getOrCreateCustomerConversation = async (req, res) => {
    try {
        const { customerId } = req.body;

        if (!customerId) {
            return res.status(400).json({
                success: false,
                message: "Customer ID is required"
            });
        }

        const customer = await User.findOne({
            _id: customerId,
            role: "CUSTOMER",
            isActive: true
        }).select("name email phone");

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer not found"
            });
        }

        let conversation = await Conversation.findOne({
            admin: req.user._id,
            customer: customer._id
        })
            .populate("admin", "name email")
            .populate("customer", "name email phone");

        if (!conversation) {
            conversation = await Conversation.create({
                admin: req.user._id,
                customer: customer._id
            });

            conversation = await Conversation.findById(conversation._id)
                .populate("admin", "name email")
                .populate("customer", "name email phone");
        }

        res.json({
            success: true,
            conversation
        });
    } catch (error) {
        console.error("Get or create customer conversation error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to open conversation"
        });
    }
};

export const getMyConversation = async (req, res) => {
    try {
        const admin = await User.findOne({
            role: "ADMIN",
            isActive: true
        });

        if (!admin) {
            return res.status(404).json({
                success: false,
                message: "Admin not found"
            });
        }

        let conversation = await Conversation.findOne({
            admin: admin._id,
            customer: req.user._id
        })
            .populate("admin", "name email")
            .populate("customer", "name email phone");

        if (!conversation) {
            conversation = await Conversation.create({
                admin: admin._id,
                customer: req.user._id
            });

            conversation = await Conversation.findById(conversation._id)
                .populate("admin", "name email")
                .populate("customer", "name email phone");
        }

        res.json({
            success: true,
            conversation
        });
    } catch (error) {
        console.error("Get my conversation error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch conversation"
        });
    }
};

export const getMessages = async (req, res) => {
    try {
        const conversation = await Conversation.findById(
            req.params.conversationId
        );

        if (!conversation) {
            return res.status(404).json({
                success: false,
                message: "Conversation not found"
            });
        }

        const isParticipant =
            conversation.admin.toString() === req.user._id.toString() ||
            conversation.customer.toString() === req.user._id.toString();

        if (!isParticipant) {
            return res.status(403).json({
                success: false,
                message: "Access denied"
            });
        }

        const messages = await Message.find({
            conversation: conversation._id
        })
            .populate("sender", "name email role")
            .sort({ createdAt: 1 });

        res.json({
            success: true,
            count: messages.length,
            messages
        });
    } catch (error) {
        console.error("Get messages error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch messages"
        });
    }
};

export const sendMessage = async (req, res) => {
    try {
        const { conversationId, message } = req.body;

        if (!conversationId || !message) {
            return res.status(400).json({
                success: false,
                message: "Conversation and message are required"
            });
        }

        const conversation = await Conversation.findById(conversationId);

        if (!conversation) {
            return res.status(404).json({
                success: false,
                message: "Conversation not found"
            });
        }

        const isParticipant =
            conversation.admin.toString() === req.user._id.toString() ||
            conversation.customer.toString() === req.user._id.toString();

        if (!isParticipant) {
            return res.status(403).json({
                success: false,
                message: "Access denied"
            });
        }

        const newMessage = await Message.create({
            conversation: conversationId,
            sender: req.user._id,
            message: message.trim()
        });

        conversation.lastMessage = message.trim();
        conversation.lastMessageAt = new Date();

        await conversation.save();

        const populatedMessage = await Message.findById(newMessage._id)
            .populate("sender", "name email role");

        res.status(201).json({
            success: true,
            message: "Message sent successfully",
            data: populatedMessage
        });
    } catch (error) {
        console.error("Send message error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to send message"
        });
    }
};

export const markMessagesAsRead = async (req, res) => {
    try {
        const conversation = await Conversation.findById(
            req.params.conversationId
        );

        if (!conversation) {
            return res.status(404).json({
                success: false,
                message: "Conversation not found"
            });
        }

        const isParticipant =
            conversation.admin.toString() === req.user._id.toString() ||
            conversation.customer.toString() === req.user._id.toString();

        if (!isParticipant) {
            return res.status(403).json({
                success: false,
                message: "Access denied"
            });
        }

        await Message.updateMany(
            {
                conversation: conversation._id,
                sender: { $ne: req.user._id },
                read: false
            },
            {
                $set: { read: true }
            }
        );

        res.json({
            success: true,
            message: "Messages marked as read"
        });
    } catch (error) {
        console.error("Mark messages read error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to mark messages as read"
        });
    }
};
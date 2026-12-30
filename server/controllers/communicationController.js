import CommunicationLog from "../models/CommunicationLog.js";
import User from "../models/User.js";
import { normalizeIndianPhone, isValidIndianPhone } from "../utils/validators.js";
import { recordAudit } from "../utils/audit.js";

const getSmsStatus = () => {
    const provider = (process.env.SMS_PROVIDER || "").toLowerCase();
    if (provider === "fast2sms" && process.env.FAST2SMS_API_KEY) {
        return { configured: true, provider: "fast2sms" };
    }
    if (provider === "msg91" && process.env.MSG91_AUTH_KEY) {
        return { configured: true, provider: "msg91" };
    }
    if (
        provider === "twilio" &&
        process.env.TWILIO_ACCOUNT_SID &&
        process.env.TWILIO_AUTH_TOKEN &&
        process.env.TWILIO_PHONE_NUMBER
    ) {
        return { configured: true, provider: "twilio" };
    }
    return { configured: false, provider: provider || "none" };
};

const getWhatsAppStatus = () => {
    const configured = Boolean(
        process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
    );
    return {
        configured,
        provider: configured ? "meta_cloud_api" : "client_share"
    };
};

export const getIntegrationStatus = async (req, res) => {
    res.json({
        success: true,
        sms: getSmsStatus(),
        whatsapp: getWhatsAppStatus()
    });
};

export const sendSms = async (req, res) => {
    try {
        const {
            customerId,
            phone: rawPhone,
            messageType = "PAYMENT_REMINDER",
            language = "en",
            subject = "",
            message,
            relatedInvoice = null
        } = req.body;

        if (!message?.trim()) {
            return res.status(400).json({
                success: false,
                message: "Message text is required"
            });
        }

        let phone = normalizeIndianPhone(rawPhone);
        let customer = null;
        if (customerId) {
            customer = await User.findById(customerId).select("name phone");
            if (!phone && customer?.phone) phone = normalizeIndianPhone(customer.phone);
        }

        if (!isValidIndianPhone(phone)) {
            return res.status(400).json({
                success: false,
                message: "A valid 10-digit Indian mobile number is required"
            });
        }

        const smsConfig = getSmsStatus();
        let status = "NOT_CONFIGURED";
        let providerMessageId = "";
        let errorText = "";

        if (smsConfig.configured) {
            try {
                if (smsConfig.provider === "fast2sms") {
                    const resp = await fetch("https://www.fast2sms.com/dev/bulkV2", {
                        method: "POST",
                        headers: {
                            authorization: process.env.FAST2SMS_API_KEY,
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            route: "q",
                            message: message.trim(),
                            language: language === "hi" ? "unicode" : "english",
                            flash: 0,
                            numbers: phone
                        })
                    });
                    const data = await resp.json();
                    if (resp.ok && data.return) {
                        status = "SENT";
                        providerMessageId = data.request_id || "";
                    } else {
                        status = "FAILED";
                        errorText = data.message?.[0] || "Fast2SMS error";
                    }
                } else if (smsConfig.provider === "msg91") {
                    const resp = await fetch("https://control.msg91.com/api/v5/flow/", {
                        method: "POST",
                        headers: {
                            authkey: process.env.MSG91_AUTH_KEY,
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            sender: process.env.MSG91_SENDER_ID || "MPTTRD",
                            route: "4",
                            country: "91",
                            sms: [{ message: message.trim(), to: [phone] }]
                        })
                    });
                    const data = await resp.json();
                    if (resp.ok) {
                        status = "SENT";
                        providerMessageId = data.message || "";
                    } else {
                        status = "FAILED";
                        errorText = data.message || "MSG91 error";
                    }
                } else if (smsConfig.provider === "twilio") {
                    const sid = process.env.TWILIO_ACCOUNT_SID;
                    const token = process.env.TWILIO_AUTH_TOKEN;
                    const authHeader = Buffer.from(`${sid}:${token}`).toString("base64");
                    const form = new URLSearchParams({
                        To: `+91${phone}`,
                        From: process.env.TWILIO_PHONE_NUMBER,
                        Body: message.trim()
                    });
                    const resp = await fetch(
                        `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
                        {
                            method: "POST",
                            headers: {
                                Authorization: `Basic ${authHeader}`,
                                "Content-Type": "application/x-www-form-urlencoded"
                            },
                            body: form.toString()
                        }
                    );
                    const data = await resp.json();
                    if (resp.ok) {
                        status = "SENT";
                        providerMessageId = data.sid || "";
                    } else {
                        status = "FAILED";
                        errorText = data.message || "Twilio error";
                    }
                }
            } catch (providerErr) {
                status = "FAILED";
                errorText = providerErr.message;
            }
        } else {
            errorText =
                "SMS provider credentials are not configured on the server (.env). Message logged for manual follow-up.";
        }

        const log = await CommunicationLog.create({
            customer: customer?._id || null,
            channel: "SMS",
            messageType,
            language: language === "hi" ? "hi" : "en",
            recipientPhone: phone,
            subject,
            message: message.trim(),
            relatedInvoice: relatedInvoice || null,
            status,
            provider: smsConfig.provider,
            providerMessageId,
            error: errorText,
            sentBy: req.user._id
        });

        await recordAudit({
            actor: req.user._id,
            action: "SMS_INITIATED",
            module: "Communication",
            description: `SMS ${status} to ${customer?.name || phone} (${messageType})`,
            entityType: "Communication",
            entityId: log._id,
            after: { phone, messageType, status },
            req
        });

        res.status(status === "SENT" ? 201 : 200).json({
            success: status === "SENT",
            status,
            configured: smsConfig.configured,
            message:
                status === "SENT"
                    ? "SMS sent successfully"
                    : errorText || "SMS could not be sent",
            log
        });
    } catch (error) {
        console.error("Send SMS error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to process SMS request"
        });
    }
};

export const logWhatsAppShare = async (req, res) => {
    try {
        const {
            customerId,
            phone: rawPhone,
            messageType = "INVOICE",
            language = "en",
            subject = "",
            message,
            relatedInvoice = null,
            useCloudApi = false
        } = req.body;

        if (!message?.trim()) {
            return res.status(400).json({
                success: false,
                message: "Message text is required"
            });
        }

        let phone = normalizeIndianPhone(rawPhone);
        let customer = null;
        if (customerId) {
            customer = await User.findById(customerId).select("name phone");
            if (!phone && customer?.phone) phone = normalizeIndianPhone(customer.phone);
        }

        const waConfig = getWhatsAppStatus();
        let status = "SHARED";
        let providerMessageId = "";
        let errorText = "";

        if (useCloudApi && waConfig.configured && isValidIndianPhone(phone)) {
            try {
                const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
                const resp = await fetch(
                    `https://graph.facebook.com/v20.0/${phoneNumberId}/messages`,
                    {
                        method: "POST",
                        headers: {
                            Authorization: `Bearer ${process.env.WHATSAPP_CLOUD_TOKEN}`,
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            messaging_product: "whatsapp",
                            to: `91${phone}`,
                            type: "text",
                            text: { body: message.trim() }
                        })
                    }
                );
                const data = await resp.json();
                if (resp.ok) {
                    status = "SENT";
                    providerMessageId = data.messages?.[0]?.id || "";
                } else {
                    status = "FAILED";
                    errorText = data.error?.message || "WhatsApp Cloud API error";
                }
            } catch (apiErr) {
                status = "FAILED";
                errorText = apiErr.message;
            }
        }

        const log = await CommunicationLog.create({
            customer: customer?._id || null,
            channel: "WHATSAPP",
            messageType,
            language: language === "hi" ? "hi" : "en",
            recipientPhone: phone,
            subject,
            message: message.trim(),
            relatedInvoice: relatedInvoice || null,
            status,
            provider: waConfig.provider,
            providerMessageId,
            error: errorText,
            sentBy: req.user._id
        });

        await recordAudit({
            actor: req.user._id,
            action: messageType === "INVOICE" ? "INVOICE_SHARED_WHATSAPP" : "WHATSAPP_INITIATED",
            module: "Communication",
            description: `WhatsApp ${messageType.toLowerCase()} ${status} to ${customer?.name || phone}`,
            entityType: "Communication",
            entityId: log._id,
            after: { phone, messageType, status, relatedInvoice },
            req
        });

        res.status(201).json({
            success: status !== "FAILED",
            status,
            configured: waConfig.configured,
            log,
            message:
                status === "SENT"
                    ? "WhatsApp message sent via Cloud API"
                    : status === "SHARED"
                      ? "WhatsApp share logged"
                      : errorText
        });
    } catch (error) {
        console.error("Log WhatsApp share error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to log WhatsApp share"
        });
    }
};

export const getCommunicationLogs = async (req, res) => {
    try {
        const { channel, customerId } = req.query;
        const filter = {};
        if (channel && ["IN_APP", "WHATSAPP", "SMS"].includes(channel)) {
            filter.channel = channel;
        }
        if (customerId) {
            filter.customer = customerId;
        }

        const logs = await CommunicationLog.find(filter)
            .populate("customer", "name phone")
            .populate("relatedInvoice", "invoiceNumber finalAmount")
            .populate("sentBy", "name")
            .sort({ createdAt: -1 })
            .limit(200);

        res.json({
            success: true,
            count: logs.length,
            logs
        });
    } catch (error) {
        console.error("Get communication logs error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch communication history"
        });
    }
};

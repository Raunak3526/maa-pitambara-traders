import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../api/api";
import { useAuth } from "../context/AuthContext";

const Chat = () => {
    const { user } = useAuth();
    const { t } = useTranslation();
    const location = useLocation();
    const messagesEndRef = useRef(null);

    const [conversations, setConversations] = useState([]);
    const [customers, setCustomers] = useState([]);
    const [selectedConversation, setSelectedConversation] = useState(null);
    const [messages, setMessages] = useState([]);
    const [draft, setDraft] = useState("");
    const [selectedCustomerId, setSelectedCustomerId] = useState("");

    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");

    const fetchConversations = useCallback(async () => {
        const response = await api.get("/chat/admin");
        setConversations(response.data.conversations);
        return response.data.conversations;
    }, []);

    const openConversation = useCallback(
        async (conversation) => {
            setSelectedConversation(conversation);
            try {
                const res = await api.get(
                    `/chat/${conversation._id}/messages`
                );
                setMessages(res.data.messages);
                await api.patch(`/chat/${conversation._id}/read`);
                setConversations((prev) =>
                    prev.map((c) =>
                        c._id === conversation._id ? { ...c, unreadCount: 0 } : c
                    )
                );
            } catch (err) {
                console.error("Failed to load messages:", err);
                setError(
                    err.response?.data?.message || "Failed to load messages"
                );
            }
        },
        []
    );

    const startConversationWithCustomer = useCallback(
        async (customerId) => {
            if (!customerId) return;
            setError("");
            try {
                const res = await api.post("/chat/admin/conversation", {
                    customerId
                });
                const conv = res.data.conversation;
                await fetchConversations();
                await openConversation(conv);
                setSelectedCustomerId("");
            } catch (err) {
                console.error("Failed to open conversation:", err);
                setError(
                    err.response?.data?.message || "Failed to start conversation"
                );
            }
        },
        [fetchConversations, openConversation]
    );

    useEffect(() => {
        const init = async () => {
            try {
                const [convList, custRes] = await Promise.all([
                    fetchConversations(),
                    api.get("/customers")
                ]);
                setCustomers(custRes.data.customers);

                const targetCustomerId = location.state?.customerId;
                if (targetCustomerId) {
                    await startConversationWithCustomer(targetCustomerId);
                } else if (convList.length > 0) {
                    await openConversation(convList[0]);
                }
            } catch (err) {
                console.error("Failed to initialize chat:", err);
                setError(
                    err.response?.data?.message || "Failed to load chats"
                );
            } finally {
                setLoading(false);
            }
        };

        init();
    }, [
        fetchConversations,
        location.state?.customerId,
        openConversation,
        startConversationWithCustomer
    ]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    const handleSend = async (e) => {
        e.preventDefault();
        if (!draft.trim() || !selectedConversation) return;

        setSending(true);
        setError("");

        try {
            const res = await api.post("/chat/messages", {
                conversationId: selectedConversation._id,
                message: draft.trim()
            });
            setMessages((prev) => [...prev, res.data.data]);
            setDraft("");
            await fetchConversations();
        } catch (err) {
            console.error("Failed to send message:", err);
            setError(
                err.response?.data?.message || "Failed to send message"
            );
        } finally {
            setSending(false);
        }
    };

    const formatTime = (date) => {
        if (!date) return "";
        return new Date(date).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit"
        });
    };

    if (loading) {
        return <div className="dashboard-loading">Loading chats...</div>;
    }

    return (
        <div className="products-page">
            <div className="products-page-header">
                <div>
                    <p className="page-eyebrow">{t("chat.eyebrow")}</p>
                    <h1>{t("chat.title")}</h1>
                    <span>{t("chat.subtitle")}</span>
                </div>

                <div className="chat-start-bar">
                    <select
                        value={selectedCustomerId}
                        onChange={(e) => setSelectedCustomerId(e.target.value)}
                    >
                        <option value="">Start chat with customer...</option>
                        {customers.map((customer) => (
                            <option key={customer._id} value={customer._id}>
                                {customer.name} ({customer.phone})
                            </option>
                        ))}
                    </select>
                    <button
                        type="button"
                        className="primary-action"
                        disabled={!selectedCustomerId}
                        onClick={() =>
                            startConversationWithCustomer(selectedCustomerId)
                        }
                    >
                        Open
                    </button>
                </div>
            </div>

            {error && <div className="error-message">{error}</div>}

            <div className="chat-shell">
                <aside className="chat-sidebar">
                    <div className="chat-sidebar-header">
                        <h3>Conversations</h3>
                        <span>{conversations.length}</span>
                    </div>

                    {conversations.length === 0 ? (
                        <div className="chat-empty-small">
                            No conversations yet. Select a customer above to start chatting.
                        </div>
                    ) : (
                        <div className="chat-list">
                            {conversations.map((conv) => (
                                <button
                                    type="button"
                                    key={conv._id}
                                    className={`chat-list-item ${
                                        selectedConversation?._id === conv._id
                                            ? "active"
                                            : ""
                                    }`}
                                    onClick={() => openConversation(conv)}
                                >
                                    <div className="chat-list-top">
                                        <strong>
                                            {conv.customer?.name || "Customer"}
                                        </strong>
                                        {conv.unreadCount > 0 && (
                                            <span className="chat-unread-badge">
                                                {conv.unreadCount}
                                            </span>
                                        )}
                                    </div>
                                    <p>
                                        {conv.lastMessage || "No messages yet"}
                                    </p>
                                </button>
                            ))}
                        </div>
                    )}
                </aside>

                <section className="chat-panel">
                    {!selectedConversation ? (
                        <div className="products-empty">
                            <div>💬</div>
                            <h3>Select a conversation</h3>
                            <p>
                                Choose an existing thread or start a new chat with a customer.
                            </p>
                        </div>
                    ) : (
                        <>
                            <div className="chat-panel-header">
                                <div>
                                    <h3>
                                        {selectedConversation.customer?.name ||
                                            "Customer"}
                                    </h3>
                                    <p>
                                        {selectedConversation.customer?.phone ||
                                            selectedConversation.customer?.email}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    className="table-pill-btn"
                                    onClick={() =>
                                        openConversation(selectedConversation)
                                    }
                                >
                                    Refresh
                                </button>
                            </div>

                            <div className="chat-messages">
                                {messages.length === 0 ? (
                                    <div className="chat-empty-small">
                                        No messages yet. Say hello!
                                    </div>
                                ) : (
                                    messages.map((msg) => {
                                        const isMine =
                                            msg.sender?._id === user?.id ||
                                            msg.sender === user?.id;
                                        return (
                                            <div
                                                key={msg._id}
                                                className={`chat-bubble-row ${
                                                    isMine ? "mine" : "theirs"
                                                }`}
                                            >
                                                <div className="chat-bubble">
                                                    <p>{msg.message}</p>
                                                    <span>
                                                        {formatTime(msg.createdAt)}
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                                <div ref={messagesEndRef} />
                            </div>

                            <form
                                className="chat-input-bar"
                                onSubmit={handleSend}
                            >
                                <input
                                    type="text"
                                    value={draft}
                                    onChange={(e) => setDraft(e.target.value)}
                                    placeholder="Type your message..."
                                    maxLength={2000}
                                />
                                <button
                                    type="submit"
                                    disabled={sending || !draft.trim()}
                                >
                                    {sending ? "Sending..." : "Send"}
                                </button>
                            </form>
                        </>
                    )}
                </section>
            </div>
        </div>
    );
};

export default Chat;

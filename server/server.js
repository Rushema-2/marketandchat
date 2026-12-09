const path = require("path");
const dotenv = require("dotenv");

dotenv.config({
    path: path.join(__dirname, ".env"),
    override: true
});

const express = require("express");
const http = require("http");
const onlineUsers = new Map();
const pendingCalls = new Map();
const activeCalls = new Map();
const { Server } = require("socket.io");
const cors = require("cors");

const jwt = require("jsonwebtoken");
const contactRoutes = require("./routes/contactRoutes");
const connectDB = require("./config/db");
const userRoutes = require("./routes/userRoutes");
const authRoutes = require("./routes/authRoutes");
const conversationRoutes = require("./routes/conversationRoutes");
const messageRoutes = require("./routes/messageRoutes");
const productRoutes = require("./routes/productRoutes");
const promotionRoutes = require("./routes/promotionRoutes");
const promotionPaymentRoutes = require("./routes/promotionPaymentRoutes");
const productLikeRoutes = require("./routes/productLikeRoutes");
const favoriteRoutes = require("./routes/favoriteRoutes");
const followRoutes = require("./routes/followRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const orderRoutes = require("./routes/orderRoutes");
const referralRoutes = require("./routes/referralRoutes");
const reviewRoutes = require("./routes/reviewRoutes");
const sellerReviewRoutes = require("./routes/sellerReviewRoutes");
const serviceRoutes = require("./routes/serviceRoutes");
const adminRoutes = require("./routes/adminRoutes");
const videoRoutes = require("./routes/videoRoutes");
const aiRoutes = require("./routes/aiRoutes");

const Message = require("./models/Message");
const Conversation = require("./models/Conversation");
const {
    configureNotificationDelivery,
    createAndSendNotification
} = require("./services/notificationService");
const {
    performanceMonitoringMiddleware
} = require("./services/performanceMonitoringService");
const {
    startEmailNotificationWorker
} = require("./services/emailNotificationService");



const app = express();

const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: "*"
    }
});

configureNotificationDelivery(io, onlineUsers);


app.use(cors());
app.use(express.json());
app.use(performanceMonitoringMiddleware);

app.use(
    express.static(
        path.join(__dirname, "../client")
    )
);

app.use(
    "/uploads",
    express.static(
        path.join(__dirname, "../client/uploads")
    )
);

// Serve the React production frontend
const reactBuildPath = path.join(__dirname, "../client-react/dist");

app.use(express.static(reactBuildPath));

app.get("/", (req, res) => {
    res.sendFile(path.join(reactBuildPath, "index.html"));
});

app.use("/api/auth", authRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/users", userRoutes);
app.use("/api/contacts", contactRoutes);
app.use("/api/product-likes", productLikeRoutes);
app.use("/api/favorites", favoriteRoutes);
app.use("/api/products", productRoutes);
app.use("/api/promotions", promotionRoutes);
app.use("/api/promotions", promotionPaymentRoutes);
app.use( "/api/follows", followRoutes);
app.use( "/api/notifications", notificationRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/referrals", referralRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/seller-reviews", sellerReviewRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/videos", videoRoutes);
app.use("/api/ai", aiRoutes);

// React Router fallback: serve the React app for frontend routes
app.get("/{*path}", (req, res, next) => {
    if (req.path.startsWith("/api/") || req.path.startsWith("/uploads/")) {
        return next();
    }
    res.sendFile(path.join(reactBuildPath, "index.html"));
});


// ========================================
// SOCKET.IO JWT AUTHENTICATION
// ========================================

io.use((socket, next) => {
    try {
        const token = socket.handshake.auth?.token;

        if (!token) {
            return next(
                new Error("Authentication required")
            );
        }

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        socket.userId = decoded.userId;

        next();

    } catch (error) {
        console.error(
            "Socket authentication error:",
            error.message
        );

        next(
            new Error("Invalid or expired token")
        );
    }
});


// ========================================
// SOCKET.IO CONNECTION
// ========================================

io.on("connection", (socket) => {

    console.log(
        "Authenticated user connected:",
        socket.id,
        "user:",
        socket.userId
    );

    const userId = String(socket.userId);

let userSockets = onlineUsers.get(userId);
const wasOffline = !userSockets || userSockets.size === 0;

if (!userSockets) {
    userSockets = new Set();
    onlineUsers.set(userId, userSockets);
}

userSockets.add(socket.id);

socket.emit("onlineUsers", Array.from(onlineUsers.keys()));

if (wasOffline) {
    socket.broadcast.emit("userOnline", { userId });
}


    // ====================================
    // JOIN CONVERSATION
    // ====================================

    socket.on(
        "joinConversation",
        async (conversationId) => {

            try {

                const conversation =
                    await Conversation.findOne({
                        _id: conversationId,
                        participants: socket.userId
                    });

                if (!conversation) {

                    socket.emit("messageError", {
                        message:
                            "Conversation not found"
                    });

                    return;
                }

                const room =
                    `conversation:${conversationId}`;

                socket.join(room);

                console.log(
                    `User ${socket.userId} joined ${room}`
                );

            } catch (error) {

                console.error(
                    "Join conversation error:",
                    error
                );

                socket.emit("messageError", {
                    message: "Server error"
                });
            }
        }
    );


    // ====================================
    // LEAVE CONVERSATION
    // ====================================

    socket.on(
        "leaveConversation",
        (conversationId) => {

            const room =
                `conversation:${conversationId}`;

            socket.leave(room);

            console.log(
                `User ${socket.userId} left ${room}`
            );
        }
    );

    // ====================================
// TYPING INDICATOR
// ====================================

socket.on("typing", ({ conversationId } = {}) => {
    if (!conversationId) return;

    const room = `conversation:${conversationId}`;

    // Only relay typing events to a room the socket has joined.
    if (!socket.rooms.has(room)) return;

    socket.to(room).emit("userTyping", {
        userId: String(socket.userId),
        conversationId: String(conversationId)
    });
});

socket.on("stopTyping", ({ conversationId } = {}) => {
    if (!conversationId) return;

    const room = `conversation:${conversationId}`;

    // Only relay stop-typing events to a room the socket has joined.
    if (!socket.rooms.has(room)) return;

    socket.to(room).emit("userStoppedTyping", {
        userId: String(socket.userId),
        conversationId: String(conversationId)
    });
});


    // ====================================
    // SEND MESSAGE
    // ====================================

    socket.on(
        "sendMessage",
        async (data) => {

            try {

                const {
                    conversationId,
                    text
                } = data;





                if (!conversationId || !text) {

                    socket.emit("messageError", {
                        message:
                            "conversationId and text are required"
                    });

                    return;
                }


                // IMPORTANT:
                // Sender comes from JWT,
                // NOT from the client.

                const senderId =
                    socket.userId;


                // Check conversation membership

                const conversation =
                    await Conversation.findOne({
                        _id: conversationId,
                        participants: senderId
                    });


                if (!conversation) {

                    socket.emit("messageError", {
                        message:
                            "Conversation not found"
                    });

                    return;
                }


                // Save message

                const message =
                    await Message.create({
                        conversation:
                            conversationId,

                        sender:
                            senderId,

                        text
                    });


                // Update last message

                conversation.lastMessage =
                    message._id;

                await conversation.save();


                // Populate sender

                const populatedMessage =
                    await Message.findById(
                        message._id
                    ).populate(
                        "sender",
                        "firstName lastName email"
                    );


                // Conversation room

                const room =
                    `conversation:${conversationId}`;


                // Send to everyone in room

                io.to(room).emit(
                    "newMessage",
                    populatedMessage
                );

                // Create and deliver notifications separately from message delivery.
                // Notification failure must not make a successfully saved message fail.
                try {
                    const sender = populatedMessage?.sender;
                    const senderName = [sender?.firstName, sender?.lastName]
                        .filter(Boolean)
                        .join(" ")
                        .trim() || sender?.email || "Someone";

                    const recipients = conversation.participants.filter(
                        participantId =>
                            String(participantId) !== String(senderId)
                    );

                    for (const recipientId of recipients) {
                        await createAndSendNotification({
                            recipient: recipientId,
                            sender: senderId,
                            type: "message",
                            message: `New message from ${senderName}`,
                            relatedId: conversation._id
                        });
                    }
                } catch (notificationError) {
                    console.error(
                        "Create message notification error:",
                        notificationError
                    );
                }


            } catch (error) {

                console.error(
                    "Socket sendMessage error:",
                    error
                );

                socket.emit("messageError", {
                    message: "Server error"
                });
            }
        }
    );


    // ====================================
// CALL SIGNALING
// Only sockets participating in the same authorized call may exchange
// call answers, ICE candidates, and call-ending events.

socket.on("callOffer", async (data) => {
    try {
        if (!data || typeof data !== "object") {
            socket.emit("callError", { message: "Invalid call data" });
            return;
        }

        const {
            targetUserId,
            conversationId,
            callType,
            offer
        } = data;

        if (
            !targetUserId ||
            !conversationId ||
            String(targetUserId) === String(socket.userId) ||
            !["audio", "video"].includes(callType) ||
            !offer ||
            typeof offer !== "object" ||
            Array.isArray(offer)
        ) {
            socket.emit("callError", {
                message: "Invalid call data"
            });
            return;
        }

        // A caller may only have one pending or active call at a time.
        const hasPendingCall = [...pendingCalls.values()].some(
            call => call.callerSocketId === socket.id
        );

        if (activeCalls.has(socket.id) || hasPendingCall) {
            socket.emit("callError", {
                message: "You already have a pending or active call"
            });
            return;
        }

        // Both caller and recipient must belong to this conversation.
        const conversation = await Conversation.findOne({
            _id: conversationId,
            participants: {
                $all: [socket.userId, targetUserId]
            }
        });

        if (!conversation) {
            socket.emit("callError", {
                message: "You cannot call this user from this conversation"
            });
            return;
        }

        const connectedSockets = await io.fetchSockets();

        const targetUserSockets = connectedSockets.filter(
            targetSocket =>
                String(targetSocket.userId) === String(targetUserId)
        );

        if (targetUserSockets.length === 0) {
            socket.emit("callError", {
                message: "User is offline"
            });
            return;
        }

        let delivered = false;

        for (const targetSocket of targetUserSockets) {
            // Do not offer a call to a socket already in another call
            // or already receiving another pending incoming call.
            const hasPendingIncomingCall = [...pendingCalls.values()].some(
                call => call.targetSocketId === targetSocket.id
            );

            if (activeCalls.has(targetSocket.id) || hasPendingIncomingCall) {
                continue;
            }

            const pendingKey = `${socket.id}:${targetSocket.id}`;

            if (pendingCalls.has(pendingKey)) {
                continue;
            }

            pendingCalls.set(pendingKey, {
                callerSocketId: socket.id,
                targetSocketId: targetSocket.id,
                callerUserId: String(socket.userId),
                targetUserId: String(targetUserId),
                conversationId: String(conversationId),
                callType
            });

            targetSocket.emit("incomingCall", {
                callId: socket.id,
                callerId: socket.userId,
                targetSocketId: targetSocket.id,
                conversationId,
                callType,
                offer
            });

            delivered = true;
        }

        if (!delivered) {
            socket.emit("callError", {
                message: "User is unavailable"
            });
        }

    } catch (error) {
        console.error("Call offer error:", error);

        socket.emit("callError", {
            message: "Server error"
        });
    }
});


socket.on("acceptCall", (data) => {
    if (!data || typeof data !== "object") return;

    const { callerSocketId, answer } = data;

    if (
        !callerSocketId ||
        !answer ||
        typeof answer !== "object" ||
        Array.isArray(answer)
    ) {
        return;
    }

    const pendingKey = `${callerSocketId}:${socket.id}`;
    const pendingCall = pendingCalls.get(pendingKey);

    // The accepting socket must have received this exact pending offer.
    if (!pendingCall) return;

    if (
        String(pendingCall.targetUserId) !== String(socket.userId) ||
        activeCalls.has(socket.id) ||
        activeCalls.has(callerSocketId) ||
        !io.sockets.sockets.has(callerSocketId)
    ) {
        pendingCalls.delete(pendingKey);
        return;
    }

    // Claim the call. Socket event handlers run sequentially, preventing
    // two devices from accepting the same pending call simultaneously.
    pendingCalls.delete(pendingKey);

    activeCalls.set(socket.id, callerSocketId);
    activeCalls.set(callerSocketId, socket.id);

    // Remove other pending offers from this caller to the recipient's
    // additional devices.
    for (const [key, call] of pendingCalls.entries()) {
        if (
            call.callerSocketId === callerSocketId &&
            call.targetUserId === String(socket.userId)
        ) {
            // Notify other recipient devices that this call was accepted.
            io.to(call.targetSocketId).emit("callEnded");
            pendingCalls.delete(key);
        }
    }

    io.to(callerSocketId).emit("callAccepted", {
        answer,
        targetSocketId: socket.id
    });
});


socket.on("rejectCall", (data) => {
    if (!data || typeof data !== "object") return;

    const { callerSocketId } = data;

    if (!callerSocketId) return;

    const pendingKey = `${callerSocketId}:${socket.id}`;
    const pendingCall = pendingCalls.get(pendingKey);

    if (
        !pendingCall ||
        String(pendingCall.targetUserId) !== String(socket.userId)
    ) {
        return;
    }

    pendingCalls.delete(pendingKey);

    // Other devices belonging to this recipient may still answer.
    const anotherDeviceCanAnswer = [...pendingCalls.values()].some(
        call =>
            call.callerSocketId === callerSocketId &&
            call.targetUserId === String(socket.userId)
    );

    if (!anotherDeviceCanAnswer) {
        io.to(callerSocketId).emit("callRejected");
    }
});


socket.on("iceCandidate", (data) => {
    if (!data || typeof data !== "object") return;

    const { targetSocketId, candidate } = data;

    if (!targetSocketId || !candidate) return;

    // ICE candidates are only allowed between the two active call sockets.
    if (
        activeCalls.get(socket.id) !== targetSocketId ||
        activeCalls.get(targetSocketId) !== socket.id
    ) {
        return;
    }

    io.to(targetSocketId).emit("iceCandidate", {
        candidate
    });
});


socket.on("endCall", (data) => {
    if (!data || typeof data !== "object") return;

    const { targetSocketId } = data;

    if (!targetSocketId) return;

    // Only a participant in this active call may end it.
    if (
        activeCalls.get(socket.id) !== targetSocketId ||
        activeCalls.get(targetSocketId) !== socket.id
    ) {
        return;
    }

    activeCalls.delete(socket.id);
    activeCalls.delete(targetSocketId);

    io.to(targetSocketId).emit("callEnded");
});


    // ====================================
    // DISCONNECT
    // ====================================

    socket.on(
        "disconnect",
        () => {
            const userId = String(socket.userId);

            // Remove pending calls involving this socket and notify the peer.
            for (const [key, call] of pendingCalls.entries()) {
                if (
                    call.callerSocketId === socket.id ||
                    call.targetSocketId === socket.id
                ) {
                    pendingCalls.delete(key);

                    const peerSocketId =
                        call.callerSocketId === socket.id
                            ? call.targetSocketId
                            : call.callerSocketId;

                    io.to(peerSocketId).emit("callEnded");
                }
            }

            // End an active call if this socket disconnects.
            const peerSocketId = activeCalls.get(socket.id);

            if (peerSocketId) {
                activeCalls.delete(socket.id);
                activeCalls.delete(peerSocketId);

                io.to(peerSocketId).emit("callEnded");
            }

            const userSockets = onlineUsers.get(userId);

            if (userSockets) {
                userSockets.delete(socket.id);

                if (userSockets.size === 0) {
                    onlineUsers.delete(userId);
                    io.emit("userOffline", { userId });
                }
            }

            console.log("User disconnected:", socket.id, "user:", userId);
        }
    );

});


const {
    expirePromotions
} = require("./services/promotionExpirationService");


// ========================================
// START SERVER
// ========================================

const PORT =
    process.env.PORT || 3000;

const startServer = async () => {

    try {

        // ========================================
        // CONNECT TO MONGODB FIRST
        // ========================================

        await connectDB();

        // Start queued email notifications after MongoDB connects.
        startEmailNotificationWorker();

        // ========================================
        // PROMOTION EXPIRATION JOB
        // ========================================

        const runPromotionExpiration = async () => {
            await expirePromotions();
        };

        // Run once after MongoDB is connected
        await runPromotionExpiration();

        // Then run every minute
        setInterval(
            runPromotionExpiration,
            60 * 1000
        );

        // ========================================
        // START HTTP SERVER
        // ========================================

        server.listen(
            PORT,
            () => {

                console.log(
                    `Server running on http://localhost:${PORT}`
                );

            }
        );

    } catch (error) {

        console.error(
            "Server startup error:",
            error
        );

        process.exit(1);

    }

};

startServer();
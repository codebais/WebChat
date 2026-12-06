require("dotenv").config();

const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const http = require("http");
const { Server } = require("socket.io");

const authRoutes = require("./routes/auth");
const profileRoutes = require("./routes/profile");
const userRoutes = require("./routes/users");
const jwt = require("jsonwebtoken");
const User = require("./models/User");
const Message = require("./models/message");
const sendPushNotification = require("./utils/pushNotification");
const ConnectionRequest = require("./models/ConnectionRequest");
const messageRoutes = require("./routes/messages");
const groupRoutes = require("./routes/groups");
const notificationRoutes = require("./routes/notifications");
const app = express();

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"],
  },
});
app.set("io", io);
const onlineUsers = new Set();
app.use(cors());
app.use(express.json());

app.use("/uploads", express.static("uploads"));
app.use("/api/auth", authRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/users", userRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/groups", groupRoutes);
app.use("/api/notifications", notificationRoutes);
app.get("/", (req, res) => {
  res.send("WebChat backend is running!");
});
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth.token;

    if (!token) {
      return next(new Error("Authentication required"));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.userId);

    if (!user || !user.isEmailVerified) {
      return next(new Error("Invalid user"));
    }

    socket.userId = user._id.toString();
    next();
  } catch (error) {
    next(new Error("Invalid or expired token"));
  }
});

io.on("connection", (socket) => {
  console.log("Authenticated user connected:", socket.userId);

  socket.join(`user:${socket.userId}`);

  onlineUsers.add(socket.userId);
socket.emit("online_users", Array.from(onlineUsers));
  io.emit("user_status", {
    userId: socket.userId,
    isOnline: true,
  });

  socket.on("typing", async (data) => {
    try {
      const { receiverId } = data;

      if (!mongoose.Types.ObjectId.isValid(receiverId)) return;

      const connection = await ConnectionRequest.findOne({
        status: "accepted",
        $or: [
          { sender: socket.userId, receiver: receiverId },
          { sender: receiverId, receiver: socket.userId },
        ],
      });

      if (!connection) return;

      io.to(`user:${receiverId}`).emit("user_typing", {
        senderId: socket.userId,
      });
    } catch (error) {
      console.log("Typing error:", error.message);
    }
  });

  socket.on("stop_typing", async (data) => {
    try {
      const { receiverId } = data;

      if (!mongoose.Types.ObjectId.isValid(receiverId)) return;

      const connection = await ConnectionRequest.findOne({
        status: "accepted",
        $or: [
          { sender: socket.userId, receiver: receiverId },
          { sender: receiverId, receiver: socket.userId },
        ],
      });

      if (!connection) return;

      io.to(`user:${receiverId}`).emit("user_stopped_typing", {
        senderId: socket.userId,
      });
    } catch (error) {
      console.log("Stop typing error:", error.message);
    }
  });

  socket.on("send_message", async (data) => {
  try {
const { receiverId, text, isWhisper } = data;
    if (!mongoose.Types.ObjectId.isValid(receiverId)) return;
    if (!text || !text.trim() || text.length > 5000) return;
    if (receiverId === socket.userId.toString()) return;

    const connection = await ConnectionRequest.findOne({
      status: "accepted",
      $or: [
        { sender: socket.userId, receiver: receiverId },
        { sender: receiverId, receiver: socket.userId },
      ],
    });

    if (!connection) return;

   const message = await Message.create({
  sender: socket.userId,
  receiver: receiverId,
  text: text.trim(),
  isRead: false,
  isWhisper: isWhisper === true,
  viewedAt: null,
  expiresAt: null,
});

    const populatedMessage = await Message.findById(message._id)
      .populate("sender", "name username profilePicture")
      .populate("receiver", "name username profilePicture");
sendPushNotification(receiverId, {
  title: populatedMessage.sender.name || "New message",
body: isWhisper
  ? "Sent you a Whisper message"
  : text.trim().slice(0, 100),  url: "/chat",
}).catch((error) => {
  console.error("Push notification failed:", error.message);
});
    io.to(`user:${socket.userId}`).emit("new_message", populatedMessage);
    io.to(`user:${receiverId}`).emit("new_message", populatedMessage);

    socket.emit("message_status", {
      messageId: message._id,
      status: "sent",
    });

    const receiverRoom = io.sockets.adapter.rooms.get(`user:${receiverId}`);

   if (receiverRoom && receiverRoom.size > 0) {
  io.to(`user:${socket.userId}`).emit("message_status", {
    messageId: message._id.toString(),
    status: "delivered",
  });
}
  } catch (error) {
    socket.emit("message_error", {
      message: "Message could not be sent",
    });
  }
});
socket.on("mark_messages_read", async (data) => {
  try {
    const { senderId } = data;

    if (!mongoose.Types.ObjectId.isValid(senderId)) return;

    const connection = await ConnectionRequest.findOne({
      status: "accepted",
      $or: [
        { sender: socket.userId, receiver: senderId },
        { sender: senderId, receiver: socket.userId },
      ],
    });

    if (!connection) return;
const whisperMessages = await Message.find({
  sender: senderId,
  receiver: socket.userId,
  isWhisper: true,
  viewedAt: null,
}).select("_id");

if (whisperMessages.length > 0) {
  const viewedAt = new Date();
  const expiresAt = new Date(viewedAt.getTime() + 30 * 1000);

  const messageIds = whisperMessages.map((message) =>
    message._id.toString()
  );

  await Message.updateMany(
    {
      _id: { $in: messageIds },
      viewedAt: null,
    },
    {
      $set: {
        viewedAt,
        expiresAt,
      },
    }
  );

  const whisperData = {
    messageIds,
    expiresAt,
  };

  io.to(`user:${senderId}`).emit("whisper_viewed", whisperData);
  io.to(`user:${socket.userId}`).emit("whisper_viewed", whisperData);
  whisperMessages.forEach((message) => {
  setTimeout(async () => {
    try {
      const expiredMessage = await Message.findOneAndDelete({
        _id: message._id,
        isWhisper: true,
        expiresAt: { $lte: new Date() },
      });

      if (expiredMessage) {
        io.to(`user:${senderId}`).emit("whisper_expired", {
          messageId: message._id.toString(),
        });

        io.to(`user:${socket.userId}`).emit("whisper_expired", {
          messageId: message._id.toString(),
        });
      }
    } catch (error) {
      console.error("Whisper deletion error:", error.message);
    }
  }, 30 * 1000);
});
}
    const result = await Message.updateMany(
      {
        sender: senderId,
        receiver: socket.userId,
        isRead: false,
      },
      {
        $set: { isRead: true },
      }
    );

    if (result.modifiedCount > 0) {
      io.to(`user:${senderId}`).emit("messages_read", {
        readerId: socket.userId.toString(),
      });
    }
  } catch (error) {
    console.log("Read receipt error:", error.message);
  }
});
 socket.on("disconnect", () => {
  console.log("User disconnected:", socket.userId);

  const userSockets = io.sockets.adapter.rooms.get(
    `user:${socket.userId}`
  );

  if (!userSockets || userSockets.size === 0) {
    onlineUsers.delete(socket.userId);

    io.emit("user_status", {
      userId: socket.userId,
      isOnline: false,
    });
  }
});
});

async function startServer() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB connected successfully!");

    const PORT = process.env.PORT || 5000;

    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Database connection failed:", error.message);
  }
}

startServer();

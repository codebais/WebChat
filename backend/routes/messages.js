const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const wasabi = require("../config/wasabi");

const {
  PutObjectCommand,
  GetObjectCommand,
  CopyObjectCommand,
  DeleteObjectCommand,
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const compressImage = require("../utils/compressImage");
const compressVideo = require("../utils/compressVideo");
const Message = require("../models/message");
const ConnectionRequest = require("../models/ConnectionRequest");
const authMiddleware = require("../middleware/authMiddleware");
const sendPushNotification = require("../utils/pushNotification");
const router = express.Router();
const LOCAL_STORAGE = process.env.LOCAL_STORAGE === "true";
router.use(authMiddleware);

router.post("/:messageId/delete", async (req, res) => {
  try {
    const { messageId } = req.params;
    const { action } = req.body;
    const myId = req.user._id.toString();

    if (!mongoose.Types.ObjectId.isValid(messageId)) {
      return res.status(400).json({
        message: "Invalid message ID.",
      });
    }

    if (!["delete_for_me", "delete_for_everyone"].includes(action)) {
      return res.status(400).json({
        message: "Invalid delete action.",
      });
    }

    const message = await Message.findById(messageId);

    if (!message) {
      return res.status(404).json({
        message: "Message not found.",
      });
    }

    const isParticipant =
      message.sender.toString() === myId ||
      message.receiver.toString() === myId;

    if (!isParticipant) {
      return res.status(403).json({
        message: "You cannot delete this message.",
      });
    }

    if (message.isDeletedForEveryone) {
      return res.status(400).json({
        message: "Message is already deleted for everyone.",
      });
    }

    if (action === "delete_for_me") {
      await Message.findByIdAndUpdate(messageId, {
        $addToSet: { deletedFor: myId },
      });

      const io = req.app.get("io");

      io.to(`user:${myId}`).emit("message_deleted", {
        messageId,
        action,
        deletedFor: myId,
      });

      return res.status(200).json({
        message: "Message deleted for you.",
      });
    }

    if (message.sender.toString() !== myId) {
      return res.status(403).json({
        message: "Only the sender can delete a message for everyone.",
      });
    }

    // Remove associated media from storage.
    if (message.mediaKey) {
      if (LOCAL_STORAGE) {
        const localFilePath = path.join(
          localMediaFolder,
          path.basename(message.mediaKey),
        );

        if (fs.existsSync(localFilePath)) {
          fs.unlinkSync(localFilePath);
        }
      } else {
        const { DeleteObjectCommand } = require("@aws-sdk/client-s3");

        await wasabi.send(
          new DeleteObjectCommand({
            Bucket: process.env.WASABI_BUCKET,
            Key: message.mediaKey,
          }),
        );
      }
    }

    await Message.findByIdAndUpdate(messageId, {
      $set: {
        text: "",
        mediaType: null,
        mediaMimeType: "",
        mediaSize: 0,
        mediaUrl: "",
        mediaName: "",
        mediaKey: "",
        isDeletedForEveryone: true,
      },
    });

    const io = req.app.get("io");

    const payload = {
      messageId,
      action,
    };

    io.to(`user:${message.sender}`).emit("message_deleted", payload);
    io.to(`user:${message.receiver}`).emit("message_deleted", payload);

    return res.status(200).json({
      message: "Message deleted for everyone.",
    });
  } catch (error) {
    console.error("Delete message error:", error);

    return res.status(500).json({
      message: "Failed to delete message.",
    });
  }
});

router.post("/:messageId/forward", async (req, res) => {
  let copiedMediaKey = "";

  try {
    const { messageId } = req.params;
    const { receiverId } = req.body;
    const myId = req.user._id.toString();

    if (
      !mongoose.Types.ObjectId.isValid(messageId) ||
      !mongoose.Types.ObjectId.isValid(receiverId)
    ) {
      return res.status(400).json({
        message: "Invalid message or receiver ID.",
      });
    }

    if (receiverId === myId) {
      return res.status(400).json({
        message: "You cannot forward a message to yourself.",
      });
    }

    const original = await Message.findById(messageId);

    if (!original) {
      return res.status(404).json({
        message: "Message not found.",
      });
    }

    const isParticipant =
      original.sender.toString() === myId ||
      original.receiver.toString() === myId;

    if (!isParticipant) {
      return res.status(403).json({
        message: "You cannot forward this message.",
      });
    }

    if (
      original.isDeletedForEveryone ||
      original.deletedFor.some((id) => id.toString() === myId)
    ) {
      return res.status(400).json({
        message: "This message is no longer available.",
      });
    }

    if (original.isWhisper) {
      return res.status(400).json({
        message: "Whisper messages cannot be forwarded.",
      });
    }

    const connection = await ConnectionRequest.findOne({
      status: "accepted",
      $or: [
        { sender: myId, receiver: receiverId },
        { sender: receiverId, receiver: myId },
      ],
    });

    if (!connection) {
      return res.status(403).json({
        message: "You can only forward messages to your connections.",
      });
    }

    const forwardedData = {
      sender: myId,
      receiver: receiverId,
      text: original.text || "",
      isRead: false,
      isForwarded: true,
      originalSender: original.isForwarded && original.originalSender
        ? original.originalSender
        : original.sender,
    };

    if (original.mediaKey) {
      const extension = path.extname(original.mediaKey);
      const newFileName = `${crypto.randomUUID()}${extension}`;

      if (LOCAL_STORAGE) {
        const sourcePath = path.join(
          localMediaFolder,
          path.basename(original.mediaKey),
        );

        const destinationPath = path.join(
          localMediaFolder,
          newFileName,
        );

        if (!fs.existsSync(sourcePath)) {
          return res.status(404).json({
            message: "Original media file not found.",
          });
        }

        await fs.promises.copyFile(sourcePath, destinationPath);
        copiedMediaKey = newFileName;
      } else {
        const newKey = `media/${original.mediaType}s/${newFileName}`;

        await wasabi.send(
          new CopyObjectCommand({
            Bucket: process.env.WASABI_BUCKET,
            CopySource: `${process.env.WASABI_BUCKET}/${original.mediaKey
              .split("/")
              .map(encodeURIComponent)
              .join("/")}`,
            Key: newKey,
          }),
        );

        copiedMediaKey = newKey;
      }

      forwardedData.mediaType = original.mediaType;
      forwardedData.mediaMimeType = original.mediaMimeType;
      forwardedData.mediaSize = original.mediaSize;
      forwardedData.mediaName = original.mediaName;
      forwardedData.mediaKey = copiedMediaKey;
      forwardedData.mediaUrl = "";
    } else if (original.mediaType) {
      return res.status(404).json({
        message: "Original media file not found.",
      });
    }

    const forwardedMessage = await Message.create(forwardedData);

    const populatedMessage = await Message.findById(
      forwardedMessage._id,
    )
      .populate("sender", "name username profilePicture")
      .populate("receiver", "name username profilePicture");

    const io = req.app.get("io");

    io.to(`user:${myId}`).emit("new_message", populatedMessage);
    io.to(`user:${receiverId}`).emit("new_message", populatedMessage);

    return res.status(201).json({
      message: "Message forwarded successfully.",
      forwardedMessage: populatedMessage,
    });
  } catch (error) {
    console.error("Forward message error:", error);

    if (copiedMediaKey) {
      try {
        if (LOCAL_STORAGE) {
          const copiedPath = path.join(
            localMediaFolder,
            path.basename(copiedMediaKey),
          );

          if (fs.existsSync(copiedPath)) {
            await fs.promises.unlink(copiedPath);
          }
        } else {
          await wasabi.send(
            new DeleteObjectCommand({
              Bucket: process.env.WASABI_BUCKET,
              Key: copiedMediaKey,
            }),
          );
        }
      } catch (cleanupError) {
        console.error("Forward media cleanup error:", cleanupError);
      }
    }

    return res.status(500).json({
      message: "Failed to forward message.",
    });
  }
});

const uploadFolder = path.join(__dirname, "../uploads/temp");
const localMediaFolder = path.join(__dirname, "../uploads/chat");

fs.mkdirSync(localMediaFolder, { recursive: true });

fs.mkdirSync(uploadFolder, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadFolder);
  },
  filename: (req, file, cb) => {
    cb(null, `${crypto.randomUUID()}${path.extname(file.originalname)}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "video/mp4",
    "video/webm",
    "video/quicktime",
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "text/plain",
    "text/csv",
    "application/zip",
    "application/x-zip-compressed",
  ];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only JPG, PNG, WEBP and video files are allowed."));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024,
  },
});

router.post("/upload/:receiverId", (req, res) => {
  upload.single("media")(req, res, async (uploadError) => {
    if (uploadError) {
      return res.status(400).json({
        message:
          uploadError.code === "LIMIT_FILE_SIZE"
            ? "File size must not exceed 50 MB."
            : uploadError.message,
      });
    }

    let uploadedPath = req.file?.path;
    let compressedPath = null;
    let wasabiKey = null;
    let localFileName = null;

    try {
      const { receiverId } = req.params;
      const myId = req.user._id.toString();

      if (!mongoose.Types.ObjectId.isValid(receiverId)) {
        return res.status(400).json({
          message: "Invalid receiver ID.",
        });
      }

      if (receiverId === myId) {
        return res.status(400).json({
          message: "You cannot send media to yourself.",
        });
      }

      if (!req.file) {
        return res.status(400).json({
          message: "Please select a file.",
        });
      }

      const connection = await ConnectionRequest.findOne({
        status: "accepted",
        $or: [
          { sender: myId, receiver: receiverId },
          { sender: receiverId, receiver: myId },
        ],
      });

      if (!connection) {
        return res.status(403).json({
          message: "You are not connected with this user.",
        });
      }

      const isImage = req.file.mimetype.startsWith("image/");
      const isVideo = req.file.mimetype.startsWith("video/");

      const mediaType = isImage ? "image" : isVideo ? "video" : "file";

      let extension;

      if (isImage) {
        extension = ".webp";
      } else if (isVideo) {
        extension = ".mp4";
      } else {
        extension = path.extname(req.file.originalname).toLowerCase();
      }

      if (isImage || isVideo) {
        compressedPath = path.join(
          uploadFolder,
          `${crypto.randomUUID()}${extension}`,
        );

        if (isImage) {
          await compressImage(uploadedPath, compressedPath);
        } else {
          await compressVideo(uploadedPath, compressedPath);
        }
      } else {
        compressedPath = uploadedPath;
      }

      const contentType = isImage
        ? "image/webp"
        : isVideo
          ? "video/mp4"
          : req.file.mimetype;

      if (LOCAL_STORAGE) {
        localFileName = `${crypto.randomUUID()}${extension}`;

        const localFilePath = path.join(localMediaFolder, localFileName);

        fs.renameSync(compressedPath, localFilePath);
        compressedPath = null;
      } else {
        wasabiKey = `media/${mediaType}s/${crypto.randomUUID()}${extension}`;

        await wasabi.send(
          new PutObjectCommand({
            Bucket: process.env.WASABI_BUCKET,
            Key: wasabiKey,
            Body: fs.createReadStream(compressedPath),
            ContentType: contentType,
          }),
        );
      }

      const message = await Message.create({
        sender: myId,
        receiver: receiverId,
        text: "",
        mediaType,
        mediaKey: LOCAL_STORAGE ? localFileName : wasabiKey,
        mediaUrl: "",
        mediaName: req.file.originalname,
        mediaMimeType: req.file.mimetype,
        mediaSize: req.file.size,
        isRead: false,
      });

      const populatedMessage = await Message.findById(message._id)
        .populate("sender", "name username profilePicture")
        .populate("receiver", "name username profilePicture");

      sendPushNotification(receiverId, {
        title: populatedMessage.sender.name || "New message",
        body: `Sent you a ${mediaType}`,
        url: "/chat",
      }).catch((error) => {
        console.error("Media push notification failed:", error.message);
      });

      const io = req.app.get("io");

      io.to(`user:${myId}`).emit("new_message", populatedMessage);
      io.to(`user:${receiverId}`).emit("new_message", populatedMessage);

      return res.status(201).json({
        message: "File sent successfully.",
        mediaMessage: populatedMessage,
      });
    } catch (error) {
      console.error("Media upload error:", error);

      if (wasabiKey) {
        try {
          const { DeleteObjectCommand } = require("@aws-sdk/client-s3");

          await wasabi.send(
            new DeleteObjectCommand({
              Bucket: process.env.WASABI_BUCKET,
              Key: wasabiKey,
            }),
          );
        } catch (deleteError) {
          console.error("Wasabi cleanup error:", deleteError.message);
        }
      }

      if (localFileName) {
        const localFilePath = path.join(localMediaFolder, localFileName);

        if (fs.existsSync(localFilePath)) {
          fs.unlinkSync(localFilePath);
        }
      }

      return res.status(500).json({
        message: "Failed to upload file.",
      });
    } finally {
      for (const filePath of new Set([uploadedPath, compressedPath])) {
        if (filePath && fs.existsSync(filePath)) {
          try {
            fs.unlinkSync(filePath);
          } catch (cleanupError) {
            console.error(
              "Temporary file cleanup error:",
              cleanupError.message,
            );
          }
        }
      }
    }
  });
});

router.get("/media/:messageId/url", async (req, res) => {
  try {
    const { messageId } = req.params;
    const myId = req.user._id.toString();

    if (!mongoose.Types.ObjectId.isValid(messageId)) {
      return res.status(400).json({
        message: "Invalid message ID.",
      });
    }

    const message = await Message.findById(messageId);
    if (!message) {
      return res.status(404).json({
        message: "Media not found.",
      });
    }
    if (!message || !message.mediaKey) {
      return res.status(404).json({
        message: "Media not found.",
      });
    }

    const isParticipant =
      message.sender.toString() === myId ||
      message.receiver.toString() === myId;

    if (!isParticipant) {
      return res.status(403).json({
        message: "You are not allowed to access this media.",
      });
    }

    const connection = await ConnectionRequest.findOne({
      status: "accepted",
      $or: [
        {
          sender: message.sender,
          receiver: message.receiver,
        },
        {
          sender: message.receiver,
          receiver: message.sender,
        },
      ],
    });

    if (!connection) {
      return res.status(403).json({
        message: "You are not connected with this user.",
      });
    }
    if (LOCAL_STORAGE) {
      const localFilePath = path.join(
        localMediaFolder,
        path.basename(message.mediaKey),
      );

      if (!fs.existsSync(localFilePath)) {
        return res.status(404).json({
          message: "Local media file not found.",
        });
      }

      return res.status(200).json({
        mediaUrl: `http://localhost:5000/uploads/chat/${encodeURIComponent(
          path.basename(message.mediaKey),
        )}`,
        expiresIn: null,
      });
    }
    const extension = message.mediaType === "image" ? "webp" : "mp4";
    if (LOCAL_STORAGE) {
      const localFilePath = path.join(
        localMediaFolder,
        path.basename(message.mediaKey),
      );

      if (!fs.existsSync(localFilePath)) {
        return res.status(404).json({
          message: "Local media file not found.",
        });
      }

      return res.status(200).json({
        mediaUrl: `/api/messages/media/${message._id}/file`,
        localStorage: true,
      });
    }
    const contentType =
      message.mediaType === "image" ? "image/webp" : "video/mp4";

    const command = new GetObjectCommand({
      Bucket: process.env.WASABI_BUCKET,
      Key: message.mediaKey,
      ResponseContentType: contentType,
      ResponseContentDisposition: `inline; filename="media.${extension}"`,
    });

    const signedUrl = await getSignedUrl(wasabi, command, {
      expiresIn: 300,
    });

    return res.status(200).json({
      mediaUrl: signedUrl,
      expiresIn: 300,
    });
  } catch (error) {
    console.error("Media URL error:", error);

    return res.status(500).json({
      message: "Failed to generate media URL.",
    });
  }
});
router.get("/media/:messageId/file", async (req, res) => {
  try {
    const { messageId } = req.params;
    const myId = req.user._id.toString();

    if (!LOCAL_STORAGE) {
      return res.status(400).json({
        message: "Local storage is disabled.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(messageId)) {
      return res.status(400).json({
        message: "Invalid message ID.",
      });
    }

    const message = await Message.findById(messageId);

    if (!message || !message.mediaKey) {
      return res.status(404).json({
        message: "Media not found.",
      });
    }

    const isParticipant =
      message.sender.toString() === myId ||
      message.receiver.toString() === myId;

    if (!isParticipant) {
      return res.status(403).json({
        message: "You are not allowed to access this media.",
      });
    }

    const connection = await ConnectionRequest.findOne({
      status: "accepted",
      $or: [
        { sender: message.sender, receiver: message.receiver },
        { sender: message.receiver, receiver: message.sender },
      ],
    });

    if (!connection) {
      return res.status(403).json({
        message: "You are not connected with this user.",
      });
    }

    const localFilePath = path.join(
      localMediaFolder,
      path.basename(message.mediaKey),
    );

    if (!fs.existsSync(localFilePath)) {
      return res.status(404).json({
        message: "Local media file not found.",
      });
    }

    res.type(message.mediaType === "image" ? "image/webp" : "video/mp4");

    return res.sendFile(localFilePath);
  } catch (error) {
    console.error("Local media error:", error);

    return res.status(500).json({
      message: "Failed to load local media.",
    });
  }
});
router.get("/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const myId = req.user._id.toString();

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        message: "Invalid user ID.",
      });
    }

    const connection = await ConnectionRequest.findOne({
      status: "accepted",
      $or: [
        { sender: myId, receiver: userId },
        { sender: userId, receiver: myId },
      ],
    });

    if (!connection) {
      return res.status(403).json({
        message: "You are not connected with this user.",
      });
    }

    const messages = await Message.find({
        deletedFor: { $ne: myId },
      $or: [
        { sender: myId, receiver: userId },
        { sender: userId, receiver: myId },
      ],
    })
      .populate("sender", "name username profilePicture")
      .populate("receiver", "name username profilePicture")
      .sort({ createdAt: 1 });

    res.status(200).json({ messages });
  } catch (error) {
    console.error("Fetch messages error:", error);

    res.status(500).json({
      message: "Failed to fetch messages.",
    });
  }
});

module.exports = router;

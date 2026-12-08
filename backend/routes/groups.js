const express = require("express");
const mongoose = require("mongoose");
const Group = require("../models/Group");
const GroupMessage = require("../models/GroupMessage");
const User = require("../models/User");
const ConnectionRequest = require("../models/ConnectionRequest");
const authMiddleware = require("../middleware/authMiddleware");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const wasabi = require("../config/wasabi");
const {
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const compressImage = require("../utils/compressImage");
const compressVideo = require("../utils/compressVideo");
const sendPushNotification = require("../utils/pushNotification");

router.use(authMiddleware);
router.delete("/:groupId", async (req, res) => {
  try {
    const { groupId } = req.params;
    const myId = req.user._id.toString();

    if (!mongoose.Types.ObjectId.isValid(groupId)) {
      return res.status(400).json({
        message: "Invalid group ID.",
      });
    }

    const group = await Group.findById(groupId);

    if (!group) {
      return res.status(404).json({
        message: "Group not found.",
      });
    }

    const isMember = group.members.some(
      (memberId) => memberId.toString() === myId,
    );

    if (!isMember) {
      return res.status(403).json({
        message: "You are not a member of this group.",
      });
    }

    const io = req.app.get("io");

    // Admin deletes the group for everyone.
    if (group.admin.toString() === myId) {
      const groupMessages = await GroupMessage.find({
        group: groupId,
      });

      for (const message of groupMessages) {
        if (!message.mediaKey) continue;

        if (LOCAL_STORAGE) {
          const filePath = path.join(
            groupMediaFolder,
            path.basename(message.mediaKey),
          );

          if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
          }
        } else {
          await wasabi.send(
            new DeleteObjectCommand({
              Bucket: process.env.WASABI_BUCKET,
              Key: message.mediaKey,
            }),
          );
        }
      }

      if (group.groupPictureKey) {
        const picturePath = path.join(
          groupPictureFolder,
          path.basename(group.groupPictureKey),
        );

        if (fs.existsSync(picturePath)) {
          fs.unlinkSync(picturePath);
        }
      }

      await GroupMessage.deleteMany({ group: groupId });
      await Group.findByIdAndDelete(groupId);

      if (io) {
        group.members.forEach((memberId) => {
          io.to(`user:${memberId}`).emit("group_deleted", {
            groupId,
          });
        });
      }

      return res.status(200).json({
        message: "Group deleted successfully.",
      });
    }

    // Other members leave only for themselves.
    group.members = group.members.filter(
      (memberId) => memberId.toString() !== myId,
    );

    await group.save();

    if (io) {
      io.to(`user:${myId}`).emit("group_left", {
        groupId,
      });
    }

    return res.status(200).json({
      message: "You left the group successfully.",
    });
  } catch (error) {
    console.error("Delete/leave group error:", error);

    return res.status(500).json({
      message: "Failed to delete or leave group.",
    });
  }
});
const LOCAL_STORAGE = process.env.LOCAL_STORAGE === "true";
const uploadFolder = path.join(__dirname, "../uploads/temp");
const groupPictureFolder = path.join(__dirname, "../uploads/group-pictures");
const groupMediaFolder = path.join(__dirname, "../uploads/group-media");

fs.mkdirSync(groupMediaFolder, { recursive: true });
fs.mkdirSync(uploadFolder, { recursive: true });
fs.mkdirSync(groupPictureFolder, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadFolder);
  },
  filename: (req, file, cb) => {
    cb(null, `${crypto.randomUUID()}${path.extname(file.originalname)}`);
  },
});

const groupPictureStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, groupPictureFolder);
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
    cb(new Error("This file type is not supported."));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024,
  },
});

const groupPictureUpload = multer({
  storage: groupPictureStorage,
  fileFilter: (req, file, cb) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Group picture must be JPG, PNG or WEBP."));
    }
  },
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

router.post("/", (req, res) => {
  groupPictureUpload.single("groupPicture")(req, res, async (uploadError) => {
    if (uploadError) {
      return res.status(400).json({
        message:
          uploadError.code === "LIMIT_FILE_SIZE"
            ? "Group picture must not exceed 5 MB."
            : uploadError.message,
      });
    }

    let uploadedPath = req.file?.path;
    let compressedPath = null;
    let keepGroupPicture = false;

    try {
      const { name } = req.body;
      let members = req.body.members;

      const groupName = name?.trim();

      if (!groupName) {
        return res.status(400).json({
          message: "Group name is required",
        });
      }

      if (groupName.length > 50) {
        return res.status(400).json({
          message: "Group name cannot exceed 50 characters",
        });
      }

      if (typeof members === "string") {
        try {
          members = JSON.parse(members);
        } catch {
          return res.status(400).json({
            message: "Invalid members data",
          });
        }
      }

      if (!Array.isArray(members) || members.length === 0) {
        return res.status(400).json({
          message: "Select at least one member",
        });
      }

      const adminId = req.user._id.toString();

      const memberIds = [...new Set(members.map((id) => id.toString()))].filter(
        (id) => id !== adminId,
      );

      if (memberIds.length === 0) {
        return res.status(400).json({
          message: "Select at least one other member",
        });
      }

      const invalidId = memberIds.some(
        (id) => !mongoose.Types.ObjectId.isValid(id),
      );

      if (invalidId) {
        return res.status(400).json({
          message: "One or more member IDs are invalid",
        });
      }

      const existingUsers = await User.find({
        _id: { $in: memberIds },
      }).select("_id");

      if (existingUsers.length !== memberIds.length) {
        return res.status(400).json({
          message: "One or more selected users do not exist",
        });
      }

      const acceptedConnections = await ConnectionRequest.find({
        status: "accepted",
        $or: [
          {
            sender: req.user._id,
            receiver: { $in: memberIds },
          },
          {
            receiver: req.user._id,
            sender: { $in: memberIds },
          },
        ],
      }).select("sender receiver");

      const acceptedIds = new Set();

      acceptedConnections.forEach((connection) => {
        const senderId = connection.sender.toString();
        const receiverId = connection.receiver.toString();

        acceptedIds.add(senderId === adminId ? receiverId : senderId);
      });

      const allConnected = memberIds.every((id) => acceptedIds.has(id));

      if (!allConnected) {
        return res.status(403).json({
          message: "You can only add accepted connections to a group",
        });
      }

      let groupPictureKey = "";

      if (req.file) {
        compressedPath = path.join(
          groupPictureFolder,
          `${crypto.randomUUID()}.webp`,
        );

        await compressImage(uploadedPath, compressedPath);

        fs.unlinkSync(uploadedPath);
        uploadedPath = null;

        groupPictureKey = path.basename(compressedPath);
      }

      const group = await Group.create({
        name: groupName,
        admin: req.user._id,
        members: [req.user._id, ...memberIds],
        groupPictureKey,
      });

      keepGroupPicture = true;

      const populatedGroup = await Group.findById(group._id)
        .populate("admin", "name username profilePicture")
        .populate("members", "name username profilePicture");

      const io = req.app.get("io");

      if (io) {
        populatedGroup.members.forEach((member) => {
          io.to(`user:${member._id}`).emit("new_group", populatedGroup);
        });
      }

      return res.status(201).json({
        message: "Group created successfully",
        group: populatedGroup,
      });
    } catch (error) {
      console.error("Create group error:", error);

      return res.status(500).json({
        message: "Failed to create group",
      });
    } finally {
      for (const filePath of [
        uploadedPath,
        keepGroupPicture ? null : compressedPath,
      ]) {
        if (filePath && fs.existsSync(filePath)) {
          try {
            fs.unlinkSync(filePath);
          } catch (cleanupError) {
            console.error("Group picture cleanup error:", cleanupError.message);
          }
        }
      }
    }
  });
});

router.get("/", async (req, res) => {
  try {
    const groups = await Group.find({
      members: req.user._id,
    })
      .populate("admin", "name username profilePicture")
      .populate("members", "name username profilePicture")
      .sort({ updatedAt: -1 });

    return res.status(200).json({
      groups,
    });
  } catch (error) {
    console.error("Fetch groups error:", error);

    return res.status(500).json({
      message: "Failed to fetch groups",
    });
  }
});

router.patch("/:groupId", (req, res) => {
  groupPictureUpload.single("groupPicture")(req, res, async (uploadError) => {
    if (uploadError) {
      return res.status(400).json({
        message: uploadError.message,
      });
    }

    let uploadedPath = req.file?.path;
    let compressedPath = null;
    let keepPicture = false;
    try {
      const { groupId } = req.params;
      const myId = req.user._id.toString();
      const { name, description } = req.body;

      if (!mongoose.Types.ObjectId.isValid(groupId)) {
        return res.status(400).json({
          message: "Invalid group ID.",
        });
      }

      const group = await Group.findById(groupId);

      if (!group) {
        return res.status(404).json({
          message: "Group not found.",
        });
      }

      if (group.admin.toString() !== myId) {
        return res.status(403).json({
          message: "Only the group admin can edit group information.",
        });
      }

      if (name !== undefined) {
        const groupName = name.trim();

        if (!groupName || groupName.length > 50) {
          return res.status(400).json({
            message: "Group name must be between 1 and 50 characters.",
          });
        }

        group.name = groupName;
      }

      if (description !== undefined) {
        const groupDescription = description.trim();

        if (groupDescription.length > 200) {
          return res.status(400).json({
            message: "Description cannot exceed 200 characters.",
          });
        }

        group.description = groupDescription;
      }

      let oldPictureKey = "";

      if (req.file) {
        compressedPath = path.join(
          groupPictureFolder,
          `${crypto.randomUUID()}.webp`,
        );

        await compressImage(uploadedPath, compressedPath);

        oldPictureKey = group.groupPictureKey;
        group.groupPictureKey = path.basename(compressedPath);
      }

      await group.save();
      if (req.file) {
        keepPicture = true;
      }
      if (oldPictureKey) {
        const oldPicturePath = path.join(
          groupPictureFolder,
          path.basename(oldPictureKey),
        );

        if (fs.existsSync(oldPicturePath)) {
          fs.unlinkSync(oldPicturePath);
        }
      }

      const populatedGroup = await Group.findById(group._id)
        .populate("admin", "name username profilePicture")
        .populate("members", "name username profilePicture");

      const io = req.app.get("io");

      if (io) {
        populatedGroup.members.forEach((member) => {
          io.to(`user:${member._id}`).emit("updated_group", populatedGroup);
        });
      }

      return res.status(200).json({
        message: "Group updated successfully.",
        group: populatedGroup,
      });
    } catch (error) {
      console.error("Update group error:", error);

      return res.status(500).json({
        message: "Failed to update group.",
      });
    } finally {
      for (const filePath of [
        uploadedPath,
        keepPicture ? null : compressedPath,
      ]) {
        if (filePath && fs.existsSync(filePath)) {
          try {
            fs.unlinkSync(filePath);
          } catch (cleanupError) {
            console.error("Group picture cleanup error:", cleanupError.message);
          }
        }
      }
    }
  });
});

router.get("/:groupId/messages", async (req, res) => {
  try {
    const { groupId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(groupId)) {
      return res.status(400).json({
        message: "Invalid group ID",
      });
    }

    const group = await Group.findOne({
      _id: groupId,
      members: req.user._id,
    });

    if (!group) {
      return res.status(404).json({
        message: "Group not found or access denied",
      });
    }

    const messages = await GroupMessage.find({
      group: groupId,
    })
      .populate("sender", "name username profilePicture")
      .sort({ createdAt: 1 });

    return res.status(200).json({ messages });
  } catch (error) {
    console.error("Fetch group messages error:", error);

    return res.status(500).json({
      message: "Failed to fetch group messages",
    });
  }
});

router.post("/:groupId/messages", async (req, res) => {
  try {
    const { groupId } = req.params;
    const text = req.body.text?.trim();

    if (!mongoose.Types.ObjectId.isValid(groupId)) {
      return res.status(400).json({
        message: "Invalid group ID",
      });
    }

    if (!text) {
      return res.status(400).json({
        message: "Message cannot be empty",
      });
    }

    if (text.length > 5000) {
      return res.status(400).json({
        message: "Message cannot exceed 5000 characters",
      });
    }

    const group = await Group.findOne({
      _id: groupId,
      members: req.user._id,
    });

    if (!group) {
      return res.status(404).json({
        message: "Group not found or access denied",
      });
    }

    const message = await GroupMessage.create({
      group: groupId,
      sender: req.user._id,
      text,
    });

    const populatedMessage = await GroupMessage.findById(message._id).populate(
      "sender",
      "name username profilePicture",
    );

    group.members.forEach((memberId) => {
      if (memberId.toString() === req.user._id.toString()) return;

      sendPushNotification(memberId, {
        title: group.name,
        body: `${populatedMessage.sender.name}: ${text}`.slice(0, 100),
url: "/chat",      }).catch((error) => {
        console.error("Group push notification failed:", error.message);
      });
    });

    const io = req.app.get("io");

    if (io) {
      group.members.forEach((memberId) => {
        io.to(`user:${memberId.toString()}`).emit(
          "new_group_message",
          populatedMessage,
        );
      });
    }

    return res.status(201).json({
      message: "Group message sent successfully",
      groupMessage: populatedMessage,
    });
  } catch (error) {
    console.error("Send group message error:", error);

    return res.status(500).json({
      message: "Failed to send group message",
    });
  }
});

router.post("/:groupId/upload", (req, res) => {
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
      const { groupId } = req.params;
      const myId = req.user._id.toString();

      if (!mongoose.Types.ObjectId.isValid(groupId)) {
        return res.status(400).json({ message: "Invalid group ID." });
      }

      if (!req.file) {
        return res.status(400).json({ message: "Please select a file." });
      }

      const group = await Group.findOne({
        _id: groupId,
        members: myId,
      });

      if (!group) {
        return res.status(403).json({
          message: "You are not a member of this group.",
        });
      }

      const isImage = req.file.mimetype.startsWith("image/");
      const isVideo = req.file.mimetype.startsWith("video/");
      const mediaType = isImage ? "image" : isVideo ? "video" : "file";

      const extension = isImage
        ? ".webp"
        : isVideo
          ? ".mp4"
          : path.extname(req.file.originalname).toLowerCase();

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

        const localFilePath = path.join(groupMediaFolder, localFileName);

        fs.renameSync(compressedPath, localFilePath);
        compressedPath = null;
      } else {
        wasabiKey = `media/group-${mediaType}s/${crypto.randomUUID()}${extension}`;

        await wasabi.send(
          new PutObjectCommand({
            Bucket: process.env.WASABI_BUCKET,
            Key: wasabiKey,
            Body: fs.createReadStream(compressedPath),
            ContentType: contentType,
          }),
        );
      }

      const groupMessage = await GroupMessage.create({
        group: groupId,
        sender: myId,
        text: "",
        mediaType,
        mediaKey: LOCAL_STORAGE ? localFileName : wasabiKey,
        mediaUrl: "",
        mediaName: req.file.originalname,
        mediaMimeType: req.file.mimetype,
        mediaSize: req.file.size,
      });

      const populatedMessage = await GroupMessage.findById(groupMessage._id)
        .populate("sender", "name username profilePicture")
        .populate("group", "name members");

      group.members.forEach((memberId) => {
        if (memberId.toString() === myId) return;

        sendPushNotification(memberId, {
          title: group.name,
          body: `${populatedMessage.sender.name} sent a ${mediaType}`,
          url: "/",
        }).catch((error) => {
          console.error("Group media push notification failed:", error.message);
        });
      });

      const io = req.app.get("io");

      if (io) {
        group.members.forEach((memberId) => {
          io.to(`user:${memberId.toString()}`).emit(
            "new_group_message",
            populatedMessage,
          );
        });
      }

      return res.status(201).json({
        message: "Group media sent successfully.",
        groupMessage: populatedMessage,
      });
    } catch (error) {
      console.error("Group media upload error:", error);

      if (wasabiKey) {
        try {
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
        const localFilePath = path.join(groupMediaFolder, localFileName);

        if (fs.existsSync(localFilePath)) {
          fs.unlinkSync(localFilePath);
        }
      }

      return res.status(500).json({
        message: "Failed to upload group media.",
      });
    } finally {
      for (const filePath of [uploadedPath, compressedPath]) {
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

router.get("/:groupId/picture-url", async (req, res) => {
  try {
    const { groupId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(groupId)) {
      return res.status(400).json({
        message: "Invalid group ID.",
      });
    }

    const group = await Group.findOne({
      _id: groupId,
      members: req.user._id,
    });

    if (!group) {
      return res.status(404).json({
        message: "Group not found or access denied.",
      });
    }

    if (!group.groupPictureKey) {
      return res.status(404).json({
        message: "Group picture not found.",
      });
    }

    return res.status(200).json({
      pictureUrl: `http://localhost:5000/uploads/group-pictures/${encodeURIComponent(
        group.groupPictureKey,
      )}`,
    });
  } catch (error) {
    console.error("Group picture URL error:", error);

    return res.status(500).json({
      message: "Failed to generate group picture URL.",
    });
  }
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

    const message = await GroupMessage.findById(messageId);

    if (!message || !message.mediaKey) {
      return res.status(404).json({
        message: "Group media not found.",
      });
    }

    const group = await Group.findOne({
      _id: message.group,
      members: myId,
    });

    if (!group) {
      return res.status(403).json({
        message: "You are not allowed to access this media.",
      });
    }

    if (LOCAL_STORAGE) {
      return res.status(200).json({
        mediaUrl: `/api/groups/media/${message._id}/file`,
        localStorage: true,
      });
    }

    const contentType =
      message.mediaMimeType ||
      (message.mediaType === "image"
        ? "image/webp"
        : message.mediaType === "video"
          ? "video/mp4"
          : "application/octet-stream");

    const command = new GetObjectCommand({
      Bucket: process.env.WASABI_BUCKET,
      Key: message.mediaKey,
      ResponseContentType: contentType,
      ResponseContentDisposition: `inline; filename="${path.basename(message.mediaName || "media")}"`,
    });

    const signedUrl = await getSignedUrl(wasabi, command, {
      expiresIn: 300,
    });

    return res.status(200).json({
      mediaUrl: signedUrl,
      localStorage: false,
      expiresIn: 300,
    });
  } catch (error) {
    console.error("Group media URL error:", error);

    return res.status(500).json({
      message: "Failed to generate group media URL.",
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

    const message = await GroupMessage.findById(messageId);

    if (!message || !message.mediaKey) {
      return res.status(404).json({
        message: "Group media not found.",
      });
    }

    const group = await Group.findOne({
      _id: message.group,
      members: myId,
    });

    if (!group) {
      return res.status(403).json({
        message: "You are not allowed to access this file.",
      });
    }

    const localFilePath = path.join(
      groupMediaFolder,
      path.basename(message.mediaKey),
    );

    if (!fs.existsSync(localFilePath)) {
      return res.status(404).json({
        message: "Local media file not found.",
      });
    }

    res.type(
      message.mediaMimeType ||
        (message.mediaType === "image"
          ? "image/webp"
          : message.mediaType === "video"
            ? "video/mp4"
            : "application/octet-stream"),
    );

    return res.sendFile(localFilePath);
  } catch (error) {
    console.error("Group local media error:", error);

    return res.status(500).json({
      message: "Failed to load group media.",
    });
  }
});
module.exports = router;

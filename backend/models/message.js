
const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    receiver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    text: {
      type: String,
      default: "",
      trim: true,
      maxlength: 5000,
    },

    mediaType: {
      type: String,
      enum: ["image", "video", "file", null],
      default: null,
    },

    mediaMimeType: {
      type: String,
      default: "",
    },

    mediaSize: {
      type: Number,
      default: 0,
    },

    mediaUrl: {
      type: String,
      default: "",
    },

    mediaName: {
      type: String,
      default: "",
    },

    isRead: {
      type: Boolean,
      default: false,
    },

    isWhisper: {
      type: Boolean,
      default: false,
    },

    viewedAt: {
      type: Date,
      default: null,
    },

    expiresAt: {
      type: Date,
      default: null,
    },

    mediaKey: {
      type: String,
      default: "",
    },

    deletedFor: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    isDeletedForEveryone: {
      type: Boolean,
      default: false,
    },
    isForwarded: {
  type: Boolean,
  default: false,
},

originalSender: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "User",
  default: null,
},
  },
  { timestamps: true },
);

messageSchema.index(
  { expiresAt: 1 },
  {
    expireAfterSeconds: 0,
    partialFilterExpression: {
      isWhisper: true,
      expiresAt: { $type: "date" },
    },
  },
);

module.exports = mongoose.model("Message", messageSchema);

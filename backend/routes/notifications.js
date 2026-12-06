
const express = require("express");
const PushSubscription = require("../models/PushSubscription");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authMiddleware);
router.get("/public-key", (req, res) => {
  const publicKey = process.env.VAPID_PUBLIC_KEY;

  if (!publicKey) {
    return res.status(503).json({
      message: "Push notifications are not configured on the server.",
    });
  }

  res.status(200).json({ publicKey });
});
router.post("/subscribe", async (req, res) => {
  try {
    const { endpoint, keys } = req.body;

    if (!endpoint || !keys?.p256dh || !keys?.auth) {
      return res.status(400).json({
        message: "Invalid push subscription.",
      });
    }

    await PushSubscription.findOneAndUpdate(
      { endpoint },
      {
        user: req.user._id,
        endpoint,
        keys: {
          p256dh: keys.p256dh,
          auth: keys.auth,
        },
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
      }
    );

    res.status(201).json({
      message: "Push subscription saved successfully.",
    });
  } catch (error) {
    console.error("Push subscription error:", error.message);

    res.status(500).json({
      message: "Failed to save push subscription.",
    });
  }
});

router.delete("/unsubscribe", async (req, res) => {
  try {
    const { endpoint } = req.body;

    if (!endpoint) {
      return res.status(400).json({
        message: "Subscription endpoint is required.",
      });
    }

    await PushSubscription.deleteOne({
      user: req.user._id,
      endpoint,
    });

    res.status(200).json({
      message: "Push subscription removed.",
    });
  } catch (error) {
    console.error("Unsubscribe error:", error.message);

    res.status(500).json({
      message: "Failed to remove subscription.",
    });
  }
});

module.exports = router;

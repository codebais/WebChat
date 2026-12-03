
const webpush = require("web-push");
const PushSubscription = require("../models/PushSubscription");

webpush.setVapidDetails(
  process.env.VAPID_SUBJECT,
  process.env.VAPID_PUBLIC_KEY,
  process.env.VAPID_PRIVATE_KEY
);

const sendPushNotification = async (userId, payload) => {
  const subscriptions = await PushSubscription.find({ user: userId });

  console.log("Push notification target:", userId.toString());
  console.log("Subscriptions found:", subscriptions.length);

  if (subscriptions.length === 0) {
    console.log("No push subscription found for this user.");
    return;
  }

  await Promise.all(
    subscriptions.map(async (subscription) => {
      try {
        const response = await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: subscription.keys,
          },
          JSON.stringify(payload)
        );

        console.log("Push notification sent successfully:", response.statusCode);
      } catch (error) {
        console.error("Push notification delivery failed:", {
          statusCode: error.statusCode,
          message: error.message,
          body: error.body,
        });

        if (error.statusCode === 404 || error.statusCode === 410) {
          await PushSubscription.deleteOne({
            _id: subscription._id,
          });

          console.log("Expired push subscription deleted.");
        }
      }
    })
  );
};

module.exports = sendPushNotification;

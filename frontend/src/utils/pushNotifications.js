
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const urlBase64ToUint8Array = (base64String) => {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);

  return Uint8Array.from(rawData, (char) => char.charCodeAt(0));
};

const isSupported = () =>
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

const apiRequest = async (path, options = {}) => {
  const token = localStorage.getItem("token");

  if (!token) {
    throw new Error("Please log in first.");
  }

  const response = await fetch(`${API_URL}/api/notifications${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Notification request failed.");
  }

  return data;
};

const usesKey = (subscription, key) => {
  const current = subscription.options?.applicationServerKey;
  if (!current) return false;

  const bytes = new Uint8Array(current);
  return bytes.length === key.length && bytes.every((b, i) => b === key[i]);
};

const subscribeAndSave = async () => {
  await navigator.serviceWorker.register("/sw.js");

  const registration = await navigator.serviceWorker.ready;

  const { publicKey } = await apiRequest("/public-key");
  const applicationServerKey = urlBase64ToUint8Array(publicKey);

  let subscription = await registration.pushManager.getSubscription();

  if (subscription && !usesKey(subscription, applicationServerKey)) {
    await subscription.unsubscribe();
    subscription = null;
  }

  subscription ||= await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey,
  });

  return apiRequest("/subscribe", {
    method: "POST",
    body: JSON.stringify(subscription),
  });
};

export const enablePushNotifications = async () => {
  if (!window.isSecureContext) {
    throw new Error("Push notifications need HTTPS (or localhost).");
  }

  if (!isSupported()) {
    throw new Error(
      "Push notifications are not supported here. On iPhone, add the app to the Home Screen first."
    );
  }

  const permission = await Notification.requestPermission();

  if (permission !== "granted") {
    throw new Error(
      "Notification permission was not granted. Allow it in your browser's site settings."
    );
  }

  return subscribeAndSave();
};

export const syncPushSubscription = async () => {
  if (!isSupported() || Notification.permission !== "granted") return;

  await subscribeAndSave();
};

export const disablePushNotifications = async () => {
  if (!isSupported()) return;

  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();

  if (!subscription) return;

  const { endpoint } = subscription;
  await subscription.unsubscribe();

  await apiRequest("/unsubscribe", {
    method: "DELETE",
    body: JSON.stringify({ endpoint }),
  });
};

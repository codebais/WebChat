
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let data;

  try {
    data = event.data.json();
  } catch {
    data = { title: "WebChat", body: event.data.text() };
  }

  const options = {
    body: data.body || "You have a new message.",
    icon: "/icon-192.png",
    data: { url: data.url || "/chat" },
  };

  event.waitUntil(
    self.registration.showNotification(data.title || "WebChat", options),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const url = new URL(
    event.notification.data?.url || "/chat",
    self.location.origin,
  ).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (windows) => {
        const match = windows.find((client) => client.url === url);
        if (match) return match.focus();

        if (windows.length > 0) {
          const client = await windows[0].focus();
          return client.navigate(url).catch(() => self.clients.openWindow(url));
        }

        return self.clients.openWindow(url);
      }),
  );
});

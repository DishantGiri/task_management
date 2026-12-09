/* Taskquay Service Worker — Native Web Push Popout Notifications */

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload = {
    id: "taskquay-notif",
    title: "Taskquay Notification",
    body: "You have a new update.",
    link: "/inbox",
  };

  try {
    const parsed = event.data.json();
    payload = {
      id: parsed.id || payload.id,
      title: parsed.title || payload.title,
      body: parsed.body || parsed.message || payload.body,
      link: parsed.link || payload.link,
    };
  } catch {
    payload.body = event.data.text() || payload.body;
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/logo-icon.svg",
      badge: "/logo-icon.svg",
      tag: `taskquay-${payload.id}`,
      renotify: true,
      data: { link: payload.link, id: payload.id },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetLink = (event.notification.data && event.notification.data.link) || "/inbox";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            client.focus();
            if ("navigate" in client && targetLink) {
              client.navigate(targetLink).catch(() => {});
            }
            return;
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetLink);
        }
      })
  );
});

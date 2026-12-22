self.addEventListener("push", (event) => {
  const payload = (() => {
    try {
      return event.data ? event.data.json() : {};
    } catch {
      return { body: event.data?.text() || "You have a class reminder." };
    }
  })();

  event.waitUntil(self.registration.showNotification(payload.title || "Campus Guide AI", {
    body: payload.body || "You have a class reminder.",
    icon: "/favicon.svg",
    badge: "/favicon.svg",
    data: { url: payload.url || "/schedule" },
    tag: payload.tag,
    renotify: false,
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/schedule", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    const existing = clients.find((client) => new URL(client.url).origin === self.location.origin);
    if (existing) return existing.focus().then(() => existing.navigate(url));
    return self.clients.openWindow(url);
  }));
});

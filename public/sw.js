// Shows alerts sent by the worker, and opens the story when one is tapped.
self.addEventListener("push", (event) => {
  const { title, body, url } = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.showNotification(title || "Opportunity Tracker", { body: body || "", icon: "/icon-192.png", tag: url || "alert", data: { url: url || "/" } }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.url, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then((windows) => (windows[0] ? windows[0].focus().then((w) => w.navigate(url)) : self.clients.openWindow(url))),
  );
});

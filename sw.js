// The owner app's service worker (docs/build/SPEC.md section 10): it lets the app install to a phone or
// laptop home screen, and shows the owner's alerts (section 8, task 7g-2): a call that landed or a move
// that needs their yes, each with its call's rosette. It keeps nothing offline: every page and every
// figure comes fresh from the server, so the tree is never an old copy.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => { /* the network answers every request */ });

// lib/owner_push.js pushMessage: { title, body, tag, url, icon }
self.addEventListener("push", (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch { m = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(m.title || "Hubris", {
    body: m.body || "", icon: m.icon || "/assets/app-icon-180.png", badge: "/assets/app-icon-180.png",
    tag: m.tag || undefined, data: { url: m.url || "/app#calls" },
  }));
});

// a tap opens the app on The Calls, in the window already open when there is one
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/app#calls", self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((open) => {
    const app = open.find((c) => new URL(c.url).pathname === "/app");
    if (!app) return self.clients.openWindow(url);
    return app.focus().then((c) => (c && c.navigate ? c.navigate(url) : c)).catch(() => self.clients.openWindow(url));
  }));
});

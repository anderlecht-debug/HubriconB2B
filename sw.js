// The owner app's service worker (docs/build/SPEC.md section 10): it lets the app install to a phone or
// laptop home screen. It keeps nothing offline: every page and every figure comes fresh from the server,
// so the tree is never an old copy. Push notifications join it in task 7g.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => { /* the network answers every request */ });

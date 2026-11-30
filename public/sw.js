/* Kun app service worker: makes the merchant dashboard installable and shows a calm
   offline page when the connection drops. Pages and data always come from the network
   (never stale orders); only built files and icons are cached. */
const VERSION = "kun-v2";
const OFFLINE = "/app/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll([OFFLINE, "/app/icon-192.png"])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Pages: always the network; the offline page only when there is no connection.
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
    return;
  }

  // Built files (names change on every release) and app icons: cache first.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/app/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
  }
});

// Order notifications (sent by src/lib/push.ts).
self.addEventListener("push", (event) => {
  let msg = {};
  try {
    msg = event.data ? event.data.json() : {};
  } catch (e) {}
  const title = msg.title || "كُن";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: msg.body || "",
      icon: "/app/icon-192.png",
      badge: "/app/badge-96.png",
      tag: msg.tag,
      renotify: Boolean(msg.tag),
      lang: "ar",
      dir: "rtl",
      vibrate: [120, 60, 120],
      data: { url: msg.url || "/dashboard/orders" },
    })
  );
});

// Tapping the notification opens the order in the app (or the open dashboard tab).
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/dashboard/orders", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (new URL(c.url).origin === self.location.origin && "navigate" in c) {
          return c.focus().then(() => c.navigate(url));
        }
      }
      return self.clients.openWindow(url);
    })
  );
});

// ============================================================
//  FocusFlow — Service Worker
//  Handles caching for offline support & notification clicks.
// ============================================================

const CACHE_NAME = "focusflow-v1";
const ASSETS_TO_CACHE = [
  "/",
  "/static/index.html",
  "/static/app.js",
  "/static/icon-512.png",
  "/manifest.json",
];

// ── Install: Pre-cache shell assets ────────────────────
self.addEventListener("install", (event) => {
  console.log("[SW] Installing & caching shell...");
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
  self.skipWaiting();
});

// ── Activate: Clean up old caches ──────────────────────
self.addEventListener("activate", (event) => {
  console.log("[SW] Activating...");
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

// ── Fetch: Network-first, fallback to cache ────────────
self.addEventListener("fetch", (event) => {
  // Skip non-GET and API requests (always go to network)
  if (event.request.method !== "GET" || event.request.url.includes("/api/")) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Clone and cache good responses
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});

// ── Notification click: Focus or open the app ──────────
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes("/") && "focus" in client) {
          return client.focus();
        }
      }
      return clients.openWindow("/");
    })
  );
});

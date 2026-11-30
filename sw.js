// Offline cache. VERSION is rewritten by build.py on every build, which is what
// makes phones notice an update ("Update available. Tap to refresh.").
const VERSION = "2026-11-30T19:12-03:00";
const CACHE = "trip-" + VERSION;
const FILES = ["./", "index.html", "style.css", "app.js", "data.json", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("trip-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("message", (e) => { if (e.data === "skipWaiting") self.skipWaiting(); });

// Cache-first: the trip must work in a tent. New content arrives via a new VERSION.
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true }).then((hit) =>
      hit || (req.mode === "navigate" ? c.match("index.html") : null) || fetch(req)))
  );
});

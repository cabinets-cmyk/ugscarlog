// Keeps the logging page working with no signal: pages and scripts are served from the network
// when possible, and from this cache when not. Trips themselves are kept on the phone by core.js.
const CACHE = "vehlog-v1";
const SHELL = ["/", "/export", "/app.css", "/core.js", "/settings.js", "/vehicle.js", "/apple-touch-icon.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
  const key = e.request.mode === "navigate" ? (u.pathname.startsWith("/export") ? "/export" : u.pathname.startsWith("/print") ? u.pathname : "/") : e.request;
  e.respondWith(
    fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); } return r; })
      .catch(() => caches.match(key).then((m) => m || caches.match("/")))
  );
});

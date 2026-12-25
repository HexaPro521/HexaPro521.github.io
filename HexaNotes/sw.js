// Lets the site work offline: always prefers the network, so updates arrive at once,
// and falls back to the last copy that was seen.
const CACHE = "hexanotes";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(e.request);
        if (response.ok) await cache.put(e.request, response.clone());
        return response;
      } catch (error) {
        const saved = await cache.match(e.request, { ignoreSearch: true });
        if (saved) return saved;
        throw error;
      }
    })(),
  );
});

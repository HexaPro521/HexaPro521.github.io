// Lets the app start without the internet: it prefers the network, so that updates arrive at once,
// and falls back to the last copy.
const CACHE = "hexasim", FILES = ["./","hexasim.js","hexasim_bg.wasm","icon-192.png","icon-512.png","icon-maskable.png","icon.png","ios.js","manifest.webmanifest","pwa.js","snippets/hexasim-19f674b3de1e74a8/web/bridge.js","snippets/hexasim-3708637d95739881/web/bridge.js","snippets/hexasim-4b90fc8906f96e51/web/bridge.js","snippets/hexasim-549552dbf6b55fc8/web/bridge.js","snippets/hexasim-76d08c9c93c08d6c/web/bridge.js","snippets/hexasim-7c99d2931ca51b3b/web/bridge.js","snippets/hexasim-7e2485572b9a5be9/web/bridge.js","snippets/hexasim-99086e10492e89c0/web/bridge.js","snippets/hexasim-b3983bb5a909b141/web/bridge.js","snippets/hexasim-d2c43c1b6a68820f/web/bridge.js"];
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); });
self.addEventListener("activate", (e) => e.waitUntil(clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const r = await fetch(e.request);
      if (r.ok) await cache.put(e.request, r.clone());
      return r;
    } catch (error) {
      const saved = await cache.match(e.request, { ignoreSearch: true });
      if (saved) return saved;
      throw error;
    }
  })());
});

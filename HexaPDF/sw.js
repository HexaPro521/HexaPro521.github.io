// Lets the app start without the internet: it prefers the network, so that updates arrive at once,
// and falls back to the last copy.
const CACHE = "hexapdf", FILES = ["./","hexapdf.js","hexapdf_bg.wasm","icon-192.png","icon-512.png","icon-maskable.png","icon.png","ios.js","manifest.webmanifest","pwa.js","snippets/hexapdf-10ab4b1c52d711db/web/bridge.js","snippets/hexapdf-25251f44336f252f/web/bridge.js","snippets/hexapdf-31562041b027e134/web/bridge.js","snippets/hexapdf-84ca363ec0d673c9/web/bridge.js","snippets/hexapdf-e6a6f4a13babd466/web/bridge.js","snippets/hexapdf-f950b154aa800523/web/bridge.js"];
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

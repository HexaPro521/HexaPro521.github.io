// Lets the app start without the internet: it prefers the network, so that updates arrive at once,
// and falls back to the last copy.
const CACHE = "hexatools", FILES = ["./","hexatools.js","hexatools_bg.wasm","icon-192.png","icon-512.png","icon-maskable.png","icon.png","ios.js","manifest.webmanifest","pwa.js","snippets/hexatools-0875bcf0254cf082/web/bridge.js","snippets/hexatools-50af7f37e7e710fb/web/bridge.js","snippets/hexatools-6ae604d549375f99/web/bridge.js","snippets/hexatools-6d49f2a9d8e49dfe/web/bridge.js","snippets/hexatools-b703c365ed1b3b4a/web/bridge.js"];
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

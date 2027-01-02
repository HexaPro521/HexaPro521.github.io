// Lets the app start without the internet: it prefers the network, so that updates arrive at once,
// and falls back to the last copy.
const CACHE = "hexagrid", FILES = ["./","hexagrid.js","hexagrid_bg.wasm","icon-192.png","icon-512.png","icon-maskable.png","icon.png","ios.js","manifest.webmanifest","pwa.js","snippets/hexagrid-0f2a3eb0cb314766/web/bridge.js","snippets/hexagrid-11369231d06f5bb6/web/bridge.js","snippets/hexagrid-4132c09709484c7c/web/bridge.js","snippets/hexagrid-5b7b80b725b4d32a/web/bridge.js","snippets/hexagrid-65c64f8f344ce3a9/web/bridge.js","snippets/hexagrid-8ec52c88f7994de9/web/bridge.js","snippets/hexagrid-b931597b7260712d/web/bridge.js","snippets/hexagrid-c79f905e39949055/web/bridge.js","snippets/hexagrid-cba506d775921c49/web/bridge.js"];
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

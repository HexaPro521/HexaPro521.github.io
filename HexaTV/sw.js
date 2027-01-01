// Lets the app start without the internet: it prefers the network, so that updates arrive at once,
// and falls back to the last copy.
const CACHE = "hexatv", FILES = ["ios.js", "./","hexatv.js","hexatv_bg.wasm","hls-LICENSE.txt","hls.js","icon-192.png","icon-512.png","icon-maskable.png","icon.png","manifest.webmanifest","pwa.js","snippets/hexatv-3eb6c9631d712f64/web/bridge.js","snippets/hexatv-8d136a73b1702b79/web/bridge.js","snippets/hexatv-ec61f205eda29dd1/web/bridge.js"];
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

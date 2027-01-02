// Lets the app start without the internet: it prefers the network, so that updates arrive at once,
// and falls back to the last copy.
const CACHE = "hexacad", FILES = ["./","hexacad.js","hexacad_bg.wasm","icon-192.png","icon-512.png","icon-maskable.png","icon.png","ios.js","manifest.webmanifest","pwa.js","snippets/hexacad-7d7413fe4c36da8e/web/bridge.js","snippets/hexacad-95d14f8ea85b598b/web/bridge.js","snippets/hexacad-996bb6206b1ee1f8/web/bridge.js","snippets/hexacad-99d4b75c877b9c48/web/bridge.js","snippets/hexacad-b931c69a2384de97/web/bridge.js","snippets/hexacad-bf09ac6c0aaa8577/web/bridge.js","snippets/hexacad-db35ea3208df9f19/web/bridge.js"];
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

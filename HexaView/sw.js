// Lets the app start without the internet: it prefers the network, so that updates arrive at once,
// and falls back to the last copy.
const CACHE = "hexaview", FILES = ["ios.js", "./","hexaview.js","hexaview_bg.wasm","icon-192.png","icon-512.png","icon-maskable.png","icon.png","manifest.webmanifest","page.css","page.js","pwa.js","snippets/hexaview-2ae7ba9249bc6601/web/glue.js","snippets/hexaview-4ea50de80b2cf1aa/web/glue.js","snippets/hexaview-863bf52ef4cf4cce/web/glue.js","snippets/hexaview-8a7a766c4bfc9ebb/web/glue.js","snippets/hexaview-96e6d8525ba02f6e/web/glue.js","snippets/hexaview-ccea5bd3f71893da/web/glue.js"];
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

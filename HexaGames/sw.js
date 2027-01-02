// Lets the app start without the internet: it prefers the network, so that updates arrive at once,
// and falls back to the last copy.
const CACHE = "hexagames", FILES = ["./","hexagames.js","hexagames_bg.wasm","icon-192.png","icon-512.png","icon-maskable.png","icon.png","ios.js","manifest.webmanifest","pwa.js","snippets/hexagames-009d75af5e130dcb/web/bridge.js","snippets/hexagames-0ac830dc915e35ad/web/bridge.js","snippets/hexagames-12ae498de83f85ac/web/bridge.js","snippets/hexagames-20463efd5256c8e1/web/bridge.js","snippets/hexagames-3975185d9d9fd5cb/web/bridge.js","snippets/hexagames-624a3d32fc6541df/web/bridge.js","snippets/hexagames-6ba659fc6d23acc6/web/bridge.js","snippets/hexagames-7042616f45714ad9/web/bridge.js","snippets/hexagames-75f2a26504ae7d50/web/bridge.js","snippets/hexagames-799e460fe5412d77/web/bridge.js","snippets/hexagames-7d16178cd5793b5c/web/bridge.js","snippets/hexagames-7ec20799b190feb2/web/bridge.js","snippets/hexagames-7faa2729c8aa0ba6/web/bridge.js","snippets/hexagames-83a81210c01538ce/web/bridge.js","snippets/hexagames-a10a743174355cdb/web/bridge.js","snippets/hexagames-b3d78688321b444a/web/bridge.js","snippets/hexagames-b9d38d761f9c8f04/web/bridge.js","snippets/hexagames-bf2e73f9d51b38cc/web/bridge.js","snippets/hexagames-d912cf3ca9501786/web/bridge.js","snippets/hexagames-dc99d47f3beda9bc/web/bridge.js","snippets/hexagames-de0b15cc2e4582f9/web/bridge.js","snippets/hexagames-ed2aaaa57e93496d/web/bridge.js","snippets/hexagames-f88ef1e02f431cd8/web/bridge.js"];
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

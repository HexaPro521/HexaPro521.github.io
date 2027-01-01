// Lets the app start without the internet: it prefers the network, so that updates arrive at once,
// and falls back to the last copy.
const CACHE = "hexaforms", FILES = ["ios.js", "./","hexaforms.js","hexaforms_bg.wasm","icon-192.png","icon-512.png","icon-maskable.png","icon.png","manifest.webmanifest","pwa.js","snippets/hexaforms-1bee12f551154dfa/web/bridge.js","snippets/hexaforms-33563310622af00a/web/bridge.js","snippets/hexaforms-5671c231e7b8ff81/web/bridge.js","snippets/hexaforms-58367b3078290cff/web/bridge.js","snippets/hexaforms-5e1ab112ed09d943/web/bridge.js"];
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

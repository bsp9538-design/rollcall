const cacheName = "rollcall-shell-__VERSION__";
const base = new URL(self.registration.scope).pathname;
const files = __ASSETS__.map((path) => base + path.slice(1));
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(
          files.map((path) => new Request(path, { cache: "reload" })),
        ),
      ),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith("rollcall-shell-") && name !== cacheName)
          await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  const path = url.pathname === base ? base + "index.html" : url.pathname;
  if (!files.includes(path)) return;
  event.respondWith(
    caches
      .open(cacheName)
      .then(async (cache) => (await cache.match(path)) ?? fetch(req)),
  );
});

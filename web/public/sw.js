// The build replaces this list. Never cache data, fetches with user credentials,
// document URLs, authentication responses or anything supplied by an API.
const files = /*BUILD*/ [];
const prefix = "datimt-shell-";
const nameOfCache = prefix + "local-version";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      if (!files.length) return;
      const cache = await caches.open(nameOfCache);
      try {
        await Promise.all(
          files.map(async (path) => {
            const res = await fetch(path, {
              credentials: "omit",
              cache: "no-cache",
              redirect: "error",
            });
            if (!res.ok) throw Error(path);
            if (path === "/index.html") {
              const html = await res.clone().text();
              if (
                !files
                  .filter((f) => f.startsWith("/assets/"))
                  .every((f) => html.includes(f))
              )
                throw Error("Version mismatch");
            }
            await cache.put(path, res);
          }),
        );
        await self.skipWaiting();
      } catch (err) {
        await caches.delete(nameOfCache);
        throw err;
      }
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) {
        if (k.startsWith(prefix) && k !== nameOfCache) await caches.delete(k);
      }
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  const path =
    req.mode === "navigate" && url.pathname === "/"
      ? "/index.html"
      : url.pathname;
  if (!files.includes(path)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(nameOfCache);
      return (await cache.match(path)) || fetch(req);
    })(),
  );
});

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

// Every Web Push results in a visible notification. Only allow known app destinations.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data.json();
  } catch {}
  const tab = ["projects", "docs", "stock", "money", "clock"].includes(
    data?.tab,
  )
    ? data.tab
    : "projects";
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data?.title || "IMT Management", {
        body: data?.body || "Mở IMT để xem thông báo mới.",
        icon: "/icon-192.png",
        lang: "vi",
        ...(data?.due === true && tab === "stock"
          ? {
              vibrate: [650, 140, 620, 180, 540, 180, 650, 140, 620, 160, 520],
              tag: "imt-return",
              renotify: true,
              requireInteraction: true,
            }
          : {}),
        data: { tab },
      }),
      self.clients.matchAll({ type: "window" }).then((windows) => {
        for (const w of windows) w.postMessage({ type: "imt-refresh" });
      }),
    ]),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const tab = event.notification.data?.tab;
  const target = new URL("/", self.location.origin);
  if (["projects", "docs", "stock", "money", "clock"].includes(tab))
    target.searchParams.set("tab", tab);
  event.waitUntil(self.clients.openWindow(target.href));
});
self.addEventListener("message", (event) => {
  if (event.data === "clear-notices")
    event.waitUntil(
      self.registration
        .getNotifications()
        .then((all) => all.forEach((n) => n.close())),
    );
});

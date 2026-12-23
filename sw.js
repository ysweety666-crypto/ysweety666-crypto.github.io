// Glamora — بيستقبل الإشعارات حتى لو التطبيق مسكّر
const CACHE = "glamora-v2";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

// تسريع: ملفات التطبيق (اللي اسمها فيه بصمة وما بتتغير) بتنحفظ على الجهاز وبتفتح فوراً.
// الصفحات نفسها: من النت أول، ولو النت بطيء/مقطوع بنفتح آخر نسخة محفوظة.
// طلبات قاعدة البيانات وأي موقع ثاني ما بنلمسها أبداً.
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }
  if (req.mode === "navigate" || url.pathname.endsWith(".txt")) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; });
      const slow = new Promise((r) => setTimeout(r, 1200));
      const winner = await Promise.race([net.catch(() => null), slow.then(() => "slow")]);
      if (winner && winner !== "slow") return winner;
      const hit = await c.match(req, { ignoreSearch: true });
      return hit || net;
    })());
  }
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Glamora", body: e.data ? e.data.text() : "" }; }
  const jobs = [
    self.registration.showNotification(d.title || "Glamora", {
      body: d.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: d.tag || undefined,
      renotify: !!d.tag,
      dir: "rtl",
      lang: "ar",
      data: { url: d.url || "/" },
    }),
  ];
  if (typeof d.badge === "number" && self.navigator && "setAppBadge" in self.navigator) {
    jobs.push(d.badge > 0 ? self.navigator.setAppBadge(d.badge).catch(() => {}) : self.navigator.clearAppBadge().catch(() => {}));
  }
  e.waitUntil(Promise.all(jobs));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          c.navigate(url).catch(() => {});
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});

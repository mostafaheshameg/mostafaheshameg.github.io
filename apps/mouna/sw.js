/* App shell - offline first. Bump VERSION and RUNTIME on every deploy. */
const VERSION = "mouna-v97-v202612121234";
const RUNTIME = "mouna-rt-v50";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg", "./icon-192.png", "./badge-96.png", "./icon-512.png", "./icon-maskable-512.png", "/mh-extras.js?v=2", "/mh-notify.js?v=3", "/mh-admin.js?v=1"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => Promise.allSettled(SHELL.map((f) => c.add(f))).then(() => c.add('../mh-ads.js').catch(() => {}))).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("mouna-") && k !== VERSION && k !== RUNTIME).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("message", (e) => { if (e.data === "skip-waiting") self.skipWaiting(); });

function put(req, res) {
  if (!res || (res.status !== 200 && res.type !== "opaque")) return res;
  const copy = res.clone();
  caches.open(req.url.startsWith(self.location.origin) ? VERSION : RUNTIME).then((c) => c.put(req, copy)).catch(() => {});
  return res;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((res) => put(req, res))
      .catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")).then((hit) => hit || caches.match("./"))));
    return;
  }
  if (new URL(req.url).origin === self.location.origin) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => put(req, res)).catch(() => hit)));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => {
    const net = fetch(req).then((res) => put(req, res)).catch(() => hit);
    return hit || net;
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    for (const c of cs) { if ("focus" in c) return c.focus(); }
    return self.clients.openWindow(url);
  }));
});

self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { try { d = { body: e.data.text() }; } catch (y) {} }
  e.waitUntil(self.registration.showNotification(d.title || "مونة البيت", { body: d.body || "", icon: "icon-192.png", badge: "badge-96.png", dir: "rtl", lang: "ar", tag: d.tag || d.id, data: { url: d.url || "./" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    for (const c of cs) { if ("focus" in c) return c.focus(); }
    return self.clients.openWindow(url);
  }));
});

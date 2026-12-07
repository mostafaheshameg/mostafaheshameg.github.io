/* لقطة — offline first. Bump VERSION and RUNTIME on every deploy. */
const VERSION = "laqta-v10";
const RUNTIME = "laqta-rt-v10";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => Promise.allSettled(SHELL.map((f) => c.add(f)))).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("laqta-") && k !== VERSION && k !== RUNTIME).map((k) => caches.delete(k))))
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

  // Prices: network first so a new snapshot shows immediately, cache when offline.
  if (req.url.indexOf("deals.json") > -1) {
    e.respondWith(fetch(req).then((res) => put(req, res)).catch(() => caches.match(req)));
    return;
  }
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((res) => put(req, res))
      .catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")).then((hit) => hit || caches.match("./"))));
    return;
  }
  const sameOrigin = new URL(req.url).origin === self.location.origin;
  if (sameOrigin && (req.url.indexOf("/chunks/") > -1 || /\.json(\?|$)/.test(req.url))) {
    e.respondWith(fetch(req).then((res) => put(req, res)).catch(() => caches.match(req)));
    return;
  }
  if (sameOrigin) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => put(req, res)).catch(() => hit)));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => put(req, res)).catch(() => hit)));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) { if (c.url.indexOf(self.registration.scope) === 0 && "focus" in c) return c.focus(); }
    return self.clients.openWindow(url);
  }));
});

/* App shell - offline first. Bump VERSION and RUNTIME on every deploy. */
const VERSION = "tawaqqa-v187-v202612120035";
const RUNTIME = "tawaqqa-rt-v139";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg", "./icon-192.png", "./badge-96.png", "./icon-512.png", "./icon-maskable-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => Promise.allSettled(SHELL.map((f) => c.add(f)))).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("tawaqqa-") && k !== VERSION && k !== RUNTIME).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("message", (e) => { if (e.data === "skip-waiting") self.skipWaiting(); });

function put(req, res) {
  if (!res || (res.status !== 200 && res.type !== "opaque")) return res;
  const copy = res.clone();
  caches.open(req.url.startsWith(self.location.origin) ? VERSION : RUNTIME).then((c) => c.put(req, copy)).catch(() => {});
  return res;
}

function netFirst(req, ms) {
  return new Promise((resolve) => {
    let done = false;
    const fall = () => caches.match(req).then((hit) => hit || (req.mode === "navigate" ? caches.match("./index.html") : undefined));
    const t = setTimeout(() => { fall().then((hit) => { if (hit && !done) { done = true; resolve(hit); } }); }, ms);
    fetch(req).then((res) => { clearTimeout(t); if (!done) { done = true; resolve(put(req, res)); } else put(req, res); })
      .catch(() => { clearTimeout(t); if (!done) { fall().then((hit) => { done = true; resolve(hit || Response.error()); }); } });
  });
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const same = new URL(req.url).origin === self.location.origin;
  if (req.mode === "navigate") { e.respondWith(netFirst(req, 4000)); return; }
  if (same) { e.respondWith(netFirst(req, 3000)); return; }
  e.respondWith(caches.match(req).then((hit) => {
    const net = fetch(req).then((res) => put(req, res)).catch(() => hit);
    return hit || net;
  }));
});

self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { try { d = { body: e.data.text() }; } catch (y) {} }
  e.waitUntil(self.registration.showNotification(d.title || "توقّع", { body: d.body || "", icon: "icon-192.png", badge: "badge-96.png", dir: "rtl", lang: "ar", tag: d.tag || d.id, data: { url: d.url || "./" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    for (const c of cs) { if ("focus" in c) return c.focus(); }
    return self.clients.openWindow(url);
  }));
});

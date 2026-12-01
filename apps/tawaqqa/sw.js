/* App shell - offline first. Bump VERSION and RUNTIME on every deploy. */
const VERSION = "tawaqqa-v11";
const RUNTIME = "tawaqqa-rt-v11";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== RUNTIME).map((k) => caches.delete(k))))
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

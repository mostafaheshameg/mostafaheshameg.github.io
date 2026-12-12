/* App shell - offline first. Bump VERSION and RUNTIME on every deploy. */
const VERSION = "excel-v244-v202612121234";
const SHELL = ["./", "./index.html", "./fx.js", "./explain.js", "./fnlib.js",
  "./maxl.js",
  "./maxl.html", "./fx_math.js", "./fx_fin.js", "./fx_eng.js", "./fx_stat.js", "./fx_misc.js", "./kb.js", "./manifest.webmanifest", "./icon.svg", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./badge-96.png", "/mh-digits.js?v=22", "/mh-admin.js?v=2", "/mh-notify.js?v=4", "/mh-share.js?v=1", "/apps/mh-ads.js", "/auth.js?v=13"];
const RUNTIME = "excel-rt-v69";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => Promise.allSettled(SHELL.map((f) => c.add(f)))).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("excel-") && k !== VERSION && k !== RUNTIME).map((k) => caches.delete(k))))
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

  // Pages: network first, cached copy when offline.
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((res) => put(req, res))
      .catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")).then((hit) => hit || caches.match("./"))));
    return;
  }

  // Own files: cache first.
  if (new URL(req.url).origin === self.location.origin) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => put(req, res)).catch(() => hit)));
    return;
  }

  // CDN (Firebase SDK etc.): stale-while-revalidate.
  e.respondWith(caches.match(req).then((hit) => {
    const net = fetch(req).then((res) => put(req, res)).catch(() => hit);
    return hit || net;
  }));
});

/* لقطة — offline first. Bump VERSION and RUNTIME on every deploy. */
const VERSION = "laqta-v69";
const RUNTIME = "laqta-rt-v54";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg", "./logos/amazon.webp", "./logos/jumia.webp", "./logos/ikea.svg", "./logos/btech.webp", "./logos/rayashop.webp", "./logos/hyperone.webp", "./logos/elaraby.svg", "./logos/dream2000.webp", "./logos/noon.webp", "./logos/2b.webp", "./logos/shorouk.webp", "./logos/unionaire.webp", "./logos/cairosales.webp"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => Promise.allSettled(SHELL.map((f) => c.add(f)))).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("laqta-") && k !== VERSION && k !== RUNTIME).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => { if (e.data === "skip-waiting") self.skipWaiting(); });

const MAXDATA = 60;
// cache key without the ?t= cache-buster the page adds, so every poll reuses one entry
function keyFor(req) {
  try { const u = new URL(req.url); u.search = ""; return u.href; } catch (e) { return req.url; }
}
function isData(url) { return url.indexOf("/chunks/") > -1 || /\.json(\?|$)/.test(url); }
// shell stays in VERSION and is never trimmed; data lives in RUNTIME and is capped
function cacheFor(req) {
  if (!req.url.startsWith(self.location.origin)) return RUNTIME;
  return isData(req.url) ? RUNTIME : VERSION;
}
function trim(c) {
  return c.keys().then((keys) => {
    if (keys.length <= MAXDATA) return;
    return Promise.all(keys.slice(0, keys.length - MAXDATA).map((k) => c.delete(k)));
  }).catch(() => {});
}
function put(req, res) {
  if (!res || (res.status !== 200 && res.type !== "opaque")) return res;
  const copy = res.clone();
  const name = cacheFor(req);
  const key = keyFor(req);
  caches.open(name).then((c) => c.delete(key).then(() => c.put(key, copy)).then(() => (name === RUNTIME ? trim(c) : null))).catch(() => {});
  return res;
}
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;

  // Prices: network first so a new snapshot shows immediately, cache when offline.
  if (req.url.indexOf("deals.json") > -1) {
    e.respondWith(fetch(req).then((res) => put(req, res)).catch(() => caches.match(keyFor(req))));
    return;
  }
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((res) => put(req, res))
      .catch(() => caches.match(keyFor(req)).then((hit) => hit || caches.match("./index.html")).then((hit) => hit || caches.match("./"))));
    return;
  }
  const sameOrigin = new URL(req.url).origin === self.location.origin;
  if (sameOrigin && (req.url.indexOf("/chunks/") > -1 || /\.json(\?|$)/.test(req.url))) {
    e.respondWith(fetch(req).then((res) => put(req, res)).catch(() => caches.match(keyFor(req))));
    return;
  }
  if (sameOrigin) {
    e.respondWith(caches.match(keyFor(req)).then((hit) => hit || fetch(req).then((res) => put(req, res)).catch(() => hit)));
    return;
  }
  e.respondWith(caches.match(keyFor(req)).then((hit) => hit || fetch(req).then((res) => put(req, res)).catch(() => hit)));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) { if (c.url.indexOf(self.registration.scope) === 0 && "focus" in c) return c.focus(); }
    return self.clients.openWindow(url);
  }));
});

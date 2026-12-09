/* لقطة — offline first. Bump VERSION and RUNTIME on every deploy. */
const VERSION = "laqta-v184";
const RUNTIME = "laqta-rt-v58";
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

/* ---------- web push: the server sends these, so they arrive with the app closed ---------- */
const PUSH_BASE = "https://laqta-push.mostafaheshameg.workers.dev";

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) {
    try { d = { body: e.data.text() }; } catch (e2) { d = {}; }
  }
  const title = (d && d.title) || "لقطة";
  const body = (d && d.body) || "في تحديث جديد على الأسعار";
  const url = (d && d.data && d.data.url) || (d && d.url) || "./";
  e.waitUntil(self.registration.showNotification(title, {
    body: body,
    icon: "./icon.svg",
    badge: "./icon.svg",
    dir: "rtl",
    lang: "ar",
    tag: (d && d.tag) || "laqta",
    renotify: true,
    vibrate: [90, 40, 90],
    data: { url: url }
  }).catch(() => {}));
});

/* the browser rotated our push subscription: register the new one */
self.addEventListener("pushsubscriptionchange", (e) => {
  e.waitUntil((async () => {
    try {
      const old = e.oldSubscription;
      const key = old && old.options && old.options.applicationServerKey;
      if (!key) return;
      const sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      await fetch(PUSH_BASE + "/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON(), ua: "sw" })
      });
    } catch (err) {}
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const data = e.notification.data || {};
  const url = data.url || "./";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if (c.url.indexOf(self.registration.scope) !== 0) continue;
      if (url && url.indexOf(self.location.origin) === 0 && "navigate" in c) {
        return c.navigate(url).then((x) => (x && x.focus ? x.focus() : x)).catch(() => c.focus());
      }
      if ("focus" in c) return c.focus();
    }
    return self.clients.openWindow(url);
  }));
});

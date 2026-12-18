/* لقطة — offline first. The shell cache name is read from the deployed bundle
   (app.<hash>.js in index.html) at install, so every new bundle gets a fresh cache
   and the previous one is dropped. Nothing to remember to bump by hand. */
const RUNTIME = "laqta-rt-v66";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg", "./logos/amazon.webp", "./logos/jumia.webp", "./logos/ikea.svg", "./logos/btech.webp", "./logos/rayashop.webp", "./logos/hyperone.webp", "./logos/elaraby.svg", "./logos/dream2000.webp", "./logos/noon.webp", "./logos/2b.webp", "./logos/shorouk.webp", "./logos/unionaire.webp", "./logos/cairosales.webp"];
let VERSION = "laqta-shell";
/* the page is one inline bundle, not app.<hash>.js, so the app-hash rule never fired and the
   shell cache kept one name for ever: every later fix (a stylesheet, a .jz shard, the fixes
   script) stayed behind the old copy. The build stamp on the page's own ?v= tags moves on every
   publish, so it names the cache instead — and the shell files are network-first below, which
   is what actually guarantees a fix lands. */
const verReady = (async () => {
  try {
    const r = await fetch("./index.html", { cache: "no-store" });
    const t = await r.text();
    const stamp = t.match(/\?v=(20[0-9]{6}[a-z]?[0-9]{4})/);
    const m = t.match(/app\.[0-9a-f]{6,12}\.js/);
    if (stamp) VERSION = "laqta-" + stamp[1];
    else if (m) VERSION = "laqta-" + m[0].slice(4, -3);
  } catch (e) {}
  return VERSION;
})();

self.addEventListener("install", (e) => {
  e.waitUntil(verReady
    .then((V) => caches.open(V).then((c) => Promise.allSettled(SHELL.map((f) => c.add(new Request(f, { cache: "reload" }))))))
    .catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(verReady.then((V) => caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("laqta-") && k !== V && k !== RUNTIME).map((k) => caches.delete(k)))))
    .then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => { if (e.data === "skip-waiting") self.skipWaiting(); });

const MAXDATA = 60;
// The page versions its data URLs with ?v=<build>, so a rebuild is a new URL. Keep that query in
// the cache key for /mp/ or an old shard would answer a new build offline.
function keyFor(req) {
  try {
    const u = new URL(req.url);
    /* every picture the app draws carries its identity in the query (wsrv: ?url=...&w=340,
       the worker: /img?u=...): dropping the query keyed every image in the app to one entry, so
       the first picture cached was painted on every product (Main 20:26 17/12). Only the app's
       own shell files lose their cache-busting ?v=, and never a /mp/ data file. */
    if (u.origin === self.location.origin && u.pathname.indexOf("/mp/") < 0 && !/\/img$/.test(u.pathname)) u.search = "";
    return u.href;
  } catch (e) { return req.url; }
}
function isData(url) { return url.indexOf("/chunks/") > -1 || url.indexOf("/mp/") > -1 || /\.json(\?|$)/.test(url); }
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
/* Main 10:21 18/12: one navigation came back as 9,470 characters instead of 98,452 — a cut
   connection that still carried status 200 — and this worker cached it, so that reader would have
   been served the broken page on every visit after it. A page is only cached when it is whole. */
function wholeHtml(body) { return /<\/html>\s*$/i.test(String(body || '')); }
function put(req, res) {
  if (!res || (res.status !== 200 && res.type !== "opaque")) return res;
  const name = cacheFor(req);
  const key = keyFor(req);
  const ct = (res.headers && res.headers.get("content-type")) || "";
  if (/text\/html/i.test(ct)) {
    const copy = res.clone();
    copy.text().then((body) => {
      if (!wholeHtml(body)) return;
      const hdrs = new Headers(res.headers);
      caches.open(name).then((c) => c.delete(key).then(() => c.put(key, new Response(body, { status: 200, headers: hdrs })))).catch(() => {});
    }).catch(() => {});
    return res;
  }
  const copy = res.clone();
  caches.open(name).then((c) => c.delete(key).then(() => c.put(key, copy)).then(() => (name === RUNTIME ? trim(c) : null))).catch(() => {});
  return res;
}
// network first, and skip the HTTP cache so a fresh build is really fresh
function fresh(req) { return fetch(req, { cache: "no-cache" }); }

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;

  // Prices: network first so a new snapshot shows immediately, cache when offline.
  if (req.url.indexOf("deals.json") > -1) {
    e.respondWith(fresh(req).then((res) => put(req, res)).catch(() => caches.match(keyFor(req))));
    return;
  }
  if (req.mode === "navigate") {
    e.respondWith(fresh(req).then((res) => put(req, res))
      .catch(() => caches.match(keyFor(req)).then((hit) => hit || caches.match("./index.html")).then((hit) => hit || caches.match("./"))
        .then((hit) => {
          if (!hit) return hit;
          /* a page cached before this fix may be the cut copy: check it before serving it */
          return hit.clone().text().then((body) => (wholeHtml(body) ? hit : fresh(req))).catch(() => hit);
        })));
    return;
  }
  const sameOrigin = new URL(req.url).origin === self.location.origin;
  // data (chunks, /mp/ shards and cards, json) and the app bundle: always network first
  if (sameOrigin && (isData(req.url) || /\/app\.[0-9a-f]{6,12}\.js(\?|$)/.test(req.url) || /\/search\.js(\?|$)/.test(req.url))) {
    e.respondWith(fresh(req).then((res) => put(req, res)).catch(() => caches.match(keyFor(req))));
    return;
  }
  /* shell files — stylesheets, the fixes script, twins/*.jz — are network-first with the cache
     as the offline answer: cache-first kept a file the browser had already seen for ever, and a
     fix that never reaches the phone is the same as a fix that was never shipped */
  if (sameOrigin) {
    e.respondWith(fresh(req).then((res) => put(req, res)).catch(() => caches.match(keyFor(req))));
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

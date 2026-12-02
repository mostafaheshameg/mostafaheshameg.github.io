/* mh-notify.js v1 - opt-in reminders for Mostafa Hesham apps. Local notifications (no server).
   The app calls MHN.provider(function(){ return [{id,at,title,body}] }). (c) 2026 Mostafa Hesham, all rights reserved. */
(function () {
  "use strict";
  if (window.MHN) return;
  var APP = (location.pathname.match(/\/apps\/([^\/]+)/) || [0, "app"])[1];
  var FK = "mhn.fired." + APP, OK = "mhn.on." + APP, prov = null, timer = null;
  function get(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function native() { return !!(window.AndroidApp && window.AndroidApp.schedule); }
  function supported() { return native() || "Notification" in window; }
  function perm() { if (native()) return window.AndroidApp.notifOk() ? "granted" : "default"; return supported() ? Notification.permission : "unsupported"; }
  function enabled() { return perm() === "granted" && get(OK, 0) === 1; }
  function show(n) {
    var opt = { body: n.body || "", tag: n.id, icon: "icon-192.png", badge: "badge-96.png", dir: "rtl", lang: "ar", data: { url: location.href } };
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
      return navigator.serviceWorker.getRegistration().then(function (r) {
        if (r && r.showNotification) return r.showNotification(n.title, opt);
        new Notification(n.title, opt);
      }).catch(function () { try { new Notification(n.title, opt); } catch (e) {} });
    }
    try { new Notification(n.title, opt); } catch (e) {}
  }
  function nativeSync() {
    var list = []; try { list = prov() || []; } catch (e) {}
    var fired = get(FK, {}), now = Date.now(), out = [], ch = false;
    list.forEach(function (n) {
      if (!n || !n.id || fired[n.id]) return;
      if (n.at > now && n.at < now + 14 * 86400000) out.push({ id: String(n.id), at: n.at, title: n.title, body: n.body || "" });
      else if (n.at <= now && now - n.at < 36 * 3600 * 1000) { fired[n.id] = now; ch = true; out.push({ id: String(n.id), at: now + 1500, title: n.title, body: n.body || "" }); }
    });
    if (ch) set(FK, fired);
    try { window.AndroidApp.schedule(JSON.stringify(out)); } catch (e) {}
  }
  function check() {
    if (!enabled() || !prov) return;
    if (native()) return nativeSync();
    var list = []; try { list = prov() || []; } catch (e) {}
    var fired = get(FK, {}), now = Date.now(), ch = false;
    list.forEach(function (n) {
      if (!n || !n.id || fired[n.id]) return;
      if (n.at <= now && now - n.at < 36 * 3600 * 1000) { fired[n.id] = now; ch = true; show(n); }
    });
    Object.keys(fired).forEach(function (k) { if (now - fired[k] > 30 * 86400000) { delete fired[k]; ch = true; } });
    if (ch) set(FK, fired);
    sync();
  }
  function start() {
    if (timer) return; check();
    timer = setInterval(check, 60000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) check(); });
  }
  function ask(cb) {
    if (native() && perm() === "granted") { set(OK, 1); start(); cb && cb(true); return; }
    if (!supported()) { alert("الإشعارات مش مدعومة في المتصفح ده."); return cb && cb(false); }
    if (!native() && perm() === "denied") { alert("الإشعارات مقفولة. افتح إعدادات الموقع أو التطبيق واسمح بالإشعارات."); return cb && cb(false); }
    var bg = document.createElement("div");
    bg.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:120;display:flex;align-items:center;justify-content:center;padding:20px";
    bg.innerHTML = '<div dir="rtl" style="background:var(--card,#fff);color:var(--ink,#111);border-radius:20px;max-width:360px;width:100%;padding:20px;font-family:inherit"><div style="font-size:18px;font-weight:800;margin-bottom:8px">تفعيل التنبيهات؟</div><div style="font-size:14px;line-height:1.7;opacity:.85;margin-bottom:16px">هنبعتلك تذكيرات مفيدة بس (مواعيد وحاجات خلصت). مفيش إعلانات في التنبيهات، وتقدر توقفها في أي وقت. التذكير بيوصل لما التطبيق يكون مفتوح أو شغّال في الخلفية.</div><div style="display:flex;gap:8px"><button id="mhnY" style="flex:1;min-height:44px;border:0;border-radius:12px;background:var(--accent,#2a6);color:#fff;font:700 15px inherit">فعّل</button><button id="mhnN" style="flex:1;min-height:44px;border:1px solid var(--line,#ccc);border-radius:12px;background:transparent;color:inherit;font:700 15px inherit">مش دلوقتي</button></div></div>';
    document.body.appendChild(bg);
    bg.querySelector("#mhnN").onclick = function () { bg.remove(); cb && cb(false); };
    bg.querySelector("#mhnY").onclick = function () {
      bg.remove();
      if (native()) {
        try { window.AndroidApp.askNotif(); } catch (e) {}
        var tries = 0, iv = setInterval(function () { tries++; if (perm() === "granted") { clearInterval(iv); set(OK, 1); start(); cb && cb(true); } else if (tries > 40) { clearInterval(iv); cb && cb(false); } }, 1000);
        return;
      }
      Notification.requestPermission().then(function (p) { var ok = p === "granted"; set(OK, ok ? 1 : 0); if (ok) { start(); sync(true); show({ id: "welcome", title: "التنبيهات اشتغلت ✓", body: "هنفكّرك بالمهم بس." }); } cb && cb(ok); });
    };
  }

  var PUSH = "https://mh-push.mostafaheshameg.workers.dev", VAPID = "BGRe0K4PKer5vjTL5Kg_RG6e18Oi2KMBBbVXjRo7YOjzdc8SP4kIfK9ewZEoE0DuBi8D22yZinPWoKj_2yNgL30";
  function b64(u) { var p = "=".repeat((4 - u.length % 4) % 4), r = atob((u + p).replace(/-/g, "+").replace(/_/g, "/")), o = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) o[i] = r.charCodeAt(i); return o; }
  function two(n) { return (n < 10 ? "0" : "") + n; }
  function sync(force) {
    if (!enabled() || !prov || !("PushManager" in window) || !navigator.serviceWorker) return Promise.resolve(false);
    var last = get("mhn.sync." + APP, 0); if (!force && Date.now() - last < 6 * 3600 * 1000) return Promise.resolve(false);
    return navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription().then(function (sub) { return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID) }); });
    }).then(function (sub) {
      var now = Date.now(), rem = [];
      (prov() || []).forEach(function (n) {
        if (!n || !n.id || n.at < now - 3600000 || n.at > now + 14 * 86400000) return;
        var d = new Date(n.at);
        rem.push({ id: String(n.id).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40), date: d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()), time: two(d.getHours()) + ":" + two(d.getMinutes()), title: n.title, body: n.body || "", url: location.origin + location.pathname });
      });
      return fetch(PUSH + "/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ app: APP, subscription: sub.toJSON(), prefs: { tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", reminders: rem.slice(0, 20) } }) });
    }).then(function (r) { if (r && r.ok) set("mhn.sync." + APP, Date.now()); return !!(r && r.ok); }).catch(function () { return false; });
  }
  function off() { set(OK, 0); }
  window.MHN = {
    provider: function (fn) { prov = fn; if (enabled()) start(); },
    ask: ask, off: off, sync: sync, enabled: enabled, perm: perm, check: check, supported: supported,
    toggle: function (cb) { if (enabled()) { off(); cb && cb(false); } else ask(cb); }
  };
  if (enabled()) document.addEventListener("DOMContentLoaded", start); 
})();

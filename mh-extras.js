/* mh-extras.js v2 - shared extras for Mostafa Hesham apps.
   Live update banner, offline badge, install button, AR/EN switch, text size, haptics, share.
   (c) 2026 Mostafa Hesham, all rights reserved. */
(function () {
  "use strict";
  if (window.MHX) return;
  var cfg = window.MHX_CFG || {};
  var KEY = "mhx.prefs." + ((location.pathname.split("/")[2] || location.pathname.split("/")[1] || "root"));
  var P = { lang: "ar", fs: 100, hap: 1 };
  try { P = Object.assign(P, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
  if (cfg.noEn) P.lang = "ar";
  function savePrefs() { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} }
  var L = {
    ar: { prefs: "تفضيلات", lang: "اللغة", size: "حجم الخط", hap: "اهتزاز خفيف عند الضغط", on: "شغّال", off: "مقفول", install: "ثبّت التطبيق", installed: "التطبيق متثبّت", installHint: "هيظهر زر التثبيت لما المتصفح يسمح", share: "شارك التطبيق", close: "إغلاق", upd: "نزل تحديث جديد للتطبيق", updBtn: "حدّث الآن", off2: "أوفلاين: شغّال من الذاكرة", shared: "اتنسخ الرابط", ver: "الإصدار" },
    en: { prefs: "Preferences", lang: "Language", size: "Text size", hap: "Light haptic feedback", on: "On", off: "Off", install: "Install app", installed: "App installed", installHint: "The install button shows when your browser allows it", share: "Share app", close: "Close", upd: "A new version is ready", updBtn: "Update now", off2: "Offline: running from cache", shared: "Link copied", ver: "Version" }
  };
  function T(k) { return (L[P.lang] || L.ar)[k] || L.ar[k] || k; }

  var css = document.createElement("style");
  css.textContent =
    ".mhx-fab{position:fixed;bottom:calc(env(safe-area-inset-bottom,0px) + 8px);inset-inline-start:8px;width:44px;height:44px;border-radius:50%;border:1px solid var(--line,#ddd);background:var(--card,#fff);color:var(--ink2,#555);display:grid;place-items:center;opacity:.6;z-index:30;cursor:pointer;padding:0;box-shadow:0 2px 8px rgba(0,0,0,.15)}" +
    ".mhx-fab svg{width:22px;height:22px}" +
    ".site-foot,footer.site{padding-inline:56px!important;box-sizing:border-box}" +
    "body{padding-bottom:calc(env(safe-area-inset-bottom,0px) + 44px)}" +
    ".mhx-bg{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:90;display:flex;align-items:flex-end;justify-content:center}" +
    ".mhx-sheet{background:var(--card,#fff);color:var(--ink,#111);width:100%;max-width:520px;border-radius:22px 22px 0 0;padding:18px 16px calc(env(safe-area-inset-bottom,0px) + 18px);max-height:88vh;overflow:auto;font-family:inherit;line-height:1.6}" +
    ".mhx-sheet h3{margin:0 0 12px;font-size:17px}" +
    ".mhx-row{display:flex;align-items:center;gap:10px;margin-bottom:14px}.mhx-row>div:first-child{flex:1;font-size:14px;font-weight:700}" +
    ".mhx-btn{border:1px solid var(--line,#ddd);background:transparent;color:var(--ink,#111);border-radius:12px;min-height:40px;padding:0 14px;font-size:13.5px;font-family:inherit;cursor:pointer}" +
    ".mhx-btn.on{border-color:var(--accent,#2a6);color:var(--accent,#2a6)}" +
    ".mhx-btn:disabled{opacity:.5}" +
    ".mhx-bar{position:fixed;inset-inline:12px;top:calc(env(safe-area-inset-top,0px) + 8px);z-index:95;background:#1f2937;color:#fff;border-radius:14px;padding:10px 14px;display:flex;gap:10px;align-items:center;font-size:14px;box-shadow:0 6px 20px rgba(0,0,0,.3)}" +
    ".mhx-bar button{margin-inline-start:auto;border:0;background:#fff;color:#111;border-radius:10px;padding:8px 14px;min-height:44px;min-width:44px;font-weight:700;font-family:inherit;cursor:pointer}" +
    ".mhx-off{position:fixed;top:calc(env(safe-area-inset-top,0px) + 4px);left:50%;transform:translateX(-50%);z-index:94;background:#92400e;color:#fff;border-radius:99px;padding:3px 12px;font-size:11.5px}";
  document.head.appendChild(css);

  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var k in (attrs || {})) { if (k === "text") e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { e.appendChild(c); });
    return e;
  }

  /* ---------- live update banner ---------- */
  var hadController = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  var bannerShown = false;
  function showUpdate() {
    if (bannerShown) return; bannerShown = true;
    var b = h("div", { "class": "mhx-bar", role: "status" });
    b.appendChild(h("span", { text: T("upd") }));
    var bt = h("button", { text: T("updBtn") });
    bt.onclick = function () { location.reload(); };
    b.appendChild(bt);
    document.body.appendChild(b);
  }
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("controllerchange", function () { if (hadController) showUpdate(); hadController = true; });
    var chk = function () { navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update().catch(function () {}); }).catch(function () {}); };
    document.addEventListener("visibilitychange", function () { if (!document.hidden) chk(); });
    setInterval(chk, 30 * 60 * 1000);
    setTimeout(chk, 4000);
  }

  /* ---------- offline badge ---------- */
  var offEl = null;
  function netState() {
    if (!navigator.onLine) {
      if (!offEl) { offEl = h("div", { "class": "mhx-off", text: T("off2") }); document.body.appendChild(offEl); }
    } else if (offEl) { offEl.remove(); offEl = null; }
  }
  window.addEventListener("online", netState); window.addEventListener("offline", netState);

  /* ---------- install ---------- */
  var deferred = null;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferred = e; });
  window.addEventListener("appinstalled", function () { deferred = null; });
  function isStandalone() { return (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true || /TawaqqaApp/.test(navigator.userAgent); }

  /* ---------- haptics ---------- */
  document.addEventListener("click", function (e) {
    if (!P.hap || !navigator.vibrate) return;
    var t = e.target && e.target.closest && e.target.closest("button,.btn,[role=button]");
    if (t) try { navigator.vibrate(8); } catch (x) {}
  }, true);

  /* ---------- text size ---------- */
  function applySize() { document.documentElement.style.zoom = P.fs === 100 ? "" : (P.fs / 100); }

  /* ---------- language ---------- */
  var DICT = cfg.dict || {}, KEYS = [];
  function buildKeys() { KEYS = Object.keys(DICT).sort(function (a, b) { return b.length - a.length; }); }
  buildKeys();
  var orig = new WeakMap();
  var ATTRS = ["placeholder", "title", "aria-label", "alt"];
  function tr(s) {
    var t = s.trim(); if (!t) return s;
    if (DICT[t] !== undefined) return s.replace(t, DICT[t]);
    return s;
  }
  function doText(n) {
    var v = n.nodeValue; if (!v || !/[\u0600-\u06FF]/.test(v)) return;
    var r = tr(v); if (r !== v) { if (!orig.has(n)) orig.set(n, v); n.nodeValue = r; }
  }
  function doEl(el) {
    if (el.nodeType === 3) { doText(el); return; }
    if (el.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(el.tagName)) return;
    if (el.closest && el.closest(".mhx-sheet,.mhx-bar,.mhx-off")) return;
    ATTRS.forEach(function (a) { var v = el.getAttribute(a); if (v && /[\u0600-\u06FF]/.test(v)) { var r = tr(v); if (r !== v) { var m = orig.get(el) || {}; if (m[a] === undefined) m[a] = v; orig.set(el, m); el.setAttribute(a, r); } } });
    for (var c = el.firstChild; c; c = c.nextSibling) doEl(c);
  }
  var mo = null, busy = false;
  function startObs() {
    if (mo) return;
    mo = new MutationObserver(function (ms) {
      if (busy) return; busy = true;
      try { ms.forEach(function (m) { if (m.type === "characterData") doText(m.target); else m.addedNodes.forEach(doEl); }); } catch (e) {}
      busy = false;
    });
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  }
  function restore(el) {
    if (el.nodeType === 3) { if (orig.has(el)) { el.nodeValue = orig.get(el); orig.delete(el); } return; }
    if (el.nodeType !== 1) return;
    var m = orig.get(el); if (m && typeof m === "object") { for (var a in m) el.setAttribute(a, m[a]); orig.delete(el); }
    for (var c = el.firstChild; c; c = c.nextSibling) restore(c);
  }
  function applyLang(initial) {
    var en = P.lang === "en";
    document.documentElement.lang = en ? "en" : "ar";
    document.documentElement.dir = en ? "ltr" : "rtl";
    if (en) { busy = true; try { doEl(document.body); } catch (e) {} busy = false; startObs(); if (document.title && /[\u0600-\u06FF]/.test(document.title)) { orig.set(document.head, document.title); document.title = tr(document.title); } }
    else { busy = true; try { restore(document.body); } catch (e) {} busy = false; var t0 = orig.get(document.head); if (typeof t0 === "string") { document.title = t0; } }
    if (!initial && typeof cfg.onLang === "function") try { cfg.onLang(P.lang); } catch (e) {}
  }

  /* ---------- prefs sheet ---------- */
  function openPrefs() {
    var bg = h("div", { "class": "mhx-bg" }), sh = h("div", { "class": "mhx-sheet", role: "dialog" });
    bg.appendChild(sh);
    function close() { bg.remove(); }
    bg.addEventListener("click", function (e) { if (e.target === bg) close(); });
    function draw() {
      sh.innerHTML = "";
      sh.appendChild(h("h3", { text: T("prefs") }));
      var r1 = h("div", { "class": "mhx-row" }); r1.appendChild(h("div", { text: T("lang") }));
      [["ar", "العربية"], ["en", "English"]].filter(function (x) { return !(cfg.noEn && x[0] === "en"); }).forEach(function (x) {
        var b = h("button", { "class": "mhx-btn" + (P.lang === x[0] ? " on" : ""), text: x[1], type: "button" });
        b.onclick = function () { P.lang = x[0]; savePrefs(); applyLang(); draw(); }; r1.appendChild(b);
      }); sh.appendChild(r1);
      var r2 = h("div", { "class": "mhx-row" }); r2.appendChild(h("div", { text: T("size") }));
      var m = h("button", { "class": "mhx-btn", text: "A-", type: "button", "aria-label": "-" }), pl = h("button", { "class": "mhx-btn", text: "A+", type: "button", "aria-label": "+" });
      var v = h("span", { text: P.fs + "%" });
      m.onclick = function () { P.fs = Math.max(85, P.fs - 5); savePrefs(); applySize(); draw(); };
      pl.onclick = function () { P.fs = Math.min(130, P.fs + 5); savePrefs(); applySize(); draw(); };
      r2.appendChild(m); r2.appendChild(v); r2.appendChild(pl); sh.appendChild(r2);
      var r3 = h("div", { "class": "mhx-row" }); r3.appendChild(h("div", { text: T("hap") }));
      var hb = h("button", { "class": "mhx-btn" + (P.hap ? " on" : ""), text: P.hap ? T("on") : T("off"), type: "button" });
      hb.onclick = function () { P.hap = P.hap ? 0 : 1; savePrefs(); draw(); }; r3.appendChild(hb); sh.appendChild(r3);
      var r4 = h("div", { "class": "mhx-row" }); r4.appendChild(h("div", { text: isStandalone() ? T("installed") : T("install") }));
      var ib = h("button", { "class": "mhx-btn", text: T("install"), type: "button" });
      if (isStandalone()) ib.style.display = "none";
      else if (!deferred) { ib.disabled = true; r4.appendChild(h("div", { text: "", "class": "" })); ib.title = T("installHint"); }
      ib.onclick = function () { if (deferred) { deferred.prompt(); deferred = null; draw(); } };
      r4.appendChild(ib); sh.appendChild(r4);
      var r5 = h("div", { "class": "mhx-row" }); r5.appendChild(h("div", { text: T("share") }));
      var sb = h("button", { "class": "mhx-btn", text: T("share"), type: "button" });
      sb.onclick = function () {
        var u = location.origin + location.pathname;
        if (navigator.share) navigator.share({ title: document.title, url: u }).catch(function () {});
        else if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { sb.textContent = T("shared"); });
      }; r5.appendChild(sb); sh.appendChild(r5);
      var cl = h("button", { "class": "mhx-btn", text: T("close"), type: "button" }); cl.style.width = "100%"; cl.onclick = close; sh.appendChild(cl);
      if (P.lang === "en") sh.setAttribute("dir", "ltr"); else sh.setAttribute("dir", "rtl");
    }
    draw(); document.body.appendChild(bg);
  }

  function mount() {
    applySize(); netState();
    var f = h("button", { "class": "mhx-fab", type: "button", "aria-label": T("prefs") });
    f.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg>';
    f.onclick = openPrefs; document.body.appendChild(f);
    (function () {
      var on = false, timer = null;
      var apply = function (v) {
        if (v === on) return; on = v;
        f.style.transition = "opacity .22s ease, transform .22s ease";
        f.style.opacity = v ? "" : "0";
        f.style.transform = v ? "none" : "translateY(10px)";
        f.style.pointerEvents = v ? "auto" : "none";
        f.setAttribute("aria-hidden", v ? "false" : "true");
        try { f.tabIndex = v ? 0 : -1; } catch (e) {}
      };
      f.style.opacity = "0"; f.style.pointerEvents = "none"; f.setAttribute("aria-hidden", "true");
      try { f.tabIndex = -1; } catch (e) {}
      var check = function () {
        var y = window.pageYOffset || document.documentElement.scrollTop || 0;
        var scrollable = (document.documentElement.scrollHeight - window.innerHeight) > 320;
        apply(!scrollable || y > 300);
      };
      window.addEventListener("scroll", function () { if (timer) return; timer = setTimeout(function () { timer = null; check(); }, 60); }, { passive: true });
      window.addEventListener("resize", check, { passive: true });
      check();
    })();
    if (P.lang === "en") applyLang(true);
  }
  window.MHX = { open: openPrefs, lang: function () { return P.lang; }, addDict: function (d) { Object.assign(DICT, d); buildKeys(); if (P.lang === "en") applyLang(true); } };
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);
})();

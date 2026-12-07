/* mh-digits.js v25 : Arabic/Persian digits and separators typed into number fields become Latin digits.
   Covers inputs and textareas. A field counts as numeric from its own hints (type, inputmode,
   min/max/pattern/data-num) or from a value made only of digits and separators, so a name or a
   note that merely contains Arabic digits is left alone.
   Thousands separators (Latin comma and Arabic ٬) are dropped only when followed by exactly three
   digits: 1,500 -> 1500, while 1,50 is left as typed.
   type=number becomes text+inputmode so the browser keeps what was typed. */
(function () {
  /* Footer, once for the whole site: the «الشروط والخصوصية» link loses the underline that
     struck through the Arabic descenders, and stops overlapping the © line (its tap-target
     padding carried negative margins). Static footers stack on separate lines; a fixed footer
     bar keeps one row and wraps instead of growing over the page. */
  try {
    var st = document.createElement('style');
    st.textContent =
      '.site-foot a,footer a[href$="/terms.html"],footer a[href="#/terms"],footer a#ft{text-decoration:none;color:inherit;opacity:.8;display:inline-block;padding:12px 8px;margin:0}' +
      '.site-foot.mh-foot-stack{display:flex;flex-direction:column;align-items:center;gap:2px;line-height:1.7}' +
      '.site-foot.mh-foot-stack>a{padding:6px 8px;margin:2px 0 0}' +
      '.site-foot.mh-foot-bar{display:flex;flex-wrap:wrap;justify-content:center;column-gap:12px;row-gap:0;line-height:1.6}' +
      '.site-foot.mh-foot-bar>a{padding:10px 8px;margin:0}';
    (document.head || document.documentElement).appendChild(st);
    var fix = function () {
      /* The rights line: Arabic words and Arabic-Indic digits everywhere, per the site-wide
         decision. A footer that prints the year in Latin digits has it converted here; a year
         that is already Arabic is left alone, so the pass is idempotent. Footer text only,
         never script strings. */
      try {
        var reEn = /©[\s\u200e\u200f\u061c]*(\d{4})\s*Mostafa\s*Hesham[,،]?\s*all\s*rights\s*reserved\.?/i;
        var reLatYr = /©([\s\u200e\u200f\u061c]*)([0-9]{4})/;
        var toAr = function (y) {
          return y.replace(/[0-9]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 48 + 1632); });
        };
        var normalizeFoot = function (f) {
          var tw = document.createTreeWalker(f, NodeFilter.SHOW_TEXT, null, false), tn;
          while ((tn = tw.nextNode())) {
            var tv = tn.nodeValue;
            if (!tv) continue;
            if (tv.indexOf('\u00a9') < 0) {
              if (/^\s*[0-9]{4}\s*$/.test(tv)) {
                var pn0 = tn.parentNode;
                if (pn0 && pn0.getAttribute && (pn0.getAttribute('data-noar') === '1' || pn0.getAttribute('dir') === 'ltr')) {
                  tn.nodeValue = toAr(tv.trim());
                  pn0.removeAttribute('data-noar');
                  pn0.removeAttribute('dir');
                }
              }
              continue;
            }
            if (reEn.test(tv)) {
              tn.nodeValue = tv.replace(reEn, function (m, y) { return '\u00a9 ' + toAr(y) + ' \u0645\u0635\u0637\u0641\u0649 \u0647\u0634\u0627\u0645. \u062c\u0645\u064a\u0639 \u0627\u0644\u062d\u0642\u0648\u0642 \u0645\u062d\u0641\u0648\u0638\u0629.'; });
            } else if (reLatYr.test(tv)) {
              tn.nodeValue = tv.replace(reLatYr, function (m, sp, y) { return '\u00a9' + sp + toAr(y); });
            }
          }
        };
        var footPass = function () {
          var fs0 = document.querySelectorAll('.site-foot,footer');
          for (var k = 0; k < fs0.length; k++) {
            normalizeFoot(fs0[k]);
            if (!fs0[k].__mhFoot && window.MutationObserver) {
              fs0[k].__mhFoot = new MutationObserver(function () {
                /* Guard: never fight another script forever. Give up after 12 rewrites. */
                var f2 = this.__el;
                f2.__mhN = (f2.__mhN || 0) + 1;
                if (f2.__mhN > 12) { try { this.disconnect(); } catch (x) {} return; }
                normalizeFoot(f2);
              });
              fs0[k].__mhFoot.__el = fs0[k];
              fs0[k].__mhFoot.observe(fs0[k], { childList: true, subtree: true, characterData: true });
            }
          }
        };
        footPass();
        /* Apps that build or rewrite the footer after load (gamaeya writes it on render):
           a throttled document watcher re-runs the same pass on the new nodes. */
        if (window.MutationObserver && !window.__mhFootDoc) {
          window.__mhFootDoc = 1;
          var lastPass = 0;
          try {
            new MutationObserver(function () {
              var now = Date.now();
              if (now - lastPass < 150) return;
              lastPass = now;
              try { footPass(); } catch (x) {}
            }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
          } catch (x) {}
        }
      } catch (x) {}
      /* Finance apps: a stat card whose value is exactly zero shows «—» instead of a
         lone Arabic zero, which reads as a stray dot at card size. */
      try {
        if (/\/apps\/(aqsati|mouna|daftar|gamaeya)\//.test(location.pathname)) {
          /* Small counters next to section titles: «٠ شخص» reads as a bullet, so zero
             becomes «— شخص». Same rule, same apps. */
          try {
            var all = document.querySelectorAll('span,div,small,b,em');
            for (var q = 0; q < all.length; q++) {
              var e2 = all[q];
              if (e2.children.length) continue;
              var t2 = (e2.textContent || '').trim();
              if (!t2 || t2.length > 18) continue;
              var m2 = t2.match(/^([0٠]+)(\s+[\u0621-\u064A]{2,12})$/);
              if (m2 && e2.getAttribute('data-mhz') !== '1') {
                e2.textContent = '—' + m2[2];
                e2.setAttribute('data-mhz', '1');
              }
            }
          } catch (x) {}
          var zs = document.querySelectorAll('.v,.big,.stat b,.chip .v,.card .v');
          for (var z = 0; z < zs.length; z++) {
            var el = zs[z], tx = (el.textContent || '').trim();
            if (!tx || el.getAttribute('data-mhz') === '1') continue;
            var digits = tx.replace(/[^0-9٠-٩]/g, '');
            if (!digits) continue;
            if (/^[0٠]+$/.test(digits)) {
              el.textContent = '—';
              el.setAttribute('data-mhz', '1');
            } else if (el.getAttribute('data-mhz') === '1') {
              el.removeAttribute('data-mhz');
            }
          }
        }
      } catch (x) {}
      /* Waraqi: the three stat cards (وثيقة / قربت تنتهي / منتهية) follow the same zero
         rule — a lone zero at card size reads as a stray dot. Cards are re-rendered on
         every data change, so a small observer keeps them honest. */
      try {
        if (/\/apps\/waraqi\//.test(location.pathname)) {
          if (!window.__mhWq) {
            window.__mhWq = function () {
              var bs = document.querySelectorAll('.stat b,.stats b');
              for (var w = 0; w < bs.length; w++) {
                var b = bs[w], tx = (b.textContent || '').trim();
                if (!tx) continue;
                var dg = tx.replace(/[^0-9\u0660-\u0669]/g, '');
                if (!dg) continue;
                if (/^[0\u0660]+$/.test(dg)) { if (tx !== '\u2014') b.textContent = '\u2014'; }
              }
            };
            var host = document.getElementById('stats');
            if (host && window.MutationObserver) {
              new MutationObserver(window.__mhWq).observe(host, { childList: true, subtree: true, characterData: true });
            }
          }
          window.__mhWq();
        }
      } catch (x) {}

      var fs = document.querySelectorAll('.site-foot,footer');
      for (var i = 0; i < fs.length; i++) {
        var f = fs[i];
        if (f.className.indexOf('mh-foot-') >= 0) continue;
        var fixed = false;
        try { fixed = getComputedStyle(f).position === 'fixed'; } catch (x) {}
        f.className += fixed ? ' mh-foot-bar' : ' mh-foot-stack';
        /* Inline too: some apps rewrite the footer's class on every render. */
        try {
          f.style.display = 'flex';
          f.style.flexWrap = 'wrap';
          f.style.justifyContent = 'center';
          if (fixed) { f.style.flexDirection = 'row'; f.style.columnGap = '12px'; }
          else if (f.style.marginBottom !== '96px') { f.style.marginBottom = '96px'; }
          else { f.style.flexDirection = 'column'; f.style.alignItems = 'center'; f.style.rowGap = '2px'; }
        } catch (x) {}
      }
    };
    fix();
    document.addEventListener('DOMContentLoaded', fix);
    setTimeout(fix, 1200);
    setTimeout(fix, 3000);
    /* Apps that re-render their footer after the first paint: re-run the same pass. */
    var ticks = 0, iv = setInterval(function () { fix(); if (++ticks > 12) clearInterval(iv); }, 700);
  } catch (x) {}

  var reDigit = /[٠-٩۰-۹٫٬]/;
  var reShape = /^[\d٠-٩۰-۹.,٫٬+\-\s\/:]*$/;
  var reComma = /[٬,](?=\d{3}(?!\d))/g;
  var SAFE = { text: 1, tel: 1, search: 1, number: 1, "": 1 };

  function typeOf(t) { return (t.getAttribute("type") || "text").toLowerCase(); }

  function isNumeric(t) {
    if (t.tagName !== "TEXTAREA") {
      var ty = typeOf(t);
      if (ty === "number") return true;
      if (!SAFE[ty]) return false;                       /* password, email, url, date, time, ... stay as typed */
    }
    var im = (t.getAttribute("inputmode") || "").toLowerCase();
    if (im === "decimal" || im === "numeric" || im === "tel") return true;
    if (t.hasAttribute("min") || t.hasAttribute("max")) return true;
    if (t.hasAttribute("data-num") || t.hasAttribute("data-nd")) return true;
    if (/\\d|\[0-9\]/.test(t.getAttribute("pattern") || "")) return true;
    return false;
  }

  function toLatin(v) {
    return v.replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
            .replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); });
  }

  function normalize(v) {
    var s = toLatin(v);
    if (reShape.test(s)) s = s.replace(reComma, "");      /* 1,500 -> 1500 ; 1,50 stays */
    return s.replace(/٫/g, ".");
  }

  function fixType(t) {
    if (!t || t.tagName !== "INPUT") return;
    if (typeOf(t) === "number") {
      var v0 = t.value;
      t.setAttribute("type", "text");
      if (!t.getAttribute("inputmode")) t.setAttribute("inputmode", "decimal");
      t.setAttribute("data-nd", "1");
      if (t.value !== v0) t.value = v0;
    }
  }

  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.tagName === "INPUT") fixType(root);
    var l = root.querySelectorAll("input[type=number]");
    for (var i = 0; i < l.length; i++) fixType(l[i]);
  }

  scan(document);
  try {
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) scan(ms[i].addedNodes[j]);
    }).observe(document.documentElement, { childList: true, subtree: true });
  } catch (e) {}

  /* Placeholders: an app that prints "1000" or "مثلا 5" in a placeholder shows Latin
     digits next to Arabic ones. The user's own typing is handled above; this turns the
     hint text itself into Arabic-Indic digits, on load and whenever an app re-renders or
     rewrites a placeholder. Values are never touched. */
  var reLat = /[0-9]/;
  function arDigits(v) {
    return v.replace(/[0-9]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 1632 - 48); });
  }
  function fixHint(el) {
    if (!el || !el.getAttribute) return;
    var tag = el.tagName;
    if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") return;
    var ph = el.getAttribute("placeholder");
    if (!ph || !reLat.test(ph)) return;
    el.setAttribute("placeholder", arDigits(ph));
  }
  function scanHints(root) {
    if (!root) return;
    if (root.nodeType === 1) fixHint(root);
    if (!root.querySelectorAll) return;
    var l = root.querySelectorAll("input[placeholder],textarea[placeholder],select[placeholder]");
    for (var i = 0; i < l.length; i++) fixHint(l[i]);
  }
  scanHints(document);
  try {
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i];
        if (m.type === "attributes") { fixHint(m.target); continue; }
        for (var j = 0; j < m.addedNodes.length; j++) scanHints(m.addedNodes[j]);
      }
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["placeholder"] });
  } catch (e) {}


  /* ---------- v22: protect emails, links and codes from the page's own digit converter ----------
     Several apps run an inline pass that turns Latin digits into Arabic-Indic ones across every
     text node. That is right for money, counters and dates, and wrong for an email, a URL or a
     code: «qa.signtest1@gmail.com» must never read «qa.signtest١@gmail.com».
     This guard reverts those nodes once and marks their element dir="ltr", which the apps' own
     converters already skip, so nothing ping-pongs. Input values are never touched. */
  var AR_D = /[\u0660-\u0669\u06F0-\u06F9]/;
  var LAT = { "\u0660": "0", "\u0661": "1", "\u0662": "2", "\u0663": "3", "\u0664": "4", "\u0665": "5", "\u0666": "6", "\u0667": "7", "\u0668": "8", "\u0669": "9", "\u06F0": "0", "\u06F1": "1", "\u06F2": "2", "\u06F3": "3", "\u06F4": "4", "\u06F5": "5", "\u06F6": "6", "\u06F7": "7", "\u06F8": "8", "\u06F9": "9" };
  function deAr(v) { return v.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, function (c) { return LAT[c] || c; }); }
  var RE_MAIL = /[A-Za-z0-9._%+\u0660-\u0669-]+@[A-Za-z0-9.\u0660-\u0669-]+\.[A-Za-z]{2,}/;
  var RE_URL = /(https?:\/\/|www\.)[^\s<>"']+/i;
  var RE_DOM = /[A-Za-z0-9-]+\.(com|net|org|io|dev|app|me|co|info|xyz|shop|store|site|online|eg)\b/i;
  function protectedText(v) {
    if (!v || !AR_D.test(v)) return false;
    if (RE_MAIL.test(v) || RE_URL.test(v) || RE_DOM.test(v)) return true;
    return false;
  }
  function safeZone(el) {
    for (var e = el; e && e.nodeType === 1; e = e.parentNode) {
      var t = e.tagName;
      if (t === "INPUT" || t === "TEXTAREA" || t === "SELECT" || t === "CODE" || t === "SCRIPT" || t === "STYLE") return true;
      if (e.getAttribute && e.getAttribute("dir") === "ltr") return true;
      var cn = " " + (e.className && e.className.baseVal != null ? e.className.baseVal : (e.className || "")) + " ";
      if (/\s(email|mail|link|url|code|token|key|serial|iban|handle|username)\s/i.test(cn)) return true;
      if (t === "A" && e.getAttribute("href")) return true;
    }
    return false;
  }
  function guardText(n) {
    if (!n || n.nodeType !== 3) return;
    var v = n.nodeValue;
    if (!protectedText(v)) return;
    var host = n.parentNode;
    if (!host || host.nodeType !== 1 || safeZone(host)) return;
    /* mark the smallest element that is essentially just this email/link, so the app's own
       converter leaves it alone from now on */
    try {
      var whole = host.textContent || "";
      var rest = whole.replace(RE_MAIL, "").replace(RE_URL, "").replace(RE_DOM, "");
      if (whole.length <= 160 && !/[\u0600-\u06FF]/.test(rest)) host.setAttribute("dir", "ltr");
    } catch (x) {}
    n.nodeValue = deAr(v);
  }
  function guardPass(root) {
    try {
      var el = root && root.nodeType === 3 ? root.parentNode : root;
      if (!el || !el.querySelectorAll) return;
      var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null, false), n;
      while ((n = w.nextNode())) guardText(n);
    } catch (x) {}
  }
  guardPass(document.body || document.documentElement);
  try {
    var gq = 0;
    new MutationObserver(function (ms) {
      if (gq) return;
      gq = 1;
      setTimeout(function () {
        gq = 0;
        for (var i = 0; i < ms.length; i++) {
          var m = ms[i];
          if (m.type === "characterData") { guardText(m.target); continue; }
          for (var j = 0; j < m.addedNodes.length; j++) {
            var a = m.addedNodes[j];
            if (a.nodeType === 3) guardText(a); else guardPass(a);
          }
        }
      }, 60);
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  } catch (e) {}

  /* ---------- v23: Arabic counting for counters and labels ----------
     «١ أكلات» and «٥ دقيقة» are both wrong Arabic. One helper decides the form:
     one / two carry the count themselves, 0 and 3-10 take the few form, 11+ the many form.
       mhPlural(1,'أكلة واحدة','أكلتين','أكلات','أكلة')  -> «أكلة واحدة»
       mhPlural(4,'أكلة واحدة','أكلتين','أكلات','أكلة')  -> «٤ أكلات»
       mhPlural(12,'أكلة واحدة','أكلتين','أكلات','أكلة') -> «١٢ أكلة»
     v24: an optional sixth argument gives the wording for zero, so a page that wants
     «مفيش نواقص» instead of «٠ أصناف ناقصة» passes it and needs no if of its own:
       mhPlural(0,'صنف ناقص','صنفين ناقصين','أصناف ناقصة','صنف ناقص','مفيش نواقص')
     Without it, zero keeps the few form. */
  function mhPlural(n, one, two, few, many, zero) {
    /* v25: accepts Arabic-Indic digits too (ai(8) -> «٨» was read as 0) */
    n = Math.abs(parseInt(deAr(String(n == null ? "" : n)), 10) || 0);
    if (n === 1) return one;
    if (n === 2) return two;
    if (n === 0 && zero != null && zero !== '') return zero;
    var s = String(n).replace(/[0-9]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 1632 - 48); });
    return s + ' ' + (n <= 10 ? few : many);
  }
  window.mhPlural = mhPlural;
  window.MHDigits = { deAr: deAr, guardPass: guardPass, plural: mhPlural };

  document.addEventListener("input", function (e) {
    var t = e.target;
    if (!t || (t.tagName !== "INPUT" && t.tagName !== "TEXTAREA")) return;
    if (t.tagName === "INPUT") {
      var ty = typeOf(t);
      if (ty !== "number" && !SAFE[ty]) return;        /* passwords, emails, urls, dates stay exactly as typed */
    }
    var v = t.value;
    if (!v || (!reDigit.test(v) && v.indexOf(",") < 0)) return;
    var shaped = reShape.test(toLatin(v));
    if (!shaped && !isNumeric(t)) return;
    var n = normalize(v);
    if (n === v) return;
    var p = t.selectionStart;
    t.value = n;
    if (p != null) {
      var d = n.length - v.length;
      try { t.setSelectionRange(Math.max(0, p + d), Math.max(0, p + d)); } catch (x) {}
    }
  }, true);
})();

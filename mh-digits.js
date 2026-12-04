/* mh-digits.js : Arabic/Persian digits and separators typed into number fields become Latin digits.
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
      /* The rights line: Arabic words, the year stays Latin even in apps that Arabize
         digits while rendering. Touches footer text only, never script strings. */
      try {
        var reEn = /©[\s\u200e\u200f\u061c]*(\d{4})\s*Mostafa\s*Hesham[,،]?\s*all\s*rights\s*reserved\.?/i;
        var reArYr = /©[\s\u200e\u200f\u061c]*([٠-٩]{4})/;
        var normalizeFoot = function (f) {
          var tw = document.createTreeWalker(f, NodeFilter.SHOW_TEXT, null, false), tn;
          while ((tn = tw.nextNode())) {
            var tv = tn.nodeValue;
            if (!tv) continue;
            if (reEn.test(tv)) {
              tn.nodeValue = tv.replace(reEn, '© $1 مصطفى هشام. جميع الحقوق محفوظة.');
              if (tn.parentNode && tn.parentNode.getAttribute && tn.parentNode.getAttribute('dir') === 'ltr') tn.parentNode.setAttribute('dir', 'auto');
            } else if (reArYr.test(tv)) {
              tn.nodeValue = tv.replace(reArYr, function (m, y) {
                return '© ' + y.replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 1632); });
              });
            }
          }
        };
        /* The year gets its own dir="ltr" (and data-noar) span, so an app that Arabizes
           every text node it sees skips it by its own rule instead of fighting us.
           Idempotent: a year already inside such a span is left alone. */
        var wrapYear = function (f) {
          var tw = document.createTreeWalker(f, NodeFilter.SHOW_TEXT, null, false), tn;
          while ((tn = tw.nextNode())) {
            var tv = tn.nodeValue || '';
            if (!/©/.test(tv)) continue;
            var pn = tn.parentNode;
            if (!pn || !pn.getAttribute) continue;
            if (pn.getAttribute('dir') === 'ltr' || pn.getAttribute('data-noar') === '1') continue;
            var m = tv.match(/©[\s\u200e\u200f\u061c]*([0-9]{4})/);
            if (!m) continue;
            var idx = tv.indexOf(m[1], m.index);
            if (idx < 0) continue;
            var before = tv.slice(0, idx), after = tv.slice(idx + 4);
            var sp = document.createElement('span');
            sp.setAttribute('dir', 'ltr');
            sp.setAttribute('data-noar', '1');
            sp.textContent = m[1];
            if (before) pn.insertBefore(document.createTextNode(before), tn);
            pn.insertBefore(sp, tn);
            if (after) pn.insertBefore(document.createTextNode(after), tn);
            pn.removeChild(tn);
            return true;
          }
          return false;
        };
        var footPass = function () {
          var fs0 = document.querySelectorAll('.site-foot,footer');
          for (var k = 0; k < fs0.length; k++) {
            normalizeFoot(fs0[k]);
            for (var y = 0; y < 4 && wrapYear(fs0[k]); y++) {}
            if (!fs0[k].__mhFoot && window.MutationObserver) {
              fs0[k].__mhFoot = new MutationObserver(function () {
                /* Guard: never fight another script forever. Give up after 12 rewrites. */
                var f2 = this.__el;
                f2.__mhN = (f2.__mhN || 0) + 1;
                if (f2.__mhN > 12) { try { this.disconnect(); } catch (x) {} return; }
                normalizeFoot(f2);
                for (var y2 = 0; y2 < 4 && wrapYear(f2); y2++) {}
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
    /* Apps that re-render their footer after the first paint: keep the year Latin. */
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

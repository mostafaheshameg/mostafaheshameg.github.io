/* ============================================================
   laqta-fixes.js  —  Laqta (لقطة) — patch layer for the app shell
   Loaded with one line in index.html:
     <script src="laqta-fixes.js" defer></script>          (app root)
     <script src="../laqta-fixes.js" defer></script>      (beta/)
   No build step, no dependency on bundle internals beyond the
   two globals the bundle itself publishes (__LQLOGO, imgFail).
   ------------------------------------------------------------
   §1  Store logos: retry one level up, then fall back to the
       clean mono tile instead of a broken image.
   §2  "هل العرض ده حقيقي؟" button + panel on the product page.
   ============================================================ */
(function () {
  'use strict';
  if (window.__lqFixes) return;
  window.__lqFixes = 1;

  var AR = '٠١٢٣٤٥٦٧٨٩';
  function ar(n) {
    var s = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return s.replace(/[0-9]/g, function (d) { return AR[+d]; });
  }
  function arp(n) {
    var r = Math.round(n * 100) / 100;
    var str = r % 1 === 0 ? String(r) : String(r);
    var parts = str.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('\u066B').replace(/[0-9]/g, function (d) { return AR[+d]; });
  }
  function times(n) {
    if (n === 1) return 'مرة واحدة';
    if (n === 2) return 'مرتين';
    if (n <= 10) return ar(n) + ' مرات';
    return ar(n) + ' مرة';
  }
  function num(s) {
    var t = String(s == null ? '' : s)
      .replace(/\u066B/g, '.').replace(/\u066C/g, '')
      .replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 1632); })
      .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 1776); })
      .replace(/[^\d.]/g, '');
    var v = parseFloat(t);
    return isFinite(v) ? v : NaN;
  }

  /* ----------------------------------------------------------
     §1  Store logos
     The bundle maps stores to relative paths ("logos/jumia.webp")
     which only resolve when the app is served from its own root.
     Under /beta/ they 404. We do not rewrite the map; we catch the
     error, retry one directory up once, then swap in the mono tile
     the bundle itself uses when a store has no logo at all.
     ---------------------------------------------------------- */
  var MONO_SVG = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 9.5 5 5h14l1.5 4.5"/><path d="M4 9.5h16V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z"/><path d="M9.5 20v-5h5v5"/></svg>';

  function toMono(img) {
    try {
      var i = document.createElement('i');
      i.className = 'slogo mono';
      i.setAttribute('aria-hidden', 'true');
      if (img.style && img.style.background) i.style.background = img.style.background;
      i.innerHTML = MONO_SVG;
      if (img.parentNode) img.parentNode.replaceChild(i, img);
    } catch (e) {}
  }

  function wrapImgFail() {
    var orig = window.imgFail;
    if (typeof orig !== 'function' || orig.__lqWrapped) return;
    var wrapped = function (img) {
      try {
        var src = String((img && (img.getAttribute('src') || img.currentSrc)) || '');
        var m = /(?:^|\/)logos\/([^\/?#]+)/.exec(src);
        if (m) {
          if (!img.getAttribute('data-lqr')) {
            img.setAttribute('data-lqr', '1');
            img.setAttribute('src', '../logos/' + m[1]);
            return;
          }
          toMono(img);
          return;
        }
      } catch (e) {}
      return orig.apply(this, arguments);
    };
    wrapped.__lqWrapped = 1;
    window.imgFail = wrapped;
  }
  wrapImgFail();

  // images that already failed before we loaded: retry them once, then mono
  function sweep() {
    var imgs = document.querySelectorAll('img.slogo[src*="/logos/"], img.slogo[src^="logos/"]');
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      if (img.complete && img.naturalWidth === 0) {
        if (typeof window.imgFail === 'function') window.imgFail(img);
        else toMono(img);
      }
    }
  }

  // the bundle may publish imgFail after us
  var tries = 0;
  var iv = setInterval(function () {
    wrapImgFail();
    if (window.imgFail && window.imgFail.__lqWrapped) clearInterval(iv);
    if (++tries > 60) clearInterval(iv);
  }, 250);

  /* ----------------------------------------------------------
     §2  "هل العرض ده حقيقي؟"
     ---------------------------------------------------------- */
  var CSS =
    '.lqrq{margin:10px 0 0;border:1px solid var(--line);background:var(--card);border-radius:var(--r);overflow:hidden}' +
    '.lqrq-b{display:flex;align-items:center;gap:9px;width:100%;padding:12px 13px;background:none;border:0;font:inherit;color:var(--ink);text-align:start;cursor:pointer}' +
    '.lqrq-b .ic{flex:0 0 26px;height:26px;border-radius:9px;background:var(--accent-soft);color:var(--accent);display:grid;place-items:center}' +
    '.lqrq-b .tx{flex:1;font-size:13.5px;font-weight:800;line-height:1.35}' +
    '.lqrq-b .ch{flex:0 0 auto;color:var(--ink3);transition:transform .18s}' +
    '.lqrq[data-open="1"] .lqrq-b .ch{transform:rotate(180deg)}' +
    '.lqrq-p{display:none;padding:0 13px 13px}' +
    '.lqrq[data-open="1"] .lqrq-p{display:block}' +
    '.lqrq-v{display:flex;gap:8px;align-items:flex-start;padding:10px 11px;border-radius:12px;font-size:12.5px;line-height:1.6;font-weight:600;background:var(--bg);border:1px solid var(--line);color:var(--ink2)}' +
    '.lqrq-v i{flex:0 0 7px;width:7px;height:7px;border-radius:50%;background:var(--ink3);margin-top:6px}' +
    '.lqrq-v.good{background:var(--accent-soft);border-color:var(--accent);color:var(--ink)}' +
    '.lqrq-v.good i{background:var(--accent)}' +
    '.lqrq-v.warn{background:rgba(217,119,6,.10);border-color:rgba(217,119,6,.45);color:var(--ink)}' +
    '.lqrq-v.warn i{background:#d97706}' +
    '.lqrq-v.bad{background:var(--deal-soft);border-color:var(--deal);color:var(--ink)}' +
    '.lqrq-v.bad i{background:var(--deal)}' +
    '.lqrq-rows{margin:10px 0 0}' +
    '.lqrq-r{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:7px 2px;border-bottom:1px solid var(--line);font-size:12.5px}' +
    '.lqrq-r:last-child{border-bottom:0}' +
    '.lqrq-r span{color:var(--ink2)}' +
    '.lqrq-r b{font-weight:800;font-size:12.5px;text-align:end}' +
    '.lqrq-note{margin:8px 2px 0;font-size:11.5px;line-height:1.65;color:var(--ink3)}' +
    '.lqrq-cta{display:block;margin-top:10px;text-align:center;text-decoration:none;background:var(--ink);color:var(--bg);border-radius:12px;padding:11px;font-size:13px;font-weight:800}' +
    '.lqtool-h{display:flex;align-items:baseline;gap:7px;margin:4px 2px 7px}' +
    '.lqtool-h b{font-size:12px;font-weight:800;color:var(--ink2)}' +
    '.lqtool-h em{font-size:11px;font-style:normal;color:var(--ink3)}' +
    '.lqtool-a{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;text-align:center;padding:9px 10px;font-size:12.5px;font-weight:700;border-radius:11px;border:1px dashed var(--line);background:transparent;color:var(--ink2);text-decoration:none}' +
    '.lqtool-a:active{background:var(--accent-soft);color:var(--ink)}' +
    '.lqtool-h b,.lqtool-h em{color:var(--ink2,#5b6562)}' +
    '.lqtool-h em{color:var(--ink3,#8a9390)}' +
    '.fitbanner[data-lqtool]{border-style:dashed;background:transparent;box-shadow:none}' +
    '.lqtool-chip{display:inline-block;margin-inline-start:6px;font-size:10px;font-weight:800;padding:2px 7px;border-radius:7px;background:transparent;color:var(--ink2,#5b6562);border:1px dashed var(--line,#dcd8d0);vertical-align:middle}';

  function css() {
    if (document.getElementById('lqrq-css')) return;
    var s = document.createElement('style');
    s.id = 'lqrq-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  var SHIELD = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.2 5 6v5.5c0 4.2 2.9 7.6 7 9.3 4.1-1.7 7-5.1 7-9.3V6Z"/><path d="m9 12 2.2 2.2L15.4 10"/></svg>';
  var CHEV = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

  function dealId() {
    var m = /^#\/d\/([^\/?]+)/.exec(location.hash || '');
    return m ? decodeURIComponent(m[1]) : '';
  }

  function metaVal(root, label) {
    var divs = root.querySelectorAll('.meta > div');
    for (var i = 0; i < divs.length; i++) {
      var t = (divs[i].textContent || '').trim();
      if (t.indexOf(label) === 0) {
        var b = divs[i].querySelector('b');
        return b ? (b.textContent || '').trim() : t.slice(label.length).trim();
      }
    }
    return '';
  }

  function hist(id) {
    var key = String(id).slice(0, 2);
    return fetch('hist/' + encodeURIComponent(key) + '.json', { cache: 'force-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        var arr = (j && j[id]) || [];
        var seen = {}, pts = [];
        (Array.isArray(arr) ? arr : []).forEach(function (x) {
          if (!x) return;
          var t, p;
          if (Array.isArray(x)) { t = x[0]; p = Number(x[1]); } else { t = x.t; p = Number(x.p); }
          if (!isFinite(p) || p <= 0) return;
          var ms = typeof t === 'number' ? t : Date.parse(t);
          if (!isFinite(ms) || seen[ms]) return;
          seen[ms] = 1;
          pts.push({ ms: ms, p: p });
        });
        pts.sort(function (a, b) { return a.ms - b.ms; });
        return pts;
      })
      .catch(function () { return []; });
  }

  // the app already renders "نفس المنتج في متاجر تانية" into #lqx-grp
  function cheaperElsewhere(root) {
    var g = root.querySelector('#lqx-grp');
    if (!g) return null;
    var tip = g.querySelector('.tipx');
    if (!tip) return null;
    var txt = (tip.textContent || '').replace(/\s+/g, ' ').trim();
    return txt || null;
  }

  function build(root, id, src) {
    var p, o, store, seen, cta;
    if (src) {
      p = src.p; o = src.o; store = src.store; seen = src.seen;
      cta = src.href ? { href: src.href } : null;
    } else {
      var priceEl = root.querySelector('.pbox .price');
      p = priceEl ? num(priceEl.textContent) : NaN;
      var oldEl = root.querySelector('.pbox .old');
      o = oldEl ? num(oldEl.textContent) : NaN;
      store = metaVal(root, 'المتجر') || 'المتجر';
      seen = metaVal(root, 'آخر تحقق');
      cta = root.querySelector('a.main-btn[href^="http"], .pbox a[href^="http"], a.buy[href^="http"]');
    }
    if (!isFinite(p)) return;

    var wrap = document.createElement('div');
    wrap.className = 'lqrq';
    wrap.setAttribute('data-deal', id);
    wrap.innerHTML =
      '<button class="lqrq-b" type="button" aria-expanded="false">' +
        '<span class="ic">' + SHIELD + '</span>' +
        '<span class="tx">هل العرض ده حقيقي؟</span>' +
        '<span class="ch">' + CHEV + '</span>' +
      '</button>' +
      '<div class="lqrq-p"><div class="lqrq-v"><i></i><span>بنتأكد من السعر…</span></div>' +
      '<div class="lqrq-rows"></div><p class="lqrq-note"></p></div>';

    var anchor = (src && src.mountAfter) || root.querySelector('.meta');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(wrap, anchor.nextSibling);
    else root.appendChild(wrap);

    var btn = wrap.querySelector('.lqrq-b');
    var body = wrap.querySelector('.lqrq-p');
    var done = false;

    // the app can fill its "أرخص في المتاجر" row after we rendered: never let
    // our verdict contradict the row the user can see above us
    function recheckCheap() {
      var rows = root.querySelectorAll('.prow-i');
      for (var i = 0; i < rows.length; i++) {
        if (/أرخص في المتاجر/.test((rows[i].querySelector('span') || {}).textContent || '')) {
          var v = String((rows[i].querySelector('b') || {}).textContent || '').trim();
          var el = wrap.querySelector('.lqrq-v');
          if (v.length > 1 && el && !/warn|bad/.test(el.className)) {
            el.className = 'lqrq-v warn';
            el.querySelector('span').textContent = 'السعر ده مش أرخص سعر. فيه متجر تاني أرخص — شوف سطر «أرخص في المتاجر» فوق.';
          }
        }
      }
    }

    function open() {
      wrap.setAttribute('data-open', '1');
      btn.setAttribute('aria-expanded', 'true');
      try { sessionStorage.setItem('lqrq:' + id, '1'); } catch (e) {}
      if (!done) { done = true; fill(); } else { recheckCheap(); }
    }
    function close() {
      wrap.removeAttribute('data-open');
      btn.setAttribute('aria-expanded', 'false');
      try { sessionStorage.removeItem('lqrq:' + id); } catch (e) {}
    }
    btn.addEventListener('click', function () {
      if (wrap.getAttribute('data-open') === '1') close(); else open();
    });

    function fill() {
      hist(id).then(function (pts) {
        var n = pts.length;
        var min = n ? Math.min.apply(null, pts.map(function (x) { return x.p; })) : NaN;
        var max = n ? Math.max.apply(null, pts.map(function (x) { return x.p; })) : NaN;
        var changes = 0;
        for (var i = 1; i < n; i++) if (pts[i].p !== pts[i - 1].p) changes++;
        var last = n ? pts[n - 1] : null;

        var kind = 'unk', text = '';
        var cheaper = '';
        if (src && src.cheap && String(src.cheap).length > 1) {
          cheaper = 'السعر ده مش أرخص سعر. فيه متجر تاني أرخص — شوف سطر «أرخص في المتاجر» فوق.';
        } else {
          cheaper = cheaperElsewhere(root);
        }

        if (cheaper) {
          kind = 'warn';
          text = cheaper;
        } else if (n >= 2 && isFinite(o) && o > 0 && max < o * 0.95) {
          kind = 'bad';
          text = 'الخصم مش حقيقي. السعر قبل الخصم اللي مكتوب (' + arp(o) + ' ج.م) عمره ما ظهر في اللي سجّلناه؛ أعلى سعر شفناه ' + arp(max) + ' ج.م.';
        } else if (n >= 2 && min < p * 0.98) {
          kind = 'warn';
          text = 'السعر نزل قبل كده لـ ' + arp(min) + ' ج.م. مش أسوأ سعر، بس مش أحسن سعر شفناه.';
        } else if (n >= 2) {
          kind = 'good';
          text = 'السعر ده أقل سعر سجّلناه من أول ما بنتابع العرض، ولسه ثابت.';
        } else if (isFinite(o) && o > 0) {
          kind = 'unk';
          text = 'السعر الحالي جايبينه من صفحة ' + store + ' نفسها. الخصم اللي مكتوب لسه مش متأكدين منه — محتاجين نسجّل السعر فترة أطول عشان نقارن.';
        } else {
          kind = 'unk';
          text = 'السعر جايبينه من صفحة ' + store + ' نفسها، ومفيش خصم مكتوب عليه.';
        }

        var v = wrap.querySelector('.lqrq-v');
        v.className = 'lqrq-v ' + kind;
        v.querySelector('span').textContent = text;

        var rows = [];
        if (seen) rows.push(['آخر مرة شفنا السعر', seen]);
        else if (last) rows.push(['آخر مرة شفنا السعر', dateAr(last.ms)]);
        rows.push(['السعر اللي عندنا', arp(p) + ' ج.م']);
        if (isFinite(o) && o > 0) rows.push(['السعر قبل الخصم', arp(o) + ' ج.م']);
        if (n >= 2) rows.push(['السعر اتغير', changes ? times(changes) : 'لسه مسجلناش تغييرات']);
        else rows.push(['السعر اتغير', 'لسه مسجلناش تغييرات']);
        if (n >= 2) rows.push(['أرخص سعر سجّلناه', arp(min) + ' ج.م']);
        if (n >= 2) rows.push(['عدد المرات اللي شفناه', times(n)]);

        wrap.querySelector('.lqrq-rows').innerHTML = rows.map(function (r) {
          return '<div class="lqrq-r"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>';
        }).join('');

        wrap.querySelector('.lqrq-note').textContent =
          'بنجيب السعر من صفحة ' + store + ' نفسها وبنحدّثه كل يوم.' +
          (src ? '' : ' التفاصيل الكاملة تحت في «السعر عبر الوقت» و«نفس المنتج في متاجر تانية».');

        if (cta && cta.href) {
          var a = document.createElement('a');
          a.className = 'lqrq-cta';
          a.href = cta.href;
          a.target = '_blank';
          a.rel = 'noopener nofollow sponsored';
          a.textContent = 'افتح صفحة العرض على ' + store;
          body.appendChild(a);
        }
      });
    }

    try { if (sessionStorage.getItem('lqrq:' + id) === '1') open(); } catch (e) {}
  }

  function dateAr(ms) {
    try {
      var d = new Date(ms);
      var MO = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
      return ar(d.getDate()) + ' ' + MO[d.getMonth()];
    } catch (e) { return ''; }
  }

  // The home screen shows two tool buttons ("نسّق لي طقم", "اسألني") as
  // ordinary cards at the top of the offers stream, so they get tapped as if
  // they were offers. Label the row as tools and restyle the buttons so they
  // cannot be mistaken for a deal card.
  function toolRow(root) {
    var fit = root.querySelector('a[href="#/fit"]');
    if (!fit) return;
    var row = fit.parentElement;
    if (!row || row.getAttribute('data-lqtool')) return;
    if (row.querySelectorAll('a').length < 2) return;
    row.setAttribute('data-lqtool', '1');
    var links = row.querySelectorAll('a');
    for (var i = 0; i < links.length; i++) {
      links[i].className = 'lqtool-a';
      links[i].removeAttribute('style');
    }
    var h = document.createElement('div');
    h.className = 'lqtool-h';
    h.innerHTML = '<b>أدوات</b><em>حاجات تساعدك تختار، مش عروض</em>';
    row.parentNode.insertBefore(h, row);
  }

  // New design (the one served at the app root now): a full width .fitbanner
  // sits directly above the deals grid and opens the outfit builder, so it
  // reads like the first offer in the list.
  function toolBanner() {
    var b = document.querySelector('#fitopen, .fitbanner');
    if (!b || b.getAttribute('data-lqtool')) return;
    b.setAttribute('data-lqtool', '1');
    var h = document.createElement('div');
    h.className = 'lqtool-h';
    h.innerHTML = '<b>أدوات</b><em>حاجات تساعدك تختار، مش عروض</em>';
    b.parentNode.insertBefore(h, b);
    var t = b.querySelector('.ftt');
    if (t && !t.querySelector('.lqtool-chip')) {
      var chip = document.createElement('span');
      chip.className = 'lqtool-chip';
      chip.textContent = 'أداة';
      t.appendChild(chip);
    }
  }

  // New design: the offer detail is an overlay (#pview.pview.open) built from
  // .pbody > .pinfo. Price, old price, last update and the buy link have ids.
  function buildNew() {
    var pv = document.getElementById('pview');
    if (!pv || !pv.classList.contains('open')) return;
    var pinfo = pv.querySelector('.pinfo');
    if (!pinfo) return;
    var id = window.__lqCurId || '';
    var cur = pinfo.querySelector('.lqrq');
    if (cur && cur.getAttribute('data-deal') === id) return;
    if (cur && cur.parentNode) cur.parentNode.removeChild(cur);

    var pEl = pv.querySelector('#pprice');
    var p = pEl ? num(pEl.textContent) : NaN;
    if (!isFinite(p)) return;
    var oEl = pv.querySelector('#pold');
    var o = oEl ? num(oEl.textContent) : NaN;
    var storeEl = pv.querySelector('#pstore, .pstore .nm');
    var store = storeEl ? String(storeEl.textContent || '').replace(/\s+/g, ' ').trim() : '';
    var upd = pv.querySelector('#pupd');
    var buy = pv.querySelector('.cta-inline a[href^="http"], a.buy[href^="http"]');
    var cheapRow = null, rowsAll = pv.querySelectorAll('.prow-i');
    for (var ri = 0; ri < rowsAll.length; ri++) {
      if (/أرخص في المتاجر/.test((rowsAll[ri].querySelector('span') || {}).textContent || '')) cheapRow = rowsAll[ri];
    }
    var cheapTxt = cheapRow ? String((cheapRow.querySelector('b') || {}).textContent || '').trim() : '';

    build(pinfo, id, {
      p: p,
      o: o,
      store: store || 'المتجر',
      seen: upd ? String(upd.textContent || '').trim() : '',
      href: buy ? buy.href : '',
      cheap: cheapTxt,
      mountAfter: pv.querySelector('.prows') || pv.querySelector('.pnote')
    });
  }

  // remember which card opened the detail, so we know which hist file to read
  document.addEventListener('click', function (e) {
    var el = e.target;
    while (el && el !== document) {
      if (el.getAttribute && el.getAttribute('data-id') && el.classList && el.classList.contains('card')) {
        window.__lqCurId = el.getAttribute('data-id');
        return;
      }
      el = el.parentNode;
    }
  }, true);

  function tick() {
    var root = document.getElementById('view') || document.querySelector('main.wrap') || document.body;
    if (!root) return;
    css();
    toolRow(root);
    toolBanner();
    buildNew();
    var id = dealId();
    if (!id) return;
    if (root.querySelector('.lqrq')) return;
    if (!root.querySelector('.pbox')) return;
    build(root, id);
  }

  var raf = 0;
  function soon() {
    if (raf) return;
    raf = requestAnimationFrame(function () { raf = 0; tick(); });
  }

  window.addEventListener('hashchange', function () { setTimeout(soon, 60); });
  var watched = false;
  function init() {
    var root = document.getElementById('view') || document.body;
    if (root && window.MutationObserver && !watched) {
      watched = true;
      new MutationObserver(soon).observe(root, { childList: true, subtree: true });
    }
    soon();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  setTimeout(init, 400);
  setTimeout(init, 1400);
  setTimeout(sweep, 900);
  setTimeout(sweep, 2200);
  setTimeout(sweep, 4000);
  /* §3  Search cache: the last five searches painted from localStorage in the frame after the
     keystroke, then replaced by the engine's own cards. Keyed by the data pin, so a new pin drops
     every entry (an old price is worse than a short wait); an entry older than an hour says
     «بيتحدّث» while the fresh answer lands. Main 07:31 18/12. */
  (function () {
    var KEY = 'lq.qc.v2', MAX = 5, STALE = 3600000;
    function pin() {
      try {
        var h = (window.LQ_HOSTS && window.LQ_HOSTS.raw) || '';
        var m = /([0-9a-f]{10,40})\//.exec(h);
        return m ? m[1] : '';
      } catch (e) { return ''; }
    }
    function read() { try { var d = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(d) ? d : []; } catch (e) { return []; } }
    function write(l) { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, MAX))); } catch (e) {} }
    function find(q) {
      var p = pin(); if (!p || !q) return null;
      var l = read();
      for (var i = 0; i < l.length; i++) { var e = l[i]; if (e && e.pin === p && e.q === q && e.html) return e; }
      return null;
    }
    function save(q, html, counter) {
      var p = pin(); if (!p || !q || !html) return;
      var l = read().filter(function (e) { return !(e && e.pin === p && e.q === q); });
      l.unshift({ q: q, pin: p, at: Date.now(), html: html, counter: counter });
      write(l);
    }
    function dropOldPins() {
      var p = pin(); if (!p) return;
      var l = read(), keep = l.filter(function (e) { return e && e.pin === p; });
      if (keep.length !== l.length) write(keep);
    }
    function box() { return document.getElementById('q'); }
    function grid() { return document.getElementById('grid'); }
    function counter() { return document.getElementById('gridcount'); }
    var painted = '';
    function paint() {
      var b = box(), g = grid(), c = counter();
      if (!b || !g || !c) return;
      var q = String(b.value || '').trim();
      if (!q || painted === q) return;
      if (g.querySelector('.card')) return;      /* the engine already drew this query */
      var e = find(q); if (!e) return;
      painted = q;
      g.innerHTML = e.html;
      var age = Date.now() - (e.at || 0);
      c.textContent = (e.counter || '') + (age > STALE ? ' · بيتحدّث' : '');
    }
    function tick() { setTimeout(paint, 60); }
    document.addEventListener('input', function (ev) { if (ev.target && ev.target.id === 'q') tick(); }, true);
    var t = null;
    function maybeSave() {
      var b = box(), g = grid(), c = counter();
      if (!b || !g || !c) return;
      var q = String(b.value || '').trim();
      var txt = c.textContent || '';
      if (!q || !/^\u0645\u0639\u0631\u0648\u0636 [0-9\u0660-\u0669]/.test(txt)) return;
      if (!g.querySelector('.card:not(.sk)')) return;
      if (String(q) !== q) return;
      save(q, g.innerHTML, txt);
      painted = q;
    }
    function arm() { clearTimeout(t); t = setTimeout(maybeSave, 900); }
    function start() {
      var g = grid();
      if (g && window.MutationObserver) new MutationObserver(arm).observe(g, { childList: true });
      var c = counter();
      if (c && window.MutationObserver) new MutationObserver(arm).observe(c, { childList: true, characterData: true, subtree: true });
      dropOldPins(); tick();
    }
    if (document.readyState !== 'loading') start(); else document.addEventListener('DOMContentLoaded', start);
  })();
})();

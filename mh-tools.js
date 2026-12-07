/* mh-tools.js - شريط أدوات موحّد لكل التطبيقات: مشاركة، واتساب، طباعة/PDF، نسخة احتياطية، استرجاع.
   إضافي فقط: مابيلمسش كود التطبيق، وبيحط نفسه قبل الفوتر. */
(function () {
  if (window.MHTools) return;
  window.MHTools = { v: 1 };
  var path = location.pathname.replace(/\/+$/, '');
  var m = path.match(/\/apps\/([a-z0-9_-]+)$/i) || path.match(/\/([a-z0-9_-]+)$/i);
  var APP = (m && m[1]) || 'app';
  var TITLE = (document.title || '').split(/[،,|]/)[0].trim() || APP;

  function ar(s) {
    return String(s).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; });
  }
  function note(msg) {
    var t = document.getElementById('mhToolsNote');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(note._h);
    note._h = setTimeout(function () { t.classList.remove('on'); t.textContent = ''; }, 2400);
  }
  function keys() {
    var out = [];
    var pre = [APP + '.', 'mh.' + APP, APP + '_', 'mh:' + APP];
    var pth = location.pathname.replace(/\/+$/, '');
    var ns = ['inst.v1:' + pth, 'inst.v1:' + pth + '/', 'mh.v1:' + pth, 'mh.v1:' + pth + '/'];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i), hit = false, j;
        for (j = 0; j < pre.length; j++) { if (k.indexOf(pre[j]) === 0) { hit = true; break; } }
        if (!hit) { for (j = 0; j < ns.length; j++) { if (k === ns[j] || k.indexOf(ns[j]) === 0) { hit = true; break; } } }
        if (hit) out.push(k);
      }
    } catch (e) {}
    return out;
  }
  function copyFallback(t) {
    try {
      var ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-1000px;left:0;opacity:0';
      document.body.appendChild(ta);
      ta.select(); ta.setSelectionRange(0, t.length);
      var ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }
  function shareText() {
    return TITLE + ': ' + location.href;
  }
  function doShare() {
    var data = { title: TITLE, text: TITLE, url: location.href };
    if (navigator.share) {
      navigator.share(data).catch(function () {});
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(location.href).then(function () { note('اتنسخ اللينك'); }, function () {
        if (copyFallback(location.href)) note('اتنسخ اللينك'); else note('مش قادر أنسخ اللينك، انسخه من شريط العنوان');
      });
      return;
    }
    if (copyFallback(location.href)) { note('اتنسخ اللينك'); return; }
    note('انسخ اللينك من شريط العنوان');
  }
  function doWhats() {
    var u = 'https://wa.me/?text=' + encodeURIComponent(shareText());
    window.open(u, '_blank', 'noopener');
  }
  function doPrint() {
    if (!document.getElementById('mhToolsPrint')) {
      var st = document.createElement('style');
      st.id = 'mhToolsPrint';
      st.textContent = '@media print{header,.site-foot,#mhTools,.mhads,.mha-ads,nav,button,.btn{display:none !important}body{background:#fff !important;color:#000 !important}}';
      document.head.appendChild(st);
    }
    setTimeout(function () { window.print(); }, 60);
  }
  function doBackup() {
    var ks = keys(), data = {};
    ks.forEach(function (k) { try { data[k] = localStorage.getItem(k); } catch (e) {} });
    if (!ks.length) { note('مفيش بيانات محفوظة تتصدّر'); return; }
    var blob = new Blob([JSON.stringify({ app: APP, at: new Date().toISOString(), data: data }, null, 1)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = APP + '-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    note('نزّلت نسخة فيها ' + ar(ks.length) + ' مفتاح');
  }
  function doRestore() {
    var inp = document.getElementById('mhToolsFile');
    if (inp) { inp.click(); return; }
    inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'application/json,.json'; inp.id = 'mhToolsFile';
    inp.style.display = 'none';
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        var obj;
        try { obj = JSON.parse(r.result); } catch (e) { note('الملف مش مقروء'); return; }
        var data = (obj && obj.data) || obj;
        var n = 0;
        try {
          Object.keys(data).forEach(function (k) {
            if (typeof data[k] === 'string') { localStorage.setItem(k, data[k]); n++; }
          });
        } catch (e) { note('مش قادر أسترجع'); return; }
        note('اتسترجع ' + ar(n) + ' مفتاح، بنعيد التحميل');
        setTimeout(function () { location.reload(); }, 900);
      };
      r.readAsText(f);
    });
    document.body.appendChild(inp);
    inp.click();
  }

  function build() {
    if (document.getElementById('mhTools')) return;
    var wrap = document.createElement('section');
    wrap.id = 'mhTools';
    wrap.setAttribute('aria-label', 'أدوات التطبيق');
    wrap.style.cssText = 'margin:16px auto 8px;max-width:720px;padding:0 12px;font-family:inherit;direction:rtl';
    var hd = document.createElement('div');
    hd.textContent = 'أدوات سريعة';
    hd.style.cssText = 'text-align:center;font-size:12px;font-weight:700;opacity:.65;margin-bottom:8px';
    wrap.appendChild(hd);
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;justify-content:center';
    var items = [
      ['شارك', doShare], ['واتساب', doWhats], ['طباعة / PDF', doPrint], ['نسخة احتياطية', doBackup], ['استرجاع', doRestore]
    ];
    items.forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = it[0];
      b.style.cssText = 'font-family:inherit;font-size:13px;font-weight:700;padding:10px 14px;border-radius:12px;border:1px solid rgba(0,0,0,.14);background:rgba(0,0,0,.03);color:inherit;cursor:pointer;touch-action:manipulation';
      b.addEventListener('click', function (e) { e.preventDefault(); it[1](); });
      row.appendChild(b);
    });
    var nt = document.createElement('div');
    nt.id = 'mhToolsNote';
    nt.setAttribute('role', 'status');
    nt.setAttribute('aria-live', 'polite');
    if (!document.getElementById('mhToolsNoteCss')) {
      var st = document.createElement('style');
      st.id = 'mhToolsNoteCss';
      st.textContent = '#mhToolsNote{display:none;text-align:center;font-size:12px;font-weight:700;margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(0,0,0,.06)}#mhToolsNote.on{display:block}';
      document.head.appendChild(st);
    }
    wrap.appendChild(row);
    wrap.appendChild(nt);
    var foot = document.querySelector('footer.site-foot') || document.querySelector('footer');
    if (foot && foot.parentNode) foot.parentNode.insertBefore(wrap, foot);
    else document.body.appendChild(wrap);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();

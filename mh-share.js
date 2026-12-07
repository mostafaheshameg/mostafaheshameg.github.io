/* mh-share.js — share button for every app (Web Share on mobile, wa.me on desktop) */
(function () {
  'use strict';
  if (window.__mhShare) return;
  window.__mhShare = 1;

  var path = location.pathname || '/';
  if (path.indexOf('/apps/english/') === 0) return;   /* english excluded on purpose */

  var slug = (path.match(/^\/apps\/([^\/]+)\//) || [])[1] || '';
  var BAR = { domino: '.bar' };

  var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.7l6.8-4.1M8.6 13.3l6.8 4.1"/></svg>';
  var CSS = '.mhshare{flex:none;display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;min-width:36px;padding:0;margin:0;border-radius:12px;border:1px solid rgba(127,127,127,.28);background:rgba(127,127,127,.10);color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;line-height:0}'
          + '.mhshare svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}'
          + '.mhshare--wide{width:auto;min-width:0;height:38px;padding:0 14px;gap:8px;font-family:inherit;font-size:14px;font-weight:700}'
          + '.mhshare--wide span{line-height:1}'
          + '.mhshare:active{transform:scale(.94)}'
          + '.mhshare:focus-visible{outline:2px solid currentColor;outline-offset:2px}';

  function appName() {
    if (path === '/apps/' || path === '/apps/index.html') return 'تطبيقات نرد';
    var h = document.querySelector('header h1') || document.querySelector('h1');
    var t = '';
    if (h) {
      for (var i = 0; i < h.childNodes.length; i++) {
        var n = h.childNodes[i];
        if (n.nodeType === 3 && n.nodeValue && n.nodeValue.trim()) { t = n.nodeValue.trim(); break; }
      }
      if (!t) t = (h.textContent || '').trim();
    }
    if (!t) t = (document.title || '').split('|')[0].split('—')[0].trim();
    return t || 'تطبيقات نرد';
  }

  function shareUrl() {
    var m = path.match(/^\/apps\/([^\/]+)\//);
    if (m) return location.origin + '/apps/' + m[1] + '/';
    return location.origin + '/apps/';
  }

  function open() {
    var url = shareUrl(), text = 'جرّب ' + appName();
    var mobile = false;
    try { mobile = matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent); } catch (e) {}
    if (mobile && navigator.share) {
      try { navigator.share({ title: text, text: text, url: url }); return; } catch (e) {}
    }
    window.open('https://wa.me/?text=' + encodeURIComponent(text + '\n' + url), '_blank', 'noopener');
  }

  function makeBtn() {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'mhshare mhshare--wide';
    b.setAttribute('aria-label', 'شارك التطبيق');
    b.title = 'شارك التطبيق';
    b.innerHTML = ICON + '<span>شارك</span>';
    b.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); open(); });
    return b;
  }

  function vis(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function place(b) {
    var cands = [document.querySelector('header'), document.querySelector('.top'), document.querySelector('.hdr')];
    if (BAR[slug]) cands.push(document.querySelector(BAR[slug]));
    var h = null;
    for (var ci = 0; ci < cands.length; ci++) { if (vis(cands[ci])) { h = cands[ci]; break; } }
    if (h) {
      if (h.querySelector('.mhshare')) return true;
      var bar = h.querySelector('.topbar');
      if (bar) { bar.insertBefore(b, bar.firstChild); return true; }
      var kids = [].filter.call(h.children, vis);
      var hasNote = !!(h.querySelector('p.note, .note'));
      var hr0 = h.getBoundingClientRect();
      var over = false;
      for (var ki = 0; ki < kids.length; ki++) {
        var kr = kids[ki].getBoundingClientRect();
        if (kr.bottom > hr0.bottom + 1 || kr.top < hr0.top - 1) { over = true; break; }
      }
      if (hasNote || over) {
        var row = document.createElement('div');
        row.className = 'mhshare-row';
        row.style.cssText = 'display:flex;align-items:center;justify-content:flex-start;gap:8px;margin:8px 0 2px';
        row.appendChild(b);
        if (h.parentNode) h.parentNode.insertBefore(row, h.nextSibling);
        return true;
      }
      if (!/flex/.test(getComputedStyle(h).display)) {
        h.style.display = 'flex';
        h.style.alignItems = 'center';
        h.style.gap = '8px';
      }
      var brand = h.querySelector('.brand');
      if (brand) { brand.style.flex = '1'; brand.style.minWidth = '0'; }
      h.insertBefore(b, h.firstChild);
      return true;
    }
    var isHub = (path === '/apps/' || path === '/apps/index.html');
    if (isHub) {
      var lead = document.querySelector('.lead') || document.querySelector('h1');
      if (!lead || document.querySelector('.mhshare')) return !!lead;
      var wb = makeBtn();
      wb.className = 'mhshare mhshare--wide';
      wb.innerHTML = ICON + '<span>شارك التطبيقات</span>';
      lead.parentNode.insertBefore(wb, lead.nextSibling);
      return true;
    }
    var gate = document.querySelector('.gate');
    if (gate && vis(gate)) {
      if (document.querySelector('.mhshare')) return true;
      if (getComputedStyle(gate).position === 'static') gate.style.position = 'relative';
      b.style.position = 'absolute';
      b.style.top = '8px';
      b.style.right = '8px';
      b.style.zIndex = '3';
      gate.appendChild(b);
      return true;
    }
    return false;
  }

  function boot() {
    if (!document.getElementById('mhshare-css')) {
      var st = document.createElement('style');
      st.id = 'mhshare-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    var tries = 0;
    (function attempt() {
      if (place(makeBtn())) return;
      if (++tries > 40) return;
      setTimeout(attempt, 150);
    })();
    watch();
    var queued = 0;
    function watch() {
      try {
        new MutationObserver(function () {
          if (queued) return;
          queued = 1;
          setTimeout(function () {
            queued = 0;
            var cur = document.querySelector('.mhshare');
            if (cur && cur.isConnected) return;
            if (cur) cur.remove();
            place(makeBtn());
          }, 250);
        }).observe(document.body, { childList: true, subtree: true });
      } catch (e) {}
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

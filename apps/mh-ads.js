/* mh-ads.js : one small banner slot, safe by default.
   Does nothing until MH_ADS.key is set. Never runs offline, never in Quran. */
(function () {
  var C = window.MH_ADS || {};
  if (!C.key || !navigator.onLine) return;
  if (location.pathname.indexOf('/quran') === 0) return;
  var w = C.w || 320, h = C.h || 50;
  function mount() {
    if (document.getElementById('mh-ad-slot')) return;
    var box = document.createElement('div');
    box.id = 'mh-ad-slot';
    box.setAttribute('aria-label', 'إعلان');
    // Collapsed (no label, no gap) until the ad frame proves it has real content.
    var HID = 'height:0;min-height:0;margin:0;padding:0;overflow:hidden;opacity:0;pointer-events:none';
    var SHOW = 'margin:16px auto;max-width:min(' + w + 'px,100%);min-height:' + h +
      'px;text-align:center;overflow:hidden;opacity:.95';
    box.style.cssText = HID;
    var tag = document.createElement('div');
    tag.textContent = 'إعلان';
    tag.style.cssText = 'font-size:10px;opacity:.55;margin-bottom:2px';
    tag.style.display = 'none'; /* the label only appears with a real ad */
    var f = document.createElement('iframe');
    f.width = w; f.height = h;
    f.setAttribute('scrolling', 'no');
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    f.style.cssText = 'border:0;display:block;max-width:100%;margin:0 auto';
    // Ad code runs on its own origin (mh-ads-frame.github.io), never on the app origin.
    f.src = 'https://mh-ads-frame.github.io/ad.html';
    box.appendChild(tag); box.appendChild(f);
    var shown = false, hostEl = null;
    window.addEventListener('message', function (ev) {
      if (ev.source === f.contentWindow && ev.origin === 'https://mh-ads-frame.github.io' && ev.data === 'mh-ad-ok' && !shown) {
        shown = true; tag.style.display = ''; box.style.cssText = SHOW;
        if (hostEl) hostEl.style.display = '';
        // Narrow host (e.g. 232px home card): scale the 320px banner down instead of clipping it.
        var avail = box.parentNode ? box.parentNode.clientWidth : 0;
        if (avail && avail < w) {
          var sc = avail / w, wrap = document.createElement('div');
          wrap.style.cssText = 'width:' + Math.floor(w * sc) + 'px;height:' + Math.ceil(h * sc) + 'px;margin:0 auto;overflow:hidden';
          f.parentNode.insertBefore(wrap, f); wrap.appendChild(f);
          f.style.cssText = 'border:0;display:block;max-width:none;width:' + w + 'px;height:' + h + 'px;transform:scale(' + sc + ');transform-origin:0 0';
          box.style.minHeight = '0';
        }
      }
    });
    // No fill (blocked or empty inventory): remove the slot entirely. The frame checks for
    // twelve seconds (24 x 500ms); a slow mobile connection can take longer than six to get a
    // fill back, and removing at six threw away ads that were on their way. The box stays at
    // height 0 and takes no space until «mh-ad-ok», so the longer wait costs no layout.
    setTimeout(function () { if (!shown) { box.remove(); if (hostEl) hostEl.style.display = 'none'; } }, 12000);
    var host = C.target ? document.querySelector(C.target) : null;
    hostEl = host;
    if (host) { SHOW = SHOW.replace('margin:16px auto','margin:0 auto'); host.appendChild(box); host.style.contain = 'layout'; host.style.display = 'none'; }
    else {
      var ft = document.querySelector('footer');
      if (ft && ft.parentNode) ft.parentNode.insertBefore(box, ft);
      else document.body.appendChild(box);
    }
  }
  // Re-mount on demand (for a screen that opens after the first mount).
  window.__mhAdsRemount = function () {
    try { var o = document.getElementById('mh-ad-slot'); if (o && o.parentNode) o.parentNode.removeChild(o); } catch (e) {}
    try { mount(); } catch (e) {}
  };
  if ('IntersectionObserver' in window) { window.addEventListener('load', function () { setTimeout(mount, 2500); }); }
  else window.addEventListener('load', mount);
})();

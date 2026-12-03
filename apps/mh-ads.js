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
    box.style.cssText = 'margin:16px auto;max-width:min(' + w + 'px,100%);min-height:' + h +
      'px;text-align:center;overflow:hidden;opacity:.95';
    var tag = document.createElement('div');
    tag.textContent = 'إعلان';
    tag.style.cssText = 'font-size:10px;opacity:.55;margin-bottom:2px';
    var f = document.createElement('iframe');
    f.width = w; f.height = h; f.loading = 'lazy';
    f.setAttribute('scrolling', 'no');
    f.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
    f.style.cssText = 'border:0;display:block;max-width:100%;margin:0 auto';
    f.srcdoc = '<body style="margin:0"><script>atOptions={"key":"' + C.key +
      '","format":"iframe","height":' + h + ',"width":' + w + ',"params":{}};<\/script>' +
      '<script data-cfasync="false" src="https://bauval.org/22/' + C.key + '"><\/script></body>';
    box.appendChild(tag); box.appendChild(f);
    // No fill (adblock or empty inventory): remove the slot so no stray "إعلان" label stays.
    setTimeout(function () {
      try {
        if (!f.contentWindow || f.contentWindow.length === 0) box.remove();
      } catch (e) { /* cross-origin access denied means the ad frame is alive */ }
    }, 6000);
    var host = C.target ? document.querySelector(C.target) : null;
    if (host) { box.style.margin = '0'; host.style.height = 'auto'; host.style.contain = 'layout'; host.appendChild(box); }
    else {
      var ft = document.querySelector('footer');
      if (ft && ft.parentNode) ft.parentNode.insertBefore(box, ft);
      else document.body.appendChild(box);
    }
  }
  if ('IntersectionObserver' in window) { window.addEventListener('load', function () { setTimeout(mount, 2500); }); }
  else window.addEventListener('load', mount);
})();

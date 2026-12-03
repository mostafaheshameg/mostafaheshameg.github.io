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
    var f = document.createElement('iframe');
    f.width = w; f.height = h;
    f.setAttribute('scrolling', 'no');
    f.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
    f.style.cssText = 'border:0;display:block;max-width:100%;margin:0 auto';
    f.srcdoc = '<body style="margin:0"><script>atOptions={"key":"' + C.key +
      '","format":"iframe","height":' + h + ',"width":' + w + ',"params":{}};<\/script>' +
      '<script data-cfasync="false" src="https://bauval.org/22/' + C.key + '"><\/script>' +
      '<script>var n=0,t=setInterval(function(){n++;try{var i=document.querySelector("iframe"),d=i&&i.contentDocument;' +
      'if(d&&d.querySelector("img,video,canvas,object,embed,iframe")){clearInterval(t);parent.postMessage("mh-ad-ok","*");}}catch(e){}' +
      'if(n>24)clearInterval(t);},500);<\/script></body>';
    box.appendChild(tag); box.appendChild(f);
    var shown = false;
    window.addEventListener('message', function (ev) {
      if (ev.source === f.contentWindow && ev.data === 'mh-ad-ok' && !shown) { shown = true; box.style.cssText = SHOW; }
    });
    // No fill (blocked or empty inventory): remove the slot entirely.
    setTimeout(function () { if (!shown) box.remove(); }, 14000);
    var host = C.target ? document.querySelector(C.target) : null;
    if (host) { SHOW = SHOW.replace('margin:16px auto','margin:0 auto'); host.appendChild(box); host.style.contain = 'layout'; }
    else {
      var ft = document.querySelector('footer');
      if (ft && ft.parentNode) ft.parentNode.insertBefore(box, ft);
      else document.body.appendChild(box);
    }
  }
  if ('IntersectionObserver' in window) { window.addEventListener('load', function () { setTimeout(mount, 2500); }); }
  else window.addEventListener('load', mount);
})();

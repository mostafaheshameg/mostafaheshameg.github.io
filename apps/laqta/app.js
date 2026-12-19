
let DATA={items:[],updated:null,cats:[],catCounts:{},stores:[],total:0};
let DUPES = Object.create(null);
/* jumia SKU -> JForce link. The SKU is the number the product URL ends with
   («…-133722233.html»), which is the key this file is written with. */
let AFF = Object.create(null);
/* the last word is the click itself: whatever the href says, a jumia product with an affiliate
   link opens through JForce. A file that lands late, a link painted by another path, a card drawn
   before the map arrived — none of them can cost the commission. */
try {
  document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (!/jumia\./.test(href)) return;
    const better = affUrl(null, href);
    if (!better || better === href) return;
    e.preventDefault();
    try { window.open(better, '_blank', 'noopener'); } catch (err) { location.href = better; }
  }, true);
} catch (e) {}
function affUrl(it, u){
  try {
    const url = String(u || '');
    if (!url) return u;
    const jumia = (it && String(it.s || '') === 'jumia') || /(^|\.)jumia\./.test(url);
    if (!jumia) return u;
    /* Main 12:15 18/12: JForce issues affiliate links for a whole section or a whole shop as well
       as for a single product, and one section link covers thousands of rows. The order is
       product, then the row's section, then the row's shop, then the shop's own link: a link that
       names the exact product always wins. aff.json keeps its old shape (sku → link) and carries
       the two wider maps under __categories and __stores, which cannot collide with a numeric sku. */
    /* Main 14:06 18/12: the buy button is the product's own link, always. A section or shop link
       behind «اشتري» lands the reader on a page full of other products — the exact complaint this
       app exists to answer — so the wider maps are never a fallback here. They belong on the
       section and shop buttons («شوف كل عروض جوميا»), where the destination is on the label. */
    const m = /(\d{6,})(?:\.html)?(?:[?#].*)?$/.exec(url);
    const hit = m ? AFF[m[1]] : null;
    return hit || u;
  } catch (e) { return u; }
}
let CHEAP={items:[],stores:{},cats:{},total:0};
function boot(){
/* the first paint must already carry registry names: the feed ships its own and they are ids */
try { buildStoresAll(); fixStoreNames(DATA.items); fixStoreNames(CHEAP.items || []); } catch (e) {}
/* the unknown-store notice lives after STORES is built (see checkStoreParam) */
const AR = '٠١٢٣٤٥٦٧٨٩';
const APPV = '20261213x0735';
/* the app reads in latin digits: 5 is a five, not a ring that a reader takes for a zero */
const ar = s => String(s);
function money(n){
  if (typeof n !== 'number' || !isFinite(n)) return '—';
  const v = Math.round(n*100)/100;
  const parts = String(v).split('.');
  /* Main 03:59 19/12: 848 catalogue rows carry a fractional price (carrefour 379, noon 256,
     jumia 213) and «303.2» is not how a price is written — two decimals or none, never one. */
  const frac = parts[1] ? (parts[1] + '00').slice(0, 2) : '';
  return parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (frac ? '.' + frac : '');
}
/* Main 08:36 18/12: the footer says the prices are fresh today, with the hour, from the same
   manifest `updated` the rest of the page uses — a prices app has to say it without a click. */
function freshLine(iso){
  const d = new Date(String(iso || ''));
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const hm = (x) => { let h = x.getHours(); const m = x.getMinutes(); const ap = h < 12 ? 'ص' : 'م'; h = h % 12 || 12; return ar(h) + ':' + (m < 10 ? '0' : '') + ar(m) + ' ' + ap; };
  const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dd = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((day0 - dd) / 86400000);
  if (days <= 0) return 'الأسعار متحدّثة النهاردة ' + hm(d);
  if (days === 1) return 'الأسعار متحدّثة امبارح ' + hm(d);
  return 'الأسعار متحدّثة ' + ar(d.getDate()) + ' ' + MONTHS_AR[d.getMonth()] + ' ' + hm(d);
}
function dateAr(iso){
  const d = new Date(iso);
  if (isNaN(d)) return ar(String(iso).slice(0,10));
  const M = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  return ar(d.getDate()) + ' ' + M[d.getMonth()] + ' ' + ar(d.getFullYear());
}
const CATNAME = Object.fromEntries(DATA.cats.map(c => [c.id, c.n]));
const CATICON = {"grocery": "<path d=\"M3 4h2.2l2.1 9.6h10.2l1.9-7.1H6.2\"/><circle cx=\"9.5\" cy=\"18.5\" r=\"1.3\"/><circle cx=\"16.5\" cy=\"18.5\" r=\"1.3\"/>", "phones": "<rect x=\"7\" y=\"2.8\" width=\"10\" height=\"18.4\" rx=\"2.4\"/><path d=\"M10.8 18.4h2.4\"/>", "home": "<path d=\"M3.5 10.6 12 3.5l8.5 7.1\"/><path d=\"M5.8 9.6V20h12.4V9.6\"/><path d=\"M10 20v-4.6h4V20\"/>", "fashion": "<path d=\"M8.4 3.5 5 5.2 3.2 9l2.8 1.4V20h12v-9.6L20.8 9 19 5.2l-3.4-1.7a3.6 3.6 0 0 1-7.2 0z\"/>", "beauty": "<path d=\"M9.5 2.8h5v3.4h-5z\"/><path d=\"M7.5 9.4c0-1.2 1-2 2-2h5c1 0 2 .8 2 2V19a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2z\"/><path d=\"M9.8 13h4.4\"/>", "kids": "<path d=\"M12 3.4l2.3 4.9 5.3.7-3.9 3.7 1 5.3L12 15.5l-4.7 2.5 1-5.3L4.4 9l5.3-.7z\"/>", "sports": "<path d=\"M4 9.5v5M20 9.5v5\"/><path d=\"M7 12h10\"/><path d=\"M7 8.2v7.6M17 8.2v7.6\"/>", "books": "<path d=\"M4.5 4.5h6a2 2 0 0 1 2 2V20a2 2 0 0 0-2-2h-6z\"/><path d=\"M19.5 4.5h-6a2 2 0 0 0-2 2V20a2 2 0 0 1 2-2h6z\"/>", "other": "<circle cx=\"12\" cy=\"12\" r=\"8.5\"/><path d=\"M9.2 9.4a2.9 2.9 0 0 1 5.6 1c0 1.9-2.8 2.1-2.8 3.9\"/><circle cx=\"12\" cy=\"17.2\" r=\".9\"/>"};
const CATORDER = DATA.cats.map(c => c.id);
const TOTAL = DATA.total || Object.values(DATA.catCounts).reduce((a,b)=>a+b,0);
/* the page parses before manifest.json lands, so a const read at parse time is zero: the
   home counter asks for the total when it paints, not when the file loads */
function catTotal(){
  const t = DATA.total || Object.values(DATA.catCounts || {}).reduce((a, b) => a + (b || 0), 0);
  return t || TOTAL || 0;
}

let activeCat = 'all';
/* a link to a section has to open that section: ?cat=fashion is how a share or a check works */
try { const uc = new URLSearchParams(location.search).get('cat'); if (uc && CATORDER.indexOf(uc) > -1) activeCat = uc; } catch (e) {}
/* a section link the /c/ pages hand out is #/c/<id>. The app wrote ?cat= in its own address bar
   and never read the hash, so every shared section link landed on «أقوى الخصومات» instead of the
   section it named (Main 22:06). ?cat= still wins when both are present. */
function catFromHash(){
  try { const m = /^#\/c\/([^\/?#]+)/.exec(location.hash || ''); if (!m) return null;
    const id = decodeURIComponent(m[1]); return CATORDER.indexOf(id) > -1 ? id : null; } catch (e) { return null; }
}
try { if (activeCat === 'all') { const hc = catFromHash(); if (hc) activeCat = hc; } } catch (e) {}
const catbar = document.getElementById('catbar');
/* a section with no rows is a button that opens an empty screen: the bar only lists sections
   that actually have products (auto and pets were emptied when their miscategorised rows were
   put back where they belong) */
const LIVE_CATS = CATORDER.filter(id => (DATA.catCounts[id] || 0) > 0);
/* the bar is read top-down, so the biggest section comes first: on a search for «سامسونج»
   إلكترونيات had 4,909 products and sat after a section with 8. «الكل» stays first always. */
const CATS_BY_SIZE = LIVE_CATS.slice().sort((a, b) => (DATA.catCounts[b] || 0) - (DATA.catCounts[a] || 0));
const pills = [{id:'all', n:'الكل', c:TOTAL}].concat(CATS_BY_SIZE.map(id => ({id, n:CATNAME[id], c:DATA.catCounts[id]})));
/* Main 13:26 18/12: six chips and «المزيد» fit one row on a phone; the rest are a tap away. */
catbar.innerHTML = pills.slice(0, 5).map(p =>
  '<button class="pill' + (p.id===activeCat?' on':'') + '" data-cat="' + p.id + '" data-n="' + (p.c || 0) + '">' + p.n + '<span class="n">' + money(p.c) + '</span></button>'
).join('') + '<a class="pill more" href="#cats">المزيد</a>';
/* Main 12:48 18/12: one scrolling row with «المزيد» at its end instead of four wrapped rows */
/* one order for both states: «الكل» first, then the section with the most results. It reads the
   number off data-n, not the printed text, so a comma or a formatted number cannot reorder it. */
function orderCatbar(){
  if (!catbar || catbar.children.length < 3) return;
  const els = [...catbar.children];
  els.sort((a, b) => {
    const pa = a.getAttribute('data-cat') === 'all', pb = b.getAttribute('data-cat') === 'all';
    if (pa !== pb) return pa ? -1 : 1;
    return (Number(b.dataset.n) || 0) - (Number(a.dataset.n) || 0);
  });
  els.forEach(el => catbar.appendChild(el));
}
/* the section pills count the whole answer, the grid only filters what it has loaded: a section
   whose 48 rows sit past the first page showed «48» over an empty grid with no «عرض المزيد» to
   reach them. When a section is picked during a search, pull the rows until that section has a
   screen of cards - from the same qualified answer, never by changing the number. */
/* a section walks until it has five screens of cards (about 200) and never past 2000 slots:
   the reader can always reach the rest from the search itself (Main 19:26) */
const SECWALK_CARDS = 200;
const SECWALK_MAX = 2000;
/* the ceiling belongs to the walk, not to the section: a section whose rows sit past slot 2000
   stopped at 61 cards under a chip that said 118, and «عرض المزيد» hid because the walk called
   itself finished (Main 16/12 08:20: «٤٣ منتج مش واصلين»). Each press of the button raises the
   ceiling by one more block, so the chip's number is always reachable and nothing is pulled
   before the reader asks for it. */
let secWalkCap = SECWALK_MAX;
function pullForSection(){
  /* Main 19:55: tapping a section chip clears the section's answer and sets engineBusy, and the
     walk that was supposed to clear it returned at its first line — a small answer is already
     read, so there was nothing to walk. The counter then sat on «بنجهّز البحث…» for ever over
     seven drawn cards. Every way out of this function now settles the section it was asked for:
     collect what is already in memory, clear the flag, redraw. */
  const settle = () => {
    try {
      if (query && activeCat !== 'all' && window.LQ && engineAll.length) {
        const upto = engineLoaded || engineAll.length;
        engineItems = secRows(accFilter(engineCollect(engineAll.slice(0, upto)), query));
        syncPlan(engineItems);
      }
    } catch (e) { console.error('laqta: settle section', e); }
    engineBusy = false;
    try { renderAll(); } catch (e) {}
    try { paintPillsForQuery(true); } catch (e) {}
  };
  if (!query || activeCat === 'all') { engineBusy = false; try { renderAll(); } catch (e) {} return; }
  if (!(window.LQ && LQ.loadDeep) || !engineAll.length) { settle(); return; }
  /* a section is not capped at 2000 slots: its rows can sit anywhere in the answer, and the
     early return here kept «سامسونج» in أجهزة منزلية at 30 cards while the chip said 118
     (Main 18:50) */
  /* a section walks five pages and stops: pulling the whole answer cost 250 requests and 3.7 MB
     for nineteen cards on a weak line, which is worse than the missing cards (Main 19:26) */
  if (engineLoaded >= Math.min(engineAll.length, secWalkCap)) { settle(); return; }
  const inSection = list => (list || []).filter(it => it && it.c === activeCat).length;
  if (inSection(engineItems) >= SECWALK_CARDS) { settle(); return; }
  try {
    LQ.loadDeep(engineAll, { cap: Math.min(engineAll.length, secWalkCap), batch: 160, inflight: 3, onTick: at => {
      if (activeCat === 'all' || !query) return 0;
      const nxt = secRows(accFilter(engineCollect(engineAll.slice(0, at)), query));
      engineLoaded = at; engineItems = nxt; syncPlan(nxt); render();
      /* the first screen of a section still stops at 40 cards; «عرض المزيد» keeps going */
      return (nxt.length >= SECWALK_CARDS || at >= Math.min(engineAll.length, secWalkCap)) ? 0 : 1;
    } }, () => { engineBusy = false; try { syncPlan(engineItems); render(); paintPillsForQuery(true); } catch (e) {} });
  } catch (e) { console.error('laqta: pullForSection', e); }
}
catbar.addEventListener('click', e => {
  const b = e.target.closest('.pill'); if (!b) return;
  activeCat = b.dataset.cat; shown = 40;
  /* a price chip belongs to the section it was tapped in: «حتى 150» in أزياء is not a
     statement about كتب, and carrying it over emptied the next section */
  band = 'all'; bandLo = null; bandHi = null; bandPending = false;
  dropStoreOnBrowse();
  /* the results on screen were collected for the previous section: collect again */
  /* a section switch is a new question about the same words: the total the counter was holding
     belonged to the section the reader just left («معروض 0 جهاز · القسم فيه 989» over an empty
     grid). Clearing it makes the line say «بنجهّز…» and then the new section's own number. */
  if (query) { engineItems = []; engineTotal = 0; engineDenom = 0; engineQ = ''; engineTries = 0; engineBusy = true; }
  [...catbar.children].forEach(el => el.classList.toggle('on', el.dataset.cat === activeCat));
  /* the strip above the grid is a block inside this section: redraw it for the new section */
  try { renderStoreTop(); } catch (err) { console.error('laqta: renderStoreTop', err); }
  syncUrl(); renderAll();
  /* Main 10:21 18/12: a tap on a chip has to show that section's ten cards at once, the same way
     a page opened directly on ?cat= does — measured 11.22 s without it, because the tap waited for
     the row table. The file is 2.6 KB and the full grid replaces it when the engine answers. */
  try {
    BOOT_CARDS = []; BOOT_CARDS_CAT = 'all';
    if (!query && activeCat !== 'all') {
      const want = activeCat;
      fetch(catV('catfirst/' + want + '.json'), {cache: 'default'}).then(r => r.ok ? r.json() : null).then(d => {
        if (!d || !d.items || !d.items.length) return;
        if (activeCat !== want || query) return;
        if (document.querySelector('#grid .card[data-id]')) return;
        BOOT_CARDS = d.items.map(toCard); BOOT_CARDS_CAT = want;
        try { renderAll(); } catch (e) { try { render(); } catch (e2) {} }
      }).catch(() => {});
    }
  } catch (e) {}
  try { nudgeCheck(); } catch (e) {}
  setTimeout(pullForSection, 60);
  /* Main 19:55: a chip tapped during a search could leave «بنجهّز البحث…» on the line for ever
     over cards that were already drawn. Nothing may sit on that sentence while there are cards
     under it: after two and a half seconds the line is rebuilt from the state on the screen. */
  setTimeout(() => {
    try {
      const g = document.getElementById('gridcount');
      if (!g || !/بنجهّز البحث…/.test(g.textContent || '')) return;
      if (!document.querySelector('#grid .card')) return;
      cntState.delete(g);
      engineBusy = false;
      renderAll();
    } catch (e) {}
  }, 1200);
});

document.getElementById('catgrid').innerHTML = LIVE_CATS.map(id =>
  '<button class="cat" data-cat="' + id + '">' +
     '<div class="ic"><svg viewBox="0 0 24 24">' + (CATICON[id]||'') + '</svg></div>' +
     '<div class="tx"><div class="nm">' + CATNAME[id] + '</div><div class="cn">' + money(DATA.catCounts[id]) + ' منتج' + (catMin(id) ? ' · من ' + money(catMin(id)) + ' ج.م' : '') + '</div></div>' +
   '</button>'
).join('');
document.getElementById('catgrid').addEventListener('click', e => {
  const b = e.target.closest('.cat'); if (!b) return;
  activeCat = b.dataset.cat; shown = 40;
  /* a price chip belongs to the section it was tapped in: «حتى 150» in أزياء is not a
     statement about كتب, and carrying it over emptied the next section */
  band = 'all'; bandLo = null; bandHi = null; bandPending = false;
  dropStoreOnBrowse();
  /* a section switch is a new question about the same words: the total the counter was holding
     belonged to the section the reader just left («معروض 0 جهاز · القسم فيه 989» over an empty
     grid). Clearing it makes the line say «بنجهّز…» and then the new section's own number. */
  if (query) { engineItems = []; engineTotal = 0; engineDenom = 0; engineQ = ''; engineTries = 0; engineBusy = true; }
  [...catbar.children].forEach(el => el.classList.toggle('on', el.dataset.cat === activeCat));
  try { renderStoreTop(); } catch (err) { console.error('laqta: renderStoreTop', err); }
  setView('home', true); syncUrl(); renderAll();
  document.getElementById('homesec').scrollIntoView({behavior:'smooth', block:'start'});
});

/* ---- store row: «كل المتاجر» first and default ---- */
const storebar = document.getElementById('storebar');
const STORES = [];
/* the row was built at parse time from DATA.stores, which is empty until the manifest lands:
   the row showed only «كل المتاجر» and every «?store=<id>» link was answered with «المتجر ده
   مش موجود» for a shop that is in the catalogue. Fill it when the catalogue is here. */
function fillStores(){
  STORES.length = 0;
  (DATA.stores || []).filter(s => (s.count || 0) > 0)
    .sort((a, b) => (b.count || 0) - (a.count || 0)).slice(0, 24)
    .forEach(s => STORES.push(s));
}

/* a store link whose id is not in the registry used to fall through to «كل المتاجر» and print the
   whole catalogue under that shop's name: say the shop does not exist and put the reader back on
   every store instead. It runs here, after STORES exists — asking before that threw a
   ReferenceError into an empty catch and the notice never appeared */
function checkStoreParam(){
  try {
    const fromUrl = storeFromUrl();
    if (!fromUrl) return;
    if (!(DATA.stores || []).length) return;
    if (storeExists(fromUrl)) return;
    try { localStorage.removeItem('laqta.store'); } catch (e) { console.error('laqta: store pref', e); }
    activeStore = 'all';
    /* the toast lasts three seconds and the URL kept saying ?store=kenzae, so a reload put the
       whole catalogue back under a shop that does not exist. Drop the param with the toast. */
    try {
      const u = new URL(location.href);
      if (u.searchParams.has('store')) { u.searchParams.delete('store'); history.replaceState(null, '', u.pathname + (u.search || '') + u.hash); }
    } catch (e) {}
    /* the three-second toast was gone before a reader looked up: a store link that does not
       exist keeps a line on the screen for a few seconds so the message is actually read */
    /* a link to a shop the catalogue does not have used to show «المتجر ده مش موجود» over the
       whole 375k-row catalogue: the message and the grid contradicted each other and the page
       looked like it worked. An unknown id is a dead end and says so, with one way out. */
    try { showStoreMissing(fromUrl); return; } catch (e) { console.error('laqta: store missing', e); }
    noteLine('المتجر ده مش موجود — بنعرض كل المتاجر');
    try {
      if (!document.getElementById('stMissing')) {
        const b = document.createElement('div');
        b.id = 'stMissing';
        b.textContent = 'المتجر ده مش موجود — بنعرض كل المتاجر';
        /* a fixed bar sat on top of the header and covered the search box: a normal block at the
           top of the page pushes the content down instead of hiding it */
        b.setAttribute('style', 'background:#7f1d1d;color:#fff;padding:10px 14px;font:700 13px/1.5 system-ui,-apple-system,sans-serif;text-align:center;direction:rtl');
        document.body.insertBefore(b, document.body.firstChild);
        setTimeout(() => { try { b.remove(); } catch (e) {} }, 9000);
      }
    } catch (e) {}
  } catch (e) { console.error('laqta: checkStoreParam', e); }
}
function storeFromUrl(){
  /* a shared «?store=<id>» link and the «#/s/<id>» the static store pages link to */
  let id = '';
  try { const m = /^#\/s\/([^\/?#]+)/.exec(location.hash || ''); if (m) id = decodeURIComponent(m[1]); } catch (e) {}
  if (!id) { try { id = (new URLSearchParams(location.search).get('store') || '').trim(); } catch (e) {} }
  /* Main 09:41 19/12: the short form people paste («?s=ikea») is the same link as ?store= —
     it drew the home screen, which reads as a link that lost its shop. */
  if (!id) { try { id = (new URLSearchParams(location.search).get('s') || '').trim(); } catch (e) {} }
  /* a shop the catalogue renamed still answers to its old name: «kenzae» was «kanzae» until
     today, and every link shared before the rename has to keep landing on the shop */
  /* the alias file is loaded by the catalogue loader, which has its own scope: the map has to
     be read off window or «kenzae» stays a missing shop while the map sits right there */
  /* the app's own STORE_ALIAS stays an empty map (truthy!) in this scope: `a || b` never reached
     the window copy. Ask each map for the id instead. */
  if (id) {
    let to = '';
    try { if (typeof STORE_ALIAS !== 'undefined' && STORE_ALIAS && STORE_ALIAS[id]) to = STORE_ALIAS[id]; } catch (e) {}
    if (!to) { try { const W = window.STORE_ALIAS; if (W && W[id]) to = W[id]; } catch (e) {} }
    if (to) id = to;
  }
  return id;
}
/* Main 08:39 19/12: the map lands after storeFromUrl already read the URL, so an old link
   («#/s/kenzae» → «kanzae») stayed on a shop id with no rows and drew an empty screen. The
   catalogue loader runs outside this block and cannot touch activeStore, so it calls this. */
function reapplyStoreAlias(){
  try {
    const before = activeStore;
    const again = storeFromUrl();
    /* Main 08:58 19/12: the alias target is a shop the catalogue HAS rows for but the registry
       (DATA.stores, built from the manifest) does not name — «kanzae» has 23 rows and no entry,
       so requiring the registry kept the old id and the link stayed empty. The map is the
       authority here: if it renames the id, use the new one. */
    if (again && again !== before) {
      activeStore = again;
      shown = 40;
      try { paintStores(); paintStoreChip(); } catch (e) {}
      renderAll();
    }
  } catch (e) { console.error('laqta: store alias after catalogue', e); }
}
try { window.__lqReapplyStoreAlias = reapplyStoreAlias; } catch (e) {}
let STORE_ALIAS = Object.create(null);
/* the row on screen is the top 24 shops, so it is the wrong list to check a link against:
   a real shop with 589 products is not in it. Ask the whole catalogue. */
let STORE_MISSING = false;
function showStoreMissing(id){
  STORE_MISSING = true;
  const wrap = document.getElementById('grid');
  const empty = document.getElementById('empty');
  const gc = document.getElementById('gridcount');
  const mw = document.getElementById('morewrap');
  if (gc) { gc.textContent = ''; gc.hidden = true; }
  if (mw) mw.hidden = true;
  const box = document.getElementById('stMissingBox') || (() => {
    const b = document.createElement('div');
    b.id = 'stMissingBox';
    b.setAttribute('style', 'grid-column:1/-1;text-align:center;direction:rtl;padding:26px 16px;font:600 14px/1.8 system-ui,-apple-system,sans-serif;color:#c9d1d9');
    /* the message sits OUTSIDE the app container: the container is hidden below, and a link to a
       shop that is not there must show one message and zero cards, whatever draws later */
    const app = document.querySelector('main.wrap');
    const grid = document.getElementById('grid');
    if (app && app.parentNode) app.parentNode.insertBefore(b, app);
    else if (grid && grid.parentNode) grid.parentNode.insertBefore(b, grid);
    return b;
  })();
  box.innerHTML = '<div style="font-size:15px;font-weight:800;margin-bottom:6px">المتجر مش موجود</div>' +
    '<div style="color:#9aa3ad;font-size:12.5px;margin-bottom:14px">اللينك ده لمتجر مش في الكتالوج (' + escH(id) + ')</div>' +
    '<a href="./stores/" style="display:inline-block;padding:9px 16px;border-radius:10px;background:#1f6feb;color:#fff;text-decoration:none;font-weight:700">شوف كل المتاجر</a> ' +
    '<a href="./" style="display:inline-block;padding:9px 16px;border-radius:10px;border:1px solid #30363d;color:#c9d1d9;text-decoration:none;font-weight:700">الرئيسية</a>';
  box.hidden = false;
  if (wrap) wrap.innerHTML = '';
  if (empty) empty.hidden = true;
  try { const app = document.querySelector('main.wrap'); if (app) app.style.display = 'none'; } catch (e) {}
}
function storeExists(id){
  if (!id) return false;
  /* STORES_ALL is declared further down boot: asking for it before it exists throws */
  try { if ((STORES_ALL || []).some(s => s.id === id)) return true; } catch (e) {}
  return (DATA.stores || []).some(s => s.id === id);
}
function readStorePref(){
  try {
    const fromUrl = storeFromUrl();
    if (fromUrl && storeExists(fromUrl)) {
      try { localStorage.setItem('laqta.store', fromUrl); } catch (e) {}
      return fromUrl;
    }
    /* a filter saved weeks ago is not a choice the user remembers making: a link that
       names a store still wins, but a plain visit starts clean */
    try { localStorage.removeItem('laqta.store'); } catch (e) {}
  } catch (e) {}
  return 'all';
}
let activeStore = 'all';
/* the store in the link is read once the catalogue is here: asking at parse time found an
   empty registry and told the reader a real shop does not exist */
function applyStoreFromUrl(){
  try {
    fillStores();
    activeStore = readStorePref();
    checkStoreParam();
    paintStores();
  } catch (e) { console.error('laqta: store from url', e); }
  /* the engine, the chip and the address bar are wired later in boot: finish once this turn is
     over, when they exist */
  setTimeout(() => {
    try {
      paintStoreChip(); syncUrl();
      if (query) { engineQ = ''; engineTries = 0; runEngine(query); } else renderAll();
    } catch (e) { console.error('laqta: store from url (late)', e); }
  }, 0);
}
window.addEventListener('hashchange', () => {
  /* a section link opened or pasted while the app is already running */
  try {
    const hc = catFromHash();
    if (hc && hc !== activeCat) {
      activeCat = hc; shown = 40;
      [...catbar.children].forEach(el => el.classList.toggle('on', el.dataset.cat === activeCat));
      syncUrl(); renderAll(); setTimeout(pullForSection, 60);
      return;
    }
  } catch (e) { console.error('laqta: section from hash', e); }
  const id = storeFromUrl();
  if (id && storeExists(id) && id !== activeStore) { activeStore = id; paintStores(); paintStoreChip(); syncUrl(); renderAll(); }
});
/* a search the page can be opened on: /apps/laqta/?q=ايفون. It gives the static pages a link
   that lands on real results, and it gives the publish gate a way to run the search paths
   without a browser driver. */
try {
  const q0 = new URLSearchParams(location.search).get('q');
  if (q0) {
    /* Main 17:31: a direct link drew section names with no numbers for about nineteen seconds
       while typing the same word in the box answered at once. The link typed into the box before
       the engine had a slice to answer from, so it ran the cold path and the warm answer arrived
       later as a correction. It types once now, and types again the moment the engine says it is
       ready: the same search as the box, on the same path, with one answer. */
    const typeIn = () => {
      const inp = document.getElementById('q');
      if (!inp) return false;
      inp.value = q0;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    };
    setTimeout(typeIn, 60);
    let tries = 0;
    const warm = () => {
      let ok = false;
      try { ok = !!(window.LQ && LQ.ready && LQ.ready()); } catch (e) { ok = false; }
      if (ok) { typeIn(); return; }
      if (++tries > 80) return;
      setTimeout(warm, 250);
    };
    setTimeout(warm, 400);
  }
} catch (e) {}
/* Main 07:15 19/12: rebuilt on every render(), which emptied the row for a frame and collapsed
   the whole filter block with it (measured: storebar 0→310, then filtersbelow 310→0). Same
   markup, same screen: only write when what it would draw is different. */
let storesKey = '';
function paintStores(){
  const html0 = '<button class="pill' + (activeStore === 'all' ? ' on' : '') + '" data-store="all">كل المتاجر<span class="n">' + money(TOTAL) + '</span></button>' +
    STORES.map(s => '<button class="pill' + (activeStore === s.id ? ' on' : '') + '" data-store="' + s.id + '">' + (s.sn || s.n || s.id) + '<span class="n">' + money(s.count || 0) + '</span>' + (minOf(s.id) ? '<span class="from">من ' + money(minOf(s.id)) + ' ج.م</span>' : '') + '</button>').join('');
  if (html0 === storesKey) return;
  storesKey = html0;
  storebar.innerHTML = html0;
}
paintStores();
/* the shop named in the link (?store=<id> or #/s/<id>) is applied here, with the row and the
   registry already built: asked any earlier it checked an empty list and called a real shop
   «مش موجود» */
try { applyStoreFromUrl(); } catch (e) { console.error('laqta: applyStoreFromUrl', e); }
storebar.addEventListener('click', e => {
  const b = e.target.closest('.pill'); if (!b) return;
  activeStore = b.dataset.store; shown = 40;
  try { localStorage.setItem('laqta.store', activeStore); } catch (err) {}
  paintStores(); syncUrl(); renderAll();
  /* the same guard as a range: a store with nothing in the band must close on zero, not spin */
  armSettle();
});

/* ---- real catalogue search: the shard engine from the beta bundle ---- */
const STORE_BY_NAME = Object.create(null);
(DATA.stores || []).forEach(st => { STORE_BY_NAME[st.sn || st.n || st.id] = {id: st.id, c: st.c || '#334155', u: st.u || ''}; });
let engineItems = [], engineQ = '', engineBusy = false, engineTries = 0, engineTotal = 0, engineGaveUp = false, engineGiveUpT = 0, engineDeadlineQ = '';
/* the answer holds no row for the section the reader is in: the search is over, not waiting */
let secEmpty = false;
let engineStartTs = 0;
/* set once the walk has read every slot of the query: from then on the drawn cards are the
   answer, and the index row count must not be stated next to them */
let engineWalked = false;
/* the denominator is stated once and stays: a number that grows with every press («من 60» then
   «من 120» then «من 178») reads as an app that does not know its own catalogue */
let engineTotalLocked = false;
/* how many cards at the head of the engine list really are the brand the user named, and their ids */
let engineExactN = 0, engineExactSet = null;
/* Main 07:29 19/12: window.LQ exists from the moment this file runs — line 4080 hangs notify and
   pushWatch on it — but LQ.ready / init / root arrive with search.js, which loads on the first
   interaction. Calling LQ.ready() before that threw «LQ.ready is not a function» in the console
   of every visitor; the page still worked because search.js defines them when it lands and this
   runs again on the next focus or input. Guard the call and keep the retry. */
function engineBoot(){ if (window.LQ) { try { LQ.root('chunks'); } catch (e) {} try { if (!LQ.ready()) LQ.init(); } catch (e) {} } loadBrands(); }
try { if (window.LQ) LQ.root('chunks'); } catch (e) {}
const IMG_BLOCKED = /^https?:\/\/([a-z0-9-]+\.)*2b\.com\.eg\//i;
function toCard(d){
  /* the shop name on a card was the store id: the tile above said «قاهرسيلز» and every card
     under it said «cairosales». the registry name wins, and the id is never shown. */
  const reg = STORE_BY_ID[d.s] || {};
  const st = STORE_BY_NAME[d.s] || {};
  return {id: d.id, t: d.t || '', p: d.p, o: d.o || null, img: d.img || '', nv: d.nv ? 1 : 0,
          s: d.s, sn: reg.sn || st.sn || d.s, sc: reg.c || st.c || '#334155', c: d.c || '',
          /* the row's own product link only. This used to fall back to the shop's front page,
             and every «اشتري من المتجر» for a row without a link then opened the store's home
             instead of the product — the exact complaint that came back twice. No link means no
             button, not a wrong button. */
          u: d.u || '', lv: d.last_verified || d.v || '',
          /* Main 00:54 19/12: «مين بيبيع؟» answers only from a seller read off the product page.
             `sls` is that source; a row read from a list keeps it and stays silent. */
          sl: d.sl || '', sls: d.sls || '',
          /* 2b.com.eg answers 403 to every hotlinked image: its pictures are dropped here, so the
             card shows the no-image state instead of a broken icon that no retry can fix */
          img: IMG_BLOCKED.test(String(d.img || '')) ? '' : (d.img || '')};
}
const SORTMODE = {save:'save', disc:'pct', cheap:'cheap', high:'exp'};
/* a category or a store is a browse, not a text search: read every row of it from the
   same record table the engine uses, then load the first cards */
let brItems = [], brSlots = [], brCursor = 0, brMissed = [], brTotal = 0, brBusy = false, brKey = '', brTries = 0, engineFailed = false;
/* one direct read per browse key: the fallback below must not reload the shop on every render */
const storeFallback = Object.create(null);
/* a section must not look like one shop: inside a category, walk the slot list with a stride
   so the first cards come from different stores instead of 25 Defacto rows in a row */
function stride(slots, cap){
  const k = Math.max(1, Math.floor(slots.length / cap));
  if (k <= 1) return slots;
  const out = [];
  for (let i = 0; i < slots.length; i += k) out.push(slots[i]);
  return out;
}
/* interleave by store: the sort decides which products qualify, this decides the order they
   are shown in, so the first screen is the best offers from many shops and not the best
   offers of one shop. A stride alone cannot do this because the sort re-orders afterwards. */
function interleaveByStore(list){
  const by = new Map();
  for (const it of list) {
    const k = it.sn || it.s || '';
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(it);
  }
  const out = [];
  let go = true;
  while (go) { go = false; for (const a of by.values()) if (a.length) { out.push(a.shift()); go = true; } }
  return out.length ? out : list;
}
/* A band in a section is a question about the whole section, not about the sixty rows the
   grid happens to hold: the slot list is price-ascending, so the band's edges are found by
   probing a few evenly spaced slots per round and narrowing. Twelve probes answer «how many
   items sit between 3,000 and 5,000 in أزياء» without loading 153k rows. */
const BANDRANGE = Object.create(null);
function probePrices(ids){
  /* LQ.load does not always call back — a row it never resolves would hang the whole count,
     and a counter that says «بنجهّز العدّ…» for ever is worse than a number one tap behind.
     Whatever has answered inside the budget is used; the rest counts as unknown. */
  return new Promise(res => {
    const out = new Array(ids.length).fill(null);
    let done = false;
    const finish = () => { if (done) return; done = true; res(out); };
    const timer = setTimeout(finish, 2500);
    try {
      LQ.load(ids, () => {
        clearTimeout(timer);
        for (let i = 0; i < ids.length; i++) { let d = null; try { d = LQ.deal(ids[i]); } catch (e) {} out[i] = (d && +d.p > 0) ? +d.p : null; }
        finish();
      });
    } catch (e) { clearTimeout(timer); finish(); }
  });
}
async function firstAtLeast(slots, target){
  let a = 0, b = slots.length;               /* the answer sits in [a, b) */
  while (b - a > 1) {
    const n = Math.min(8, b - a - 1) || 1;
    const idx = [];
    for (let k = 0; k < n; k++) idx.push(a + Math.floor((b - a) * (k + 1) / (n + 1)));
    const ps = await probePrices(idx.map(i => slots[i]));
    let cut = false;
    for (let k = 0; k < n; k++) { if (ps[k] !== null && ps[k] >= target) { b = idx[k]; cut = true; break; } }
    if (!cut) a = idx[n - 1];
  }
  return b;
}
function runBrowse(){
  if (!window.LQ) return;
  engineBoot();
  const cat = activeCat, st = activeStore, key = cat + '|' + st + '|' + sortKey;
  const mode = SORTMODE[sortKey] || '';
  /* a price band has to be walked in price order: the default slot order is the discount end,
     where nothing sits under 150, so «حتى 150» answered «مفيش نتايج» on a section holding
     thousands of cheap items. LQ.cat(cat,'cheap') is price-ascending (measured). */
  const bandIdx = (bandLo !== null || bandHi !== null) ? BANDS.findIndex(b => b[0] === band) : 0;
  const priceWalk = bandIdx > 0 && cat !== 'all';
  let slots = null;
  try { slots = cat !== 'all' ? LQ.cat(cat, priceWalk ? 'cheap' : mode) : (st !== 'all' ? LQ.store(st, mode) : null); } catch (e) { slots = null; }
  /* an empty list is the record table still arriving, not an empty section: the price order is
     built after the rows, so the first tap of a chip in a cold tab got [] and the walk had no
     ids to load — that is the frame that showed «0 من 22,667» over an empty grid */
  if (!slots || !slots.length) {
    /* the record table may still be downloading: wait for it instead of showing an empty section.
       brBusy has to be set before this branch, or the counter reads «0 نتيجة» for the seconds
       the shop is still loading and the screen looks empty when it is not */
    brBusy = true; brKey = key; render();
    if (brTries++ < 60) { setTimeout(() => { if (brKey !== key || true) runBrowse(); }, 250); return; }
    brTries = 0; brBusy = false; brKey = key; brItems = []; brSlots = []; brCursor = 0; brMissed = []; brTotal = 0;
    engineFailed = true; render();
    return;
  }
  engineFailed = false;
  brTries = 0;
  BR_RESTART = 0;
  /* a chip tap must not empty the screen: the old cards stay until the band's own rows land,
     because forty seconds of empty grid reads worse than a number that is one tap behind */
  if (brKey !== key && !priceWalk) brItems = [];
  /* cap is the target count, not the step: 2000 keeps a big category walkable while still
     mixing shops. The counter shows the true size of the section, not the walked subset */
  brTotal = slots.length; brBusy = true; brKey = key;
  if (priceWalk) {
    const lo = (bandLo === null ? 0 : bandLo);
    const hi = (bandHi === null ? Infinity : bandHi);
    const draw = (i0, i1, pub, attempt) => {
      if (brKey !== key) return;
      attempt = attempt || 0;
      bandBusy = false;
      const span = Math.max(0, i1 - i0);
      /* the header keeps the published count; the window is what we can actually load */
      brTotal = (typeof pub === 'number' && pub > 0) ? pub : span;
      /* four short contiguous runs instead of one strided sample across the band: adjacent ids
         sit in the same row page, so they arrive together. A stride of 200 picks one id per page
         and the loader gave up after eight cards */
      /* 400 was the whole window, and a section whose rows are sparse answered «حتى 500» with
         seventeen cards: most of the 400 ids resolve to nothing, so the walk ran out of ids
         before the screen filled. The window is bigger now and it is walked until the screen
         holds forty, not until a fixed number of ids has been spent. */
      /* the band's own count is the window's starting size, not its end: walking exactly the
         band's rows and stopping left رياضة's «حتى 350» on 38 cards of 566 because a few ids came
         back with no row at all. The window reaches past the band so the screen can still fill. */
      /* the window is measured in ids, and a section's slot list carries ids that resolve to no
         row at all: a 4000-id window meant sixty-seven batches of sixty, each one waiting out its
         guard, and the chip sat on «بنجهّز العدّ…» for minutes. Keep the window small enough that
         every batch is spent in seconds, and let the walk stop when the screen holds forty. */
      /* the walk is bounded by cards collected, not by ids spent: it stops when forty cards are
         on the screen or the section has no more ids, with eight seconds as the safety net so a
         section of dead ids shows what it has instead of hanging on «بنجهّز العدّ…» */
      /* eight seconds was the whole budget, and a slow row loader spends 2.5 of them on one
         batch: fashion's «حتى 550» stopped at 15 cards of 25,047 while sports reached 35 with
         the same code, because sports answers in a fraction of a second. The walk now keeps
         going to forty cards with a longer safety net, and the first batch renders as soon as
         it lands, so the screen fills in under three seconds and the rest arrives on its own */
      const deadline = Date.now() + 20000;
      const walk = [];
      for (let i = i0; i < slots.length && walk.length < 6000; i++) { const id = slots[i]; if (id != null) walk.push(id); }
      brSlots = walk;
      if (!walk.length) { brBusy = true; bandBusy = true; render(); if (brTries++ < 40) { setTimeout(() => runBrowse(), 300); } return; }
      /* one LQ.load for the whole walk resolves nothing: the row loader gives up on a batch
         this size (400 ids → 0 rows after six seconds, 60 ids → 59 rows in one). Pull sixty at
         a time and render after each round until the screen holds forty */
      const picked = [];
      let dryTries = 0;
      const takeMore = (from) => {
        if (brKey !== key) return;
        /* six thousand ids is a window, not the end of the section: when they are spent and the
           screen still holds fewer than forty cards, walk the next window instead of stopping
           short — the ids nearest the front are the ones most likely to be tombstones */
        if (from + 60 >= brSlots.length && brSlots.length < (slots.length - i0) && Date.now() < deadline) {
          const ext = [];
          for (let i = i0 + brSlots.length; i < slots.length && ext.length < 6000; i++) { const id2 = slots[i]; if (id2 != null) ext.push(id2); }
          if (ext.length) brSlots = brSlots.concat(ext);
        }
        const ids = brSlots.slice(from, from + 60);
        if (!ids.length) { brItems = picked.slice(); brBusy = false; bandBusy = false; render(); return; }
        /* the loader has no failure path of its own: one shard that never answers leaves its
           callback pending and every later batch queues behind it, which is the screen that sat
           on «بنجهّز العدّ…» for fifty seconds and then said «جرّب تاني». Ask, then take whatever
           resolved within two and a half seconds and move on. */
        let answered = false;
        const guard = setTimeout(() => { if (!answered) { answered = true; settle(ids, from); } }, 1200);
        LQ.load(ids, () => {
          if (brKey !== key) return;
          if (answered) return;
          answered = true; clearTimeout(guard);
          settle(ids, from);
        });
      };
      const settle = (ids, from) => {
          if (brKey !== key) return;
          let got = 0;
          for (let i = 0; i < ids.length; i++) { let d = null; try { d = LQ.deal(ids[i]); } catch (e) { d = null; } if (d) { picked.push(toCard(d)); got++; } }
          brItems = picked.slice();
          /* a batch that comes back empty is a cold row table, not an empty band: asking for the
             same ids once more is exactly what «عرض المزيد» did, and it is why the second tap
             filled the grid while the first one left it blank with «0 من 22,667» on the counter */
          if (!got && dryTries < 4 && Date.now() < deadline) { dryTries++; brBusy = true; bandBusy = true; render(); setTimeout(() => takeMore(from), 350); return; }
          dryTries = 0;
          /* the loader answers before every id in the batch is readable — asking for three
             sports rows returned one price and two nulls — so a batch is not sixty cards and a
             fixed number of ids is not a screenful. Walk the whole window until forty cards are
             up; the window is what bounds the work, not a count of ids spent. */
          /* the walk stops on the cards on the screen, not on the rows it read: one shop's sixty
             rows collapse to fifteen distinct offers, and counting rows ended the walk at fifteen
             cards with «معروض 15 من 25,047» while the section held thousands */
          render();
          const more = drawnCards < 40 && from + 60 < brSlots.length && Date.now() < deadline;
          /* while the walk is still going the screen says it is preparing, never «مفيش حاجة» */
          brBusy = more; bandBusy = more;
          /* a temporary trace for the band chip: the reviewer's screen said «معروض 15 من 25,047»
             while the grid held forty cards, and nothing in the code explains a 15. One line per
             walk, console only, so the next report carries the numbers instead of a guess */
          try { if (!more) console.info('lq band walk', { band: band, i0: i0, i1: i1, pub: pub, window: brSlots.length, picked: picked.length, drawn: drawnCards, total: brTotal, attempt: attempt, ms: Date.now() - (deadline - 20000) }); } catch (e) {}
          render();
          if (more) takeMore(from + 60);
          /* nothing at all came back and the band says it holds rows: that is a cold row table,
             not an empty band. Keep the chip on «بنجهّز العدّ…» and try the same window again,
             instead of falling to «مفيش حاجة» with «0 من 564» over an empty grid */
          else if (!picked.length && brTotal > 0 && attempt < 30) {
            brBusy = true; bandBusy = true; render();
            /* the window was measured while the section's slots were not there yet: calling draw()
               again with the same i0/i1 re-walks an empty window, thirty times, and the chip spins
               for a minute. Rebuild the browse instead, which re-reads LQ.cat() and picks up the
               slots that have arrived since the tap */
            setTimeout(() => {
              if (brKey !== key || picked.length) return;
              if (!brSlots.length || !slots.length || i0 >= slots.length) {
                if (++BR_RESTART > 20) { plainPass(); return; }
                runBrowse(); return;
              }
              draw(i0, i1, pub, attempt + 1);
            }, 700);
          }
          else if (!picked.length) plainPass();
      };
      /* nothing came back from the price order: the rows the section already had on screen are
         in memory, so filter those by the band and show them rather than an empty grid */
      const plainPass = () => {
        if (brKey !== key) return;
        let list = [];
        try { list = LQ.cat(cat) || []; } catch (e) { list = []; }
        const out = [];
        for (let i = 0; i < list.length && out.length < 40; i++) {
          let d = null; try { d = LQ.deal(list[i]); } catch (e) { d = null; }
          if (!d) continue;
          const v = +d.p;
          if (isFinite(v) && v >= (bandLo === null ? 0 : bandLo) && (bandHi === null || v < bandHi)) out.push(toCard(d));
        }
        brItems = out; brBusy = false; bandBusy = false; render();
      };
      takeMore(0);
      /* whatever the loader does, the screen stops saying «بنجهّز العدّ…» eventually: after
         twelve seconds it draws what it has and lets the counter state the real numbers */
      setTimeout(() => {
        if (brKey !== key) return;
        if (brBusy || bandBusy) { brBusy = false; bandBusy = false; brItems = picked.slice(); render(); }
      }, 12000);
    };
    /* a published count answers the tap instantly: the bands partition the section, so the
       band's place in the price-ordered list is the sum of the counts before it */
    const info = ((window.__LQBANDS && window.__LQBANDS[cat]) || BANDSINFO[cat]);
    if (info && info.counts && info.counts[bandIdx - 1] > 0) {
      let start = 0;
      for (let k = 0; k < bandIdx - 1; k++) start += info.counts[k] || 0;
      brTotal = info.counts[bandIdx - 1];
      bandPending = false; bandBusy = true;
      /* the published count says how many rows the band holds, not where it starts: the count
         was measured on the build's own ordering, and the client's price order carries a block
         of rows at the edge price that the count does not see. In fashion the 2,000–4,000 chip
         began at a row priced 1,999 and the next 1,500 rows were 1,999 too, so every one of them
         was filtered out and the first frame said «0 من 18,147». The list is price-ascending,
         so walk forward in strides until a row at or above the floor turns up, then draw. */
      const seekFrom = (i0, want, done) => {
        let i = i0, jumps = 0;
        const step = () => {
          if (i >= slots.length || jumps++ > 20) return done(Math.min(i, slots.length - 1));
          /* this probe used to wait on the loader forever: a single id whose shard never answers
             held the whole chip at «بنجهّز العدّ…» and no card was ever drawn */
          let settled = false;
          const g = setTimeout(() => { if (!settled) { settled = true; done(i); } }, 1500);
          LQ.load([slots[i]], () => {
            if (settled) return;
            settled = true; clearTimeout(g);
            const d = LQ.deal(slots[i]); const p = d ? +d.p : null;
            if (p === null || !isFinite(p) || p >= want) return done(i);
            i += 1000; step();
          });
        };
        step();
      };
      /* whatever the loader does, the screen stops saying «بنجهّز العدّ…» eventually */
      setTimeout(() => {
        if (brKey !== key) return;
        if (brBusy || bandBusy) { brBusy = false; bandBusy = false; render(); }
      }, 14000);
      seekFrom(start, (bandLo === null ? 0 : bandLo), (i0) => draw(i0, i0 + brTotal, brTotal));
      return;
    }
    bandBusy = true;
    const ck = cat + '|' + lo + '|' + hi;
    const hit = BANDRANGE[ck];
    if (hit) { draw(hit[0], hit[1]); return; }
    render();
    (async () => {
      const i0 = lo > 0 ? await firstAtLeast(slots, lo) : 0;
      const i1 = isFinite(hi) ? await firstAtLeast(slots, hi) : slots.length;
      const r = [i0, Math.max(i0, i1)];
      BANDRANGE[ck] = r;
      draw(r[0], r[1]);
    })().catch(() => { bandBusy = false; bandPending = false; brBusy = false; render(); });
    /* whatever happens, the counter stops saying «بنجهّز العدّ…» within twelve seconds: the
       rows keep arriving on their own, and the number either lands or the old one stands */
    setTimeout(() => {
      if (!bandBusy) return;
      bandBusy = false; bandPending = false; render();
    }, 12000);
    return;
  }
  const ordered = (cat !== 'all' && st === 'all') ? stride(slots, 2000) : slots;
  render();
  /* the row table is not loaded when a browse starts, so grouping by store before LQ.load put
     every slot in the '' bucket and the order never changed. Load a head first, then group it,
     then interleave: the first screen is many shops, not one shop's best offers. */
  const head = ordered.slice(0, 200);
  LQ.load(head, () => {
    if (brKey !== key) return;
    /* a store link opened cold reads the head before the row table holds that shop's records:
       nothing resolves, the grid stays empty and the page says the shop has no offers while the
       section shows thousands. Re-read the head while nothing has come back, then give up */
    let resolved = 0;
    for (let hi2 = 0; hi2 < head.length; hi2++) { let dd = null; try { dd = LQ.deal(head[hi2]); } catch (e) { dd = null; } if (dd) resolved++; }
    if (!resolved && head.length && BR_HEAD < 25 && !(window.LQ && LQ.rowsReady && LQ.rowsReady())) {
      BR_HEAD++;
      brBusy = true; render();
      setTimeout(() => { if (brKey === key) runBrowse(); }, 600);
      return;
    }
    BR_HEAD = 0;
    const byS = new Map();
    for (const sl of head) {
      let d = null; try { d = LQ.deal ? LQ.deal(sl) : null; } catch (e) { d = null; }
      const k = (d && (d.sn || d.s)) || '';
      if (!byS.has(k)) byS.set(k, []);
      byS.get(k).push(sl);
    }
    const rr = [];
    { let go = true; while (go) { go = false; for (const a of byS.values()) if (a.length) { rr.push(a.shift()); go = true; } } }
    /* the interleave only covers the head that was read (200 slots). It used to REPLACE the list, so
       a shop with 319 or 473 offers stopped at ~200 cards under a counter that said 319: the rest
       of the slots, in their own order, follow the interleaved head. */
    brSlots = rr.length ? rr.concat(ordered.slice(head.length)) : ordered;
    /* the chips come from the rows the grid is actually holding (setBandsFromPrices in
       render), never from the head of the section: the head is ordered by discount, so its
       prices read «حتى 3,000» on a section whose real floor is 150, and the chip the user
       had just tapped was relabelled under his finger. */
    /* with a price band on, the filter runs over the cards already drawn, so a narrow band
       can look empty on a section that has plenty: load a wider window before filtering */
    /* a price chip narrows what is on screen, so it needs more rows than one screen. Asking for
       all of them in one call (600) stalled the section for ten seconds with an empty grid,
       which read as «مفيش نتايج». So: draw the first sixty at once, then, while a band or a
       range is on, keep pulling another sixty until the band has its forty cards or the walk
       reaches its cap. The grid fills as the rows arrive. */
    const bandOn = () => bandLo !== null || bandHi !== null;
    /* the cap is rows, and one row is no longer one card: the dedupe draws fewer cards than the
       rows it read, so a plain shop browse needs a wider window than one screenful */
    const cap = rangeActive() ? 600 : (bandOn() ? 600 : 480);
    const matches = it => { const v = +it.p; return v >= (bandLo === null ? 0 : bandLo) && (bandHi === null || v < bandHi); };
    let cursor = 0; const out = [];
    const pump = () => {
      if (brKey !== key) return;
      const batch = brSlots.slice(cursor, cursor + 60); cursor += batch.length;
      if (!batch.length) { brBusy = false; brItems = out.slice(); render(); return; }
      /* the row loader answers before every id in a batch is readable, so a batch is read again
         for the ids that had no row yet: stepping past them lost products from the middle of a
         section, which is the other half of the walk that stopped short */
      let tries = 0, todo = batch.slice();
      const pull = () => {
        LQ.load(todo, () => {
          if (brKey !== key) return;
          const missed = [];
          for (let i = 0; i < todo.length; i++) { const d = LQ.deal(todo[i]); if (d) out.push(toCard(d)); else missed.push(todo[i]); }
          if (missed.length && tries++ < 2) { todo = missed; pull(); return; }
          /* the rows that still had no record keep their place: a later click reads them again,
             because a cold row table answers a second later, not never */
          if (missed.length) brMissed = brMissed.concat(missed);
          brCursor = cursor;
          brBusy = false; bandPending = false; brItems = out.slice(); render();
          const hit = bandOn() ? out.filter(matches).length : 0;
          /* the stop is the cards on the screen, not the rows read: sixty rows that collapse to
             thirty-five products must not end the walk with the shop looking short */
          const short = drawnCards < 40 || (bandOn() && hit < 40);
          if (short && cursor < brSlots.length && cursor < cap) { brBusy = true; pump(); }
        });
      };
      pull();
    };
    pump();
  });
}
/* «لابتوب 1500» answered «مفيش نتايج بالاسم ده», which reads as if the shop has no laptops at
   all. It has 731 of them and none under 1500. One line, built from the query itself: the device
   it named, and a way to see the same thing with the price cap removed. */
function capAlt(q){
  const latin = String(q || '').trim().replace(/[\u0660-\u0669]/g, d => String('0123456789'.indexOf(d)));
  const m = latin.match(/^(.*?\S)\s+([0-9]{2,6})$/);
  if (!m) return null;
  const head = m[1].trim(), cap = Number(m[2]);
  if (!head || !cap) return null;
  let n = 0;
  try { const r = LQ.search(head); n = r ? r.length : 0; } catch (e) { n = 0; }
  return n > 0 ? { q: head, n: n, cap: cap } : null;
}
/* «بنجهّز البحث…» alone reads as stuck on a slow connection: say how far it has got */
/* a filtered screen that has nothing to draw says so at once. Waiting on a row table that takes
   half a minute left «بنجهّز العدّ…» on an empty supermarket range for 28 seconds */
let engineSettleT = 0;
function armSettle(){
  clearTimeout(engineSettleT);
  if (!(rangeActive() || bandLo !== null || bandHi !== null)) return;
  engineSettleT = setTimeout(() => {
    if (query && engineItems.length) return;
    /* the engine answered and the cards are on their way: that is not an empty screen */
    if (query && engineLoaded > 0) return;
    /* nothing is on the screen and nothing is coming: stop counting and say zero */
    if (drawnCards > 0) return;
    engineBusy = false;
    bandBusy = false;
    bandPending = false;
    renderAll();
  }, 900);
}
function searchProgress(){
  return engineAll.length ? ('بنجهّز البحث… ' + ar(engineLoaded) + ' من ' + ar(engineAll.length)) : 'بنجهّز البحث…';
}
function escH(t){ return String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function planNote(q){
  const el = document.getElementById('plannote'); if (!el) return;
  let p = null; try { p = window.LQ && LQ.plan ? LQ.plan() : null; } catch (e) {}
  if (!p || p.q !== q) { el.hidden = true; el.textContent = ''; return; }
  const parts = [];
  if (p.widened && p.band) parts.push('مفيش نتايج كفاية في النطاق ده · وسّعنا لـ' + money(Math.round(p.band[0])) + '–' + money(Math.round(p.band[1])) + ' ج');
  else if (p.t) parts.push('حول ' + money(Math.round(p.t)) + ' ج');
  /* «نتايج قريبة» is the label Main asked for: the words did not meet in enough titles, so the
     nearest ones follow the exact ones and the line says so instead of passing them off as exact */
  if (p.near) parts.push(p.note || 'نتايج قريبة');
  else if (p.note) parts.push(p.note);
  el.textContent = parts.join(' · ');
  el.hidden = !parts.length;
}
const ACCRE = /(جراب|كفر|كفرات|حامل|حوامل|شاحن|شواحن|كابل|كيبل|ستاند|قاعده|حامي|واقي|غطاء|حافظه|هيدفون|سماعه|سماعات|ميكروفون|مايك|ماوس|ريموت|محول|ادابتر|باور بانك|شنطه|كيس|فلتر|فلاتر|عدسه|عدسات|لمبه|لمبات|بطاريه|حمايه|مسند|ظرف|قطع غيار|قطعه غيار|سكرين|protector|case|cover|holder|stand|charger|cable|adapter|compatible|unit|mount)/;
/* the split between a device and what sits under or around it: a «Tv Unit» and a «Duo Folio
   with Kickstand» both carry the type word, so the engine's own test keeps them as devices and
   the first screen answers «تلفزيون» with furniture */
/* an accessory word only counts as a word: «cable» inside «Cable-Knit» made a Polo sweater an
   accessory, and «sleeve» inside «Long Sleeve» did the same to a Tommy Hilfiger tee. The
   English side is bounded; the Arabic side is the reliable one, so it stays as it is. */
const ACCSPLIT = /(جراب|كفر|كفرات|حامل|حوامل|شاحن|شواحن|كابل|كيبل|ستاند|قاعده|حامي|واقي|غطاء|حافظه|هيدفون|سماعه|سماعات|ميكروفون|مايك|ماوس|ريموت|محول|ادابتر|باور بانك|شنطه|كيس|فلتر|فلاتر|عدسه|عدسات|لمبه|لمبات|بطاريه|حمايه|مسند|ظرف|قطع غيار|قطعه غيار|سكرين|ترابيزه|طاوله|رفوف|دولاب|مونت|ذراع|\barm\b|\bprotector\b|\bcases?\b|\bcovers?\b|\bholders?\b|\bstand\b|\bkickstand\b|\bfolio\b|\bchargers?\b|\bcables?\b|\badapters?\b|\bcompatible\b|\bmounts?\b|\bbracket\b|\btv unit\b|\btv stand\b|\btable\b|\bsleeves?\b|\bstraps?\b)/;
/* a garment is never an accessory, whatever word its title borrows: in أزياء the Arabic list
   is the only one trusted, because the English words for parts of a garment are the same words
   an accessory uses */
const GARMENT = /(knit|sweater|jumper|cardigan|shirt|t-?shirt|tee|jeans|trouser|pants|dress|skirt|jacket|coat|hoodie|sweatshirt|blouse|polo|بنطلون|قميص|تيشيرت|فستان|جاكيت|بلوفر|سويت)/i;
const DEVRE = /(موبايل|تليفون|هاتف|ايفون|iphone|سامسونج|samsung|شاومي|xiaomi|هواوي|هونر|ريلمي|اوبو|لاب توب|لابتوب|تلفزيون|شاشه|طابعه|راوتر|سرير|ثلاجه|كمبيوتر|كاميرا|ميكروويف|ساعه|سخان|تكييف|غساله|مكنسه|مروحه|بوتاجاز|خلاط|مكواه|فريزر|سماعه|تابلت|ايباد|بلايستيشن)/;
/* three words the catalogue writes two ways; folded here so the section match, the counter and
   the engine all see one spelling (تليفزيون → تلفزيون, ستانليس → ستانلس, سبلت → سبليت) */
const VARAR=[["تليفزيون","تلفزيون"],["ستانليس","ستانلس"],["سبلت","سبليت"],["بلوتوث","بلوتوث"],["iphone","ايفون"],["samsung","سامسونج"],["lenovo","لينوفو"],["toshiba","توشيبا"],["huawei","هواوي"],["xiaomi","شاومي"],["oppo","اوبو"],["realme","ريلمي"],["nokia","نوكيا"],["infinix","انفنكس"],["tefal","تيفال"],["philips","فيليبس"]];
function varFold(v){ let t=String(v||''); for(const p of VARAR) t=t.split(p[0]).join(p[1]); return t; }
function normAr(x){ let v=varFold(String(x||'')).toLowerCase().replace(/[\u064B-\u0652\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه'); return v; }
/* a phone search must not answer with phone cases: drop accessory titles when the
   query names a device, and only if enough real products are left (same rule as the bundle) */
/* where the accessory block starts in the drawn list, or -1 when there is none */
let accBoundary = -1;
let ACC_LIST = [];
/* true when this result was split into devices and a shelf of covers: the grid counter then
   says «معروض 40 جهاز», because a denominator that adds cases to phones is not a count */
let ACC_SPLIT = false;
/* an explicit device word in a title beats an accessory word, but only the word that comes
   FIRST: «HP لابتوب EliteBook 835 مع شنطة» is a laptop, «شنطة لاب توب» is a bag, and
   «وحدة تخزين SSD» is a spec, not an accessory */
const DEVW = /(لابتوب|لاب توب|لابتب|شاشه|تلفزيون|تليفزيون|موبايل|هاتف|تابلت|تابلوت|ساعه ذكيه|كاميرا|بلايستيشن|بلاي ستيشن|laptop|notebook|monitor|\btv\b|television|smartphone|\bphone\b|tablet|smart ?watch|camera|playstation)/;
/* an accessory word anywhere makes it an accessory, UNLESS the first word of the title is a
   device word: «لابتوب HP مع شنطة» is a laptop, «j5 Create JTS223 Laptop Stand» is a stand
   (the device word is there, but «j5» is the first word), «شنطة لاب توب» is a bag */
function isAccTitle(t){
  const n = normAr(t).trim();
  if (!ACCSPLIT.test(n)) return false;
  /* a garment is not an accessory: a fashion row keeps its English accessory words out of the
     decision, and only the Arabic ones («جراب · كفر · شاحن · حزام · شنطة») can mark it */
  if (activeCat === 'fashion' && GARMENT.test(n)) return false;
  const first = (n.split(/[^a-z0-9\u0600-\u06ff]+/).filter(Boolean)[0] || '');
  return !DEVW.test(first);
}
function accFilter(list, q){
  accBoundary = -1; ACC_LIST = [];
  /* the section the user picked is a hard filter: a lit chip over another section's results
     is worse than no filter at all */
  const srcAll = activeCat === 'all' ? list : list.filter(it => it && it.c === activeCat);
  const src = srcAll.slice();
  /* a precision filter may narrow the answer, never erase it: an empty filtered list next to a
     non-empty counter is the one state the user must never see */
  let kept = null;
  if (window.LQ && LQ.acc) { try { const o = LQ.acc(src, q); if (o && o.length) kept = o; } catch (e) {} }
  /* «سامسونج» answered 49 cards out of 5,090 because the filter compared the Arabic word with a
     Latin title. The rows the filter dropped that do name the brand in its other spelling come
     back, in the engine's own order (Main 18:46). */
  const nqBrand = normAr(q);
  const hasBrandTok = nqBrand.split(/\s+/).some(w => w && BRANDVAR[w]);
  if (kept && kept.length && !activeBrand && hasBrandTok) {
    try {
      const seen = Object.create(null);
      for (let i = 0; i < kept.length; i++) seen[kept[i].id] = 1;
      const memoKey = normAr(q) + '|' + src.length + '|' + (src[0] ? src[0].id : '');
      let extra = BRANDMEMO[memoKey];
      if (!extra) {
        extra = [];
        for (let i = 0; i < src.length; i++) {
          const it = src[i];
          if (!it || seen[it.id]) continue;
          if (brandMatch(it.t, q)) { seen[it.id] = 1; extra.push(it); }
        }
        /* never remember a scan that ran before the variants existed */
        if (Object.keys(BRANDVAR).length) BRANDMEMO[memoKey] = extra;
        if (Object.keys(BRANDMEMO).length > 40) for (const k in BRANDMEMO) delete BRANDMEMO[k];
      }
      if (extra.length && extra.length > 0) {
        const order = Object.create(null);
        for (let i = 0; i < src.length; i++) order[src[i].id] = i;
        kept = kept.concat(extra).sort((a, b) => (order[a.id] || 0) - (order[b.id] || 0));
      }
    } catch (e) { console.error('laqta: brand variants', e); }
  }
  const nq = normAr(q);
  /* grocery has no accessories: a coffee «capsule black sleeve» is a product, not a case */
  if (activeCat === 'grocery' || src.every(it => it && it.c === 'grocery')) return kept || src;
  if (!kept) return src;
  /* a brand filter is the search path, not a list of its own: splitting it into «devices» and
     «covers», and then cutting it with the precision filter, left «ايفون» + Apple at 70 cards
     over a 218 total with 148 products on no screen and «عرض المزيد» gone. Under a brand the
     grid holds every row the engine matched, in the engine's own order, and pages like any
     other search: the brand is the filter, nothing narrows it a second time. */
  if (activeBrand) return srcAll;
  /* a sort is the order the reader asked for: it is not re-cut here */
  /* a brand query is a device query: «سامسونج» is not a device word, so the split never ran and
     the accessories that came back with the brand variants landed on no shelf at all — the block
     that says «والباقي إكسسوارات تحت» was left empty (Main 19:16) */
  if (sortSet || (!DEVRE.test(nq) && !hasBrandTok) || ACCRE.test(nq)) return kept;
  /* accessories are ordered after the device, never dropped: dropping them answered «982»
     and then handed over 70 cards, because a device word sits in every cover and case title.
     The precision filter still holds — only the cards it removed as accessories come back,
     at the end, behind the line that names them */
  const inKept = Object.create(null);
  for (let i = 0; i < kept.length; i++) inKept[kept[i].id] = 1;
  /* the device block is what is left when the furniture and the covers are named out of it,
     whatever the engine's own type test decided */
  const dev = [], acc = [];
  for (let i = 0; i < kept.length; i++) {
    if (isAccTitle(kept[i].t)) acc.push(kept[i]); else dev.push(kept[i]);
  }
  /* every row the device filter threw out lands on the shelf: it used to be dropped only when
     its title happened to carry an accessory word, and the rest vanished — «ايفون apple»
     answered 218 rows and showed 70 devices + 12 covers, with 136 products on no screen at all */
  for (let i = 0; i < srcAll.length; i++) {
    const it = srcAll[i];
    if (!it || inKept[it.id]) continue;
    acc.push(it);
  }
  if (!dev.length) { ACC_LIST = acc; if (acc.length) ACC_SPLIT = true; return acc.length ? [] : kept; }
  /* the results grid holds devices only, and its counter counts devices: the covers and cases
     keep their own shelf below it, with their own count */
  ACC_LIST = acc;
  /* once a query is split, it stays split: a half-finished render with no covers yet must not
     flip the counter back to a denominator that adds cases to phones */
  if (acc.length) ACC_SPLIT = true;
  accBoundary = -1;
  return dev;
}
function engineCollect(ids){
  const out = [];
  for (let i = 0; i < ids.length; i++) { const d = LQ.deal(ids[i]); if (d) out.push(toCard(d)); }
  return out;
}
function syncPlan(list){
  /* the engine marks each real match with item.ex = 1 and puts them first, so the exact
     run is the leading block of ex cards; a card without the mark ends it. Reading the
     cards themselves survives the counter's own LQ.search() call, which resets the plan */
  engineExactN = 0; engineExactSet = null;
  if (!list || !list.length) return;
  for (let ex = 0; ex < list.length; ex++) {
    if (!list[ex] || !list[ex].ex) break;
    engineExactN++;
  }
  if (engineExactN > 0) {
    engineExactSet = Object.create(null);
    for (let ex = 0; ex < engineExactN; ex++) engineExactSet[list[ex].id] = 1;
  }
}
/* one quiet slice ahead of the user, on idle, never in front of a load that matters */
function prefetchSlots(from, to){
  if (!window.LQ || !LQ.load || !engineAll || !engineAll.length) return;
  const cap = Math.min(engineAll.length, 2000);
  if (from >= cap) return;
  const ids = engineAll.slice(from, Math.min(to, cap));
  if (!ids.length) return;
  const go = () => { if (query !== engineQ || !query) return; try { LQ.load(ids, () => {}); } catch (e) {} };
  if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 5000 }); else setTimeout(go, 2000);
}
/* the price filter is the engine's condition, not a sieve over the cards: with a range on the
   screen the engine was still counting the whole query («معروض 40 من 229,575» over forty 5-pound
   cards). The range goes into the query the engine reads, so its total IS the drawn set */
let engBoundKind = 'none';
/* the order the last search actually used, so a re-run for a price chip keeps the reader's sort
   instead of dropping to the engine's default */
let engineModeUsed = '', forceMode = null;
/* the count a typed range is judged by, taken once when the filter lands */
let bandTotalFixed = 0;
/* ---- brand filter -------------------------------------------------------------------
   the card's brand is read from its own title with apps/laqta/brands.json, and the filter is a
   word added to the engine's query: «تلفزيون» + samsung answers 484 of 2,457, so the counter
   stays the engine's own and «عرض المزيد» walks the same set. A card whose title names no brand
   in the list carries no chip — a chip that guesses is worse than none. */
let BRANDS = [], BRANDTOK = [], BRANDCACHE = new Map(), activeBrand = null, brandAsked = 0;
function loadBrands(){
  if (brandAsked) return; brandAsked = 1;
  fetch('brands.json', {cache: 'default'}).then(r => r.ok ? r.json() : null).then(d => {
    if (!d) return;
    const seen = new Set();
    const add = (canon, token) => { if (!token || token.length < 3) return; BRANDTOK.push({canon, token: normAr(token).trim()}); };
    (d.brands ? Object.keys(d.brands) : []).forEach(g => (d.brands[g] || []).forEach(b => {
      if (seen.has(b)) return; seen.add(b);
      add(b, b);
    }));
    Object.keys(d.aliases || {}).forEach(al => { const c = d.aliases[al]; if (seen.has(c)) add(c, al); else { seen.add(c); add(c, c); add(c, al); } });
    BRANDS = BRANDTOK.slice();
    try { buildBrandVariants(d); } catch (e) {}
    try { paintBrandChip(); render(); } catch (e) {}
  }).catch(() => {});
}
function brandOf(t){
  if (!BRANDTOK.length || !t) return null;
  const hit = BRANDCACHE.get(t);
  if (hit !== undefined) return hit;
  const n = ' ' + normAr(t).replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim() + ' ';
  let out = null;
  for (let i = 0; i < BRANDTOK.length; i++) {
    if (n.indexOf(' ' + BRANDTOK[i].token + ' ') > -1) { out = BRANDTOK[i].canon; break; }
  }
  if (BRANDCACHE.size > 4000) BRANDCACHE.clear();
  BRANDCACHE.set(t, out);
  return out;
}
function brandLabel(b){ return b ? b.replace(/\b[a-z]/g, c => c.toUpperCase()) : ''; }
/* the same brand written two ways: جوميا ونون write «Samsung Galaxy A07» while the shopper types
   «سامسونج». Every brand in brands.json and every Arabic alias of it is one word with two
   spellings, so a search for either has to answer both (Main 18:46). */
const BRANDVAR = Object.create(null);
const BRANDMEMO = Object.create(null);
function addVariant(a, b){
  a = normAr(a).trim(); b = normAr(b).trim();
  if (!a || !b || a === b) return;
  const push = (k, v) => { const set = BRANDVAR[k] || (BRANDVAR[k] = Object.create(null)); set[v] = 1; };
  push(a, b); push(b, a);
  /* «السامسونج» carries the article in a title and the shopper never types it */
  push(a, 'ال' + b); push('ال' + a, b);
  push(a, a); push(b, b);
}
function buildBrandVariants(d){
  if (!d) return;
  /* the map arrives after the first render: anything memoised before it was computed without the
     variants, and a cached empty answer kept «سامسونج» at 30 cards on the live site while the
     same page in a local run drew 64 (Main 19:07) */
  try { for (const k in BRANDMEMO) delete BRANDMEMO[k]; } catch (e) {}
  const aliases = d.aliases || {};
  Object.keys(aliases).forEach(al => addVariant(al, aliases[al]));
  Object.keys(d.brands || {}).forEach(g => (d.brands[g] || []).forEach(b => {
    Object.keys(aliases).forEach(al => { if (normAr(aliases[al]) === normAr(b)) addVariant(al, b); });
  }));
}
/* a title answers a query when every word of the query is in it, and a brand word counts in
   either spelling */
function brandMatch(t, q){
  const n = ' ' + normAr(t).replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim() + ' ';
  const toks = normAr(q).split(/\s+/).filter(Boolean);
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i];
    const vars = BRANDVAR[tok];
    if (!vars) { if (n.indexOf(' ' + tok + ' ') < 0) return false; continue; }
    let hit = false;
    for (const v in vars) { if (n.indexOf(' ' + v + ' ') > -1) { hit = true; break; } }
    if (!hit) return false;
  }
  return toks.length > 0;
}
/* the section bar while a search is running: each chip carries that section's share of the
   answer, and a section with nothing in it is dimmed instead of inviting a dead tap */
var CAT_PAINTED = '';
var searchSeq = 0;
/* «معروض 39 جهاز في أزياء» under a chip that says 175 reads as a contradiction. The chip counts
   offers (rows, including a Latin-titled «SAMSUNG» the Arabic word never matches), the grid draws
   one card per product: the line now carries both numbers so the two agree instead of arguing. */
/* the section's own count, from its pill: the counter has to name it so a slice that stops at
   thirty-one cards under a chip that says 118 does not read as the whole section (Main 16/12
   07:44: «العدّاد يقول «معروض ٣١ من ١١٨»»). */
function catTotal(){
  try {
    if (activeCat === 'all' || !catbar) return 0;
    const el = [...catbar.children].find(x => x.getAttribute('data-cat') === activeCat);
    const n = el ? Number(el.dataset.n || 0) : 0;
    return isFinite(n) && n > 0 ? n : 0;
  } catch (e) { return 0; }
}
function catDenom(){
  try {
    if (activeCat === 'all' || !catbar) return '';
    const el = [...catbar.children].find(x => x.getAttribute('data-cat') === activeCat);
    const n = el ? Number(el.dataset.n || 0) : 0;
    /* Main 19:31: «معروض 3 نتيجة في المنزل · من 82,579 عرض» put two units on one line. The
       section's own size is a fact about the section, not about the cards, so it is said in the
       section's own words and the line keeps one unit. */
    return (n > 0 && n > drawnCards) ? (' · القسم فيه ' + money(n)) : '';
  } catch (e) { return ''; }
}
/* no number is better than a number that lies or one that moves: a chip whose section has not
   been counted yet shows its name only */
/* Main 19:31: a chip said 24 while the line under the grid said «معروض 7 نتيجة» with no
   denominator, so the two numbers looked like a contradiction. The chip's number is the answer's
   own count for that section, counted by the engine over the whole query; the line takes the
   same number, so the reader sees one fact twice instead of two numbers that disagree. */
function searchCatDenom(){
  try {
    if (activeCat === 'all' || !catbar) return '';
    const el = [...catbar.children].find(x => x.getAttribute('data-cat') === activeCat);
    const n = el ? Number(el.dataset.n || 0) : 0;
    return (isFinite(n) && n > 0) ? ' من ' + money(n) : '';
  } catch (e) { return ''; }
}
function hideCatbarNumbers(keepId){
  if (!catbar) return;
  for (const el of catbar.children) {
    const id = el.getAttribute('data-cat');
    if (keepId && id === keepId) continue;
    const num = el.querySelector('.n');
    if (num) num.textContent = '';
    el.dataset.n = '';
    el.style.opacity = '';
  }
}
/* the search chips: counted over the whole answer (every slot the index returned), not over the
   sixty rows that happen to be on screen — LQ.catCounts reads rows already in memory, so this
   costs no request (Main 13:41). A section with no rows yet is left with its name alone. */
function paintSearchChips(q){
  if (!query || !engineAll || !engineAll.length) { hideCatbarNumbers(); return; }
  const tok = 'q' + searchSeq;
  try {
    /* the final rule (Main 18:06): a chip carries the query's own result count for that section,
       counted over every slot the index returned — never over the cards that happen to be loaded.
       The counter under the grid is the one that speaks about cards. */
    /* a chip carries the FULL count the index gives for that section over the whole query
       (5,090, not the 50 cards loaded) — Main 18:29, the shape of the 18:10 build. Each slot is
       counted once, by its own section, so a product is never counted twice. The counter under
       the grid is the drawn cards against that same number. */
    LQ.catCounts(engineAll, cc => {
      if (tok !== 'q' + searchSeq) return;
      const byCat = {};
      Object.keys(cc || {}).forEach(k => { const c = DATA.cats[Number(k)]; if (c && c.id) byCat[c.id] = (byCat[c.id] || 0) + cc[k]; });
      try { hideCatbarNumbers(); } catch (e) {}
      if (Object.keys(byCat).length) paintCatbarCounts(byCat);
    });
  } catch (e) { console.error('laqta: chips', e); }
}
function paintCatbarCounts(counts){
  if (!catbar || !counts) return;
  /* the same query can be painted twice while its rows arrive: a chip that showed 12 must not
     fall back to 0 because a later pass saw fewer loaded rows (gate: «رقم شريحة sports نزل لصفر»).
     A number only ever grows inside one query; a new query starts from scratch. */
  const tok = 'q' + searchSeq;
  CAT_PAINTED = tok;
  for (const el of catbar.children) {
    const id = el.getAttribute('data-cat');
    const num = el.querySelector('.n');
    if (!num) continue;
    let n = id === 'all' ? Object.keys(counts).reduce((a, k) => a + (counts[k] || 0), 0) : (counts[id] || 0);
    /* a chip never prints a zero: a count that is only partial (the row table has not answered
       for every slot yet) reads as zero for a section the answer does have, and a chip that says
       0 then 12 is the same lie in the other direction. No number beats a number that lies. */
    if (!(n > 0)) continue;
    /* a chip's number belongs to one query and only grows inside it: the same search is painted
       again as rows arrive, and a later pass that saw fewer rows must not turn a 12 into a 0
       (gate: «سامسونج» — sports and auto fell to zero after «عرض المزيد»). */
    if (el.dataset.q === tok) {
      const was = Number(el.dataset.n);
      if (isFinite(was) && was > n) n = was;
    }
    el.dataset.q = tok;
    num.textContent = money(n);
    el.style.opacity = n === 0 ? '.45' : '';
    el.dataset.n = n;
  }
  orderCatbar();
}
/* the section chips are read off the engine's own answer, never off the cards that happen to
   be drawn: painting them from the grid made the bar fall to «٧٠ وصفر» after the last
   «عرض المزيد», because 70 cards are not the answer */
/* the chip has to say what the grid will draw, not how many rows carry the word: «أجهزة منزلية
   118» over thirty cards is the contradiction Main kept pointing at. A row count is one number
   per row; a card is one number per product that survives the precision filter and the dedupe,
   and only the loaded rows can say that. So the bar is painted from the same two steps the grid
   runs (accFilter then dedupe), section by section, once the rows have arrived. */
function cardCountsForLoaded(q){
  if (!window.LQ || !LQ.acc || !engineAll.length || !engineLoaded) return null;
  let rows;
  try { rows = engineCollect(engineAll.slice(0, engineLoaded)); } catch (e) { return null; }
  if (!rows || !rows.length) return null;
  const byCatRows = {};
  for (let i = 0; i < rows.length; i++) {
    const it = rows[i];
    if (!it || !it.c) continue;
    (byCatRows[it.c] || (byCatRows[it.c] = [])).push(it);
  }
  /* accFilter reads the section from a module global and leaves three more behind: keep them,
     borrow the filter for each section, put them back */
  const saveCat = activeCat, saveB = accBoundary, saveL = ACC_LIST, saveS = ACC_SPLIT;
  const out = {};
  try {
    for (const c in byCatRows) {
      activeCat = c; accBoundary = -1; ACC_LIST = []; ACC_SPLIT = false;
      let l;
      try { l = dedupe(accFilter(byCatRows[c], q)); } catch (e) { l = byCatRows[c]; }
      out[c] = (l || []).length;
    }
  } finally {
    activeCat = saveCat; accBoundary = saveB; ACC_LIST = saveL; ACC_SPLIT = saveS;
  }
  return out;
}
function paintPillsForQuery(force){
  if (!query || !engineAll.length || !window.LQ) return;
  /* the chips of a search are painted from the whole answer (paintSearchChips): painting the
     open section's chip from the rows that happen to be loaded counted the filter, not the
     answer, and «إلكترونيات ٤٩» sat next to «الكل ٥٢٢٤» (Main 16:55) */
  return;
  /* the bar speaks for the section the reader is in: that is the one the grid is drawing, and the
     only one whose rows are in memory. Painting every chip from a half-loaded answer was the way
     to make all of them wrong at once, and a number that moves while pages land reads as a bug.
     Once the section's own walk is done the chip says what the grid will draw — 30, not 118. */
  if (activeCat === 'all') return;
  let byCat = null;
  try { byCat = cardCountsForLoaded(query); } catch (e) { return; }
  if (!byCat || byCat[activeCat] === undefined) return;
  const el = [...catbar.children].find(x => x.getAttribute('data-cat') === activeCat);
  if (!el) return;
  const num = el.querySelector('.n');
  const n = byCat[activeCat];
  if (num && num.textContent !== money(n)) {
    num.textContent = money(n);
    el.dataset.n = n;
    el.style.opacity = n === 0 ? '.45' : '';
  }
}
function clearCatbarCounts(){
  if (!catbar) return;
  for (const el of catbar.children) {
    const id = el.getAttribute('data-cat');
    const num = el.querySelector('.n');
    const n = id === 'all' ? TOTAL : (DATA.catCounts[id] || 0);
    if (num) num.textContent = money(n);
    el.dataset.n = n;
    el.classList.remove('empty');
  }
  orderCatbar();
}
function paintBrandChip(){
  const el = document.getElementById('brandchip'); if (!el) return;
  const on = !!activeBrand && !!query;
  el.hidden = !on;
  if (!on) return;
  const sub = document.getElementById('brandchipsub');
  if (sub) sub.textContent = 'الماركة: ' + brandLabel(activeBrand);
}
function setBrand(b){
  activeBrand = b || null;
  /* a filter change redraws from the first page: keeping the grown list left «982» over the
     70 cards of the brand the reader had just cleared */
  shown = 40;
  engineItems = []; engineTotal = 0; engineQ = ''; engineTries = 0;
  engineGaveUp = false; engineExactN = 0; engineExactSet = null; engineThin = false;
  engineTotalLocked = false; ACC_SPLIT = false; ACC_LIST = [];
  paintBrandChip(); syncUrl();
  if (query) { engineBusy = true; runEngine(query); }
  else renderAll();
}
function engQ(q){
  if (!q) return q;
  const lo = rangeActive() ? rangeLo() : (bandLo === null ? null : bandLo);
  const hi = rangeActive() ? (bandMax === null ? null : bandMax) : (bandHi === null || bandHi >= 1e8 ? null : bandHi);
  let out = String(q);
  /* the engine reads a two-sided range and «تحت» as conditions; a minimum on its own it does not
     apply (it answered «تلفزيون اكتر من 550» with 2,580 rows, more than the query), so the counter
     states no total in that case instead of stating a wrong one */
  if (activeBrand) out += ' ' + activeBrand;
  engBoundKind = 'none';
  if (lo !== null && lo > 0 && hi !== null) { out += ' من ' + lo + ' ل ' + hi; engBoundKind = 'both'; }
  else if (lo !== null && lo > 0) { out += ' اكتر من ' + lo; engBoundKind = 'min'; }
  else if (hi !== null) { out += ' تحت ' + hi; engBoundKind = 'max'; }
  return out;
}
/* a search inside a section answers inside that section: the index returns every section's rows
   for the word, and the first page used to draw them under a title that named the section the
   reader was in — forty televisions under «سامسونج في أزياء» (Main 16:28). A section with no row
   for the word now says so and offers «شوف في الكل» instead of borrowing another section's cards. */
function secRows(rows){
  if (activeCat === 'all' || !rows) return rows;
  try { return rows.filter(it => it && it.c === activeCat); } catch (e) { return rows; }
}
function runEngine(q){
  if (!window.LQ) return;
  engineBoot();
  engineQ = q;
  try {
    const qq = String(q || '').trim();
    if (qq.length >= 2 && qq.length <= 60 && !/^https?:\/\//i.test(qq)) {
      localStorage.setItem('lq_lastq', JSON.stringify({ q: qq, t: Date.now() }));
      if (window.__lqPaintLastQ) window.__lqPaintLastQ();
    }
  } catch (e) {}
  searchSeq++; CAT_PAINTED = ''; secEmpty = false;
  engineGaveUp = false;
  engineWalked = false;
  engineTotalLocked = false;
  /* typing before the index finishes gives a one-result page; wait for it instead */
  if (window.LQ.state && !LQ.state().ready) {
    engineBusy = true;
    if (engineTries++ < 500) setTimeout(() => { if (query === q) runEngine(q); }, 200);
    return;
  }
  /* the 3s "no results" deadline only starts once the index is ready */
  /* there is no deadline that turns into «مفيش نتايج»: an engine that has not answered yet is
     not an engine that found nothing. the empty screen belongs to a search that came back with
     an empty list, and to nothing else */
  if (engineDeadlineQ !== q) { engineDeadlineQ = q; clearTimeout(engineGiveUpT); }
  /* the engine filters by store before it cuts the first 60 slots, so it has to know the store:
     a store that came from the URL is never in localStorage unless we put it there */
  const storeArg = activeStore === 'all' ? '' : activeStore;
  armSettle();
  /* the chip on the screen says «أكبر توفير» whether or not the reader has tapped a sort, so the
     engine has to answer in that order. Passing '' here let a price chip re-run the search in the
     engine's own default (cheapest first) under a chip that still read «أكبر توفير» */
  const mode = forceMode !== null ? forceMode : (SORTMODE[sortKey] || '');
  engineModeUsed = mode;
  /* Main 10:36 19/12: a shared ?q= link boots before search.js has defined LQ.search, and this
     line threw «LQ.search is not a function» — the engine never retried, so the reader sat on
     an empty screen under a promise that the results would appear on their own. Wait for the
     function (a 200 ms poll on the counter that already exists) instead of calling it blind. */
  if (!(window.LQ && typeof LQ.search === 'function')) {
    engineBusy = true;
    engineTries++;
    if (engineTries < 500) { setTimeout(() => { if (query === q) runEngine(q); }, 200); return; }
    engineGaveUp = true; render(); return;
  }
  const slots = LQ.search(engQ(q), mode, storeArg);
  if (slots === null) {
    engineBusy = true;
    engineTries++;
    if (engineTries === 40 && window.LQ && LQ.resetPending) LQ.resetPending();
    /* 12 seconds was long enough to give up and tell the user «مفيش نتايج» while the row table
       was still downloading on a cold browser. keep saying «بنجهّز البحث…» and keep asking */
    if (engineTries >= 60) { engineBusy = true; render(); }
    if (engineTries < 500) setTimeout(() => { if (query === q) runEngine(q); }, 200);
    else { engineGaveUp = true; render(); }
    return;
  }
  engineTries = 0;
  syncPlan(null);
  const ids = slots.slice(0, 60);
  engineAll = slots; engineLoaded = ids.length;

  /* the denominator of a query is decided once, from the index, before a single card is drawn:
     a number that grows with the loading reads as «160 من 160» and then «200 من 218», and the
     reader is told a different total on every press. */
  engineDenom = slots.length;
  engineBusy = true;
  engineStartTs = Date.now();
  /* the count is settled the moment the engine answers, seconds before the cards land:
     show it now instead of leaving the user on «بنجهّز البحث…» until the last record */
  engineTotal = slots.length;
  render();
  /* paint whatever has landed so far instead of waiting for all 60 pages */
  const tick = setInterval(() => {
    if (query !== q) { clearInterval(tick); return; }
    const part = secRows(accFilter(engineCollect(ids), q));
    if (part.length !== engineItems.length) { engineItems = part; syncPlan(part); render(); }
  }, 150);
  /* the engine hands over each product page as it lands (v75's third argument), so the grid
     fills page by page instead of waiting for the last of nineteen */
  const onPage = () => {
    if (query !== q) return;
    const part = secRows(accFilter(engineCollect(ids), q));
    if (part.length !== engineItems.length) { engineItems = part; syncPlan(part); render(); }
  };
  LQ.load(ids, () => {
    clearInterval(tick);
    if (query !== q) return;
    let out = secRows(accFilter(engineCollect(ids), q));
    const finish = list => {
      engineItems = list; engineBusy = false;
      engineThin = list.length < 40 && engineLoaded >= Math.min(engineAll.length, 400);
      /* the settled count for this query, read once the whole page of slots has landed */
      /* the word shards answer in pieces, so the first read can be short (2,119 for a query
         that settles at 2,301). Take the biggest answer the index gives and re-read while it
         is still growing, so the same query never shows two different totals */
      const settle = () => {
        try {
          const fin = LQ.search(engQ(q), engineModeUsed, activeStore === 'all' ? '' : activeStore);
          if (!engineWalked && !engineTotalLocked && fin && fin.length > engineTotal && query === q) { engineTotal = fin.length; render(); }
        } catch (e) {}
      };
      settle();
      setTimeout(settle, 600);
      setTimeout(settle, 1800);
      setTimeout(settle, 4000);
      syncPlan(list);
      /* the search chips count what the search already has in memory: the rows are loaded, so a
         per-section count costs no request, and it is the same two steps the grid runs (accFilter
         then dedupe) — never a fresh section load (Main 13:41). With nothing loaded yet the bar
         still shows names alone rather than zeros. */
      /* the search chips carry their counts again (Main 13:41), counted from the rows already in
         memory — no extra request. paintCatbarCounts keeps a number from falling inside one query,
         which is what the gate checks after «عرض المزيد». */
      /* chips stay names-only until a number exists that cannot fall: painting from the loaded
         rows still zeroed «sports» and «auto» after «عرض المزيد» on «سامسونج» (gate). */
      try { paintSearchChips(q); } catch (e) { console.error('laqta: chips', e); }
      planNote(q); engineTotalLocked = true; render();
      searchFirstDone = true; startHomeExtras();
      /* the first press of «عرض المزيد» should not wait on the wire: pull the next slice
         while the browser is idle, after the first results are already on screen */
      prefetchSlots(engineLoaded, engineLoaded + 60);
    };
    /* a section that the whole answer does not touch cannot be filled by pulling deeper: the
       count is read from the answer the index already gave, and the screen says «مفيش نتايج في
       أزياء» with «شوف في الكل» at once instead of walking 400 slots to find nothing */
    if (activeCat !== 'all' && out.length < 40) {
      let secN = null;
      try {
        LQ.catCounts(engineAll, cc => {
          secN = 0;
          Object.keys(cc || {}).forEach(k => { const c = DATA.cats[Number(k)]; if (c && c.id === activeCat) secN += cc[k]; });
        });
      } catch (e) { console.error('laqta: secN', e); }
      /* the empty screen belongs to a section the answer does not touch, and to nothing else:
         a chip that says 1 row means the row is in there, however deep, and the walk has to
         find it before the screen is allowed to say «مفيش نتايج» (Main 17:22) */
      if (secN === 0) { secEmpty = true; finish([]); return; }
      if (secN > 0 && window.LQ && LQ.loadDeep) {
        if (out.length) { engineItems = out; engineBusy = true; syncPlan(out); render(); }
        const capS = Math.min(engineAll.length, 2000);
        LQ.loadDeep(engineAll, { cap: capS, batch: 160, inflight: 3, onTick: at => {
          if (query !== q || activeCat === 'all') return 0;
          const nxt = secRows(accFilter(engineCollect(engineAll.slice(0, at)), query));
          engineLoaded = at; engineItems = nxt; syncPlan(nxt); render();
          return (nxt.length >= 40 || at >= capS) ? 0 : 1;
        } }, () => {
          if (query !== q) return;
          engineLoaded = Math.max(engineLoaded, capS);
          const got = secRows(accFilter(engineCollect(engineAll.slice(0, capS)), query));
          /* the walk is over: if it still found nothing, say so; if it found the row, draw it
             and let the counter settle — either way «بنجهّز البحث…» goes away here */
          secEmpty = !got.length;
          finish(got);
        });
        return;
      }
    }
    /* the type filter can eat most of a page: pull deeper in parallel batches until 40
       cards survive, up to 2000 slots. a normal query stops inside the first batch */
    if (!out.length || out.length < 40) {
      if (window.LQ && LQ.loadDeep) {
        /* the first page of slots is already in memory: draw it before the deep pages are
           asked for. Waiting for them left the skeleton spinning for half a minute on 3G
           while 152 product pages (~700 KB) came down */
        if (out.length) { engineItems = out; engineBusy = true; syncPlan(out); render(); }
        /* 400 slots is deep enough to fill the first screen after the type filter; 2000 was
           four times the wire cost for cards nobody scrolls to */
        const deepGo = () => LQ.loadDeep(slots, { cap: 400, batch: 120, inflight: 3, onTick: at => {
          if (query !== q) return 0;
          const nxt = accFilter(engineCollect(slots.slice(0, at)), q);
          engineLoaded = at; engineItems = nxt; syncPlan(nxt); render();
          /* the deep load stops on the cards on the screen: sixty rows can collapse to
             thirty-nine products after the dedupe, and counting rows ended the search short */
          /* the cards of the previous question are cleared when a new one starts (see the search
             box handler), so this counts this question's cards only — and the first screen stays
             a full forty instead of stopping on the filtered count */
          return (drawnCards >= 40) ? 0 : 1;
        } }, () => {
          if (query !== q) return;
          finish(accFilter(engineCollect(slots.slice(0, engineLoaded)), q));
        });
        setTimeout(deepGo, 30);
        return;
      }
      finish(out); return;
    }
    finish(out);
  }, onPage);
}

const grid = document.getElementById('grid');
let query = '';
let shown = 40;
let drawnCards = 0;
let engineAll = [], engineLoaded = 0;   /* every slot for this query, and how many are loaded */
let engineDenom = 0;                     /* the query's total, decided once from the index */
/* the index answers with fuzzy hits: a query can say 427 rows while only 34 titles really
   carry it. Once the deep load has run and fewer than 40 cards survived, the 427 is not a
   number of cards and must not be printed as one */
let engineThin = false;

/* ---- one sort + filter state for every screen ---- */
/* the saving a card can actually show: a row whose old price is more than five times the
   price, or more than 80% off, is not a saving the page prints (dealOff hides the badge), so
   it must not rank in «أكبر توفير» either — eighteen cards with no badge and no old price
   owned the top of that page because their raw difference was counted */
function saveOf(it){
  if (it && it.nv) return 0;   /* no saving to claim from an unconfirmed price */
  /* Main 06:06 19/12: `ob` marks a row whose old price is the shop's permanent decoration
     (tools/oldprice_marks.py). It keeps its real price and loses the claim. */
  if (it && it.ob) return 0;
  const o = +it.o, p = +it.p;
  if (!(o > 0) || !(p > 0) || o <= p) return 0;
  if (o > p * 5) return 0;
  if ((1 - p / o) * 100 > 80) return 0;
  return Math.min(20000, o - p);
}
/* Main 18:35 18/12: two orders that mean two different things, and the reader can tell them
   apart from the name. «أكبر توفير» is the percentage — 70% off reads faster than «وفّر 300».
   «أوفر مبلغ» is the money kept, capped at 20,000 so one bad old price cannot own the top.
   «أفضل قيمة» is gone: it sorted on a `v` field no card ever carries, so the button was the
   default order wearing another name. */
function pctOff(it){
  const o = +it.o, p = +it.p;
  if (!(o > 0) || !(p > 0) || o <= p) return 0;
  if (it.nv) return 0;
  if (it.ob) return 0;   /* Main 06:06 19/12: see saveOf */
  if (o > p * 5) return 0;
  const d = 1 - p / o;
  if (d > 0.8) return 0;
  return d;
}
/* a real saving, not «8 pounds off a 13-pound bar»: under 20 pounds kept sinks below the rest */
function realSave(it){ return saveOf(it) >= 20 ? 1 : 0; }
const SORTS = [
  {k:'save',  n:'أكبر توفير', f:(a,b)=>(realSave(b)-realSave(a)) || (pctOff(b)-pctOff(a)) || (saveOf(b)-saveOf(a))},
  {k:'disc',  n:'أوفر مبلغ',  f:(a,b)=>(saveOf(b)-saveOf(a)) || (pctOff(b)-pctOff(a))},
  {k:'cheap', n:'الأرخص',   f:(a,b)=>a.p-b.p},
  {k:'high',  n:'الأغلى',   f:(a,b)=>b.p-a.p}
];
let BANDS = [['all','كل الأسعار',0,1e9]];
/* a visible filter, off by default: the order must never hide a product, so «discounted only»
   is a choice the reader makes and can see, not something the default sort does quietly */
let discOnly = false;
var dropOnly = false;
/* the price row is the user's own range: he types «من / إلى» and every view filters on those
   two numbers. four fixed cuts (50 · 150 · 300) were right for groceries and empty in a
   section whose cheapest card is 5,750 */
let bandMin = null, bandMax = null, listTotal = 0, rngT = 0;
const ARD = '٠١٢٣٤٥٦٧٨٩';
const arToEn = s => String(s == null ? '' : s).replace(/[٠-٩]/g, d => String(ARD.indexOf(d))).replace(/[^0-9.]/g, '');
const rangeActive = () => bandMin !== null || bandMax !== null;
const rangeLo = () => (bandMin === null ? 0 : bandMin);
const rangeHi = () => (bandMax === null ? Infinity : bandMax);
function inRange(p){ const v = Number(p); return isFinite(v) && v >= rangeLo() && v <= rangeHi(); }
function readRangeUrl(){
  const lo = arToEn(URLP.get('pmin')), hi = arToEn(URLP.get('pmax'));
  if (lo !== '' && isFinite(parseFloat(lo))) bandMin = Math.max(0, parseFloat(lo));
  if (hi !== '' && isFinite(parseFloat(hi))) bandMax = Math.max(0, parseFloat(hi));
  if (bandMin !== null && bandMax !== null && bandMax < bandMin) { const t = bandMin; bandMin = bandMax; bandMax = t; }
}
const URLP = new URLSearchParams(location.search);
let sortKey = SORTS.some(x => x.k === URLP.get('sort')) ? URLP.get('sort') : 'save';
/* a shared link carries the brand it was filtered by */
try { activeBrand = (URLP.get('brand') || '').trim() || null; } catch (e) {}
let sortSet = !!URLP.get('sort');
let view = URLP.get('view') === 'cheap' ? 'cheap' : 'home';
if (view === 'cheap' && !sortSet) sortKey = 'cheap';
let band = 'all';
/* a chip is a pair of numbers, not a slot number: the chips are rebuilt from whatever section
   the user opened, so «b1» meant «حتى 150» on the home screen and «حتى 3000» in أزياء */
let bandLo = null, bandHi = null;
let BR_RESTART = 0;     /* how many times a band tap has rebuilt the browse waiting for slots */
let BR_HEAD = 0;        /* how many times a browse has re-read its head waiting for the row table */
let BOOT_CARDS = [];    /* the first screen's cards, painted before the catalogue and the row table */
let BOOT_CARDS_CAT = 'all';   /* which section those cards belong to (Main 10:12 18/12) */
let bandBusy = false;   /* the band's true count is still being measured */
let bandPending = false; /* a chip was just tapped and its rows are not in yet */
function applySort(list){
  const s = SORTS.find(x => x.k === sortKey) || SORTS[0];
  /* a sort orders the rows, it never removes one: «أكبر توفير» used to drop every row without
     a printable old price, which hid whole shops (kenzz: 10,457 rows, zero discounts, drawn as
     «0 نتيجة») and every undiscounted product under the default order. A saving is a position,
     not a condition. The «عليه خصم بس» chip is the filter, and the user turns it on. */
  if (discOnly) list = list.filter(it => saveOf(it) > 0);
  /* a card with no picture never leads: it sorts after every card that has one */
  const sorted = list.slice().sort((a, b) => ((a.img ? 0 : 1) - (b.img ? 0 : 1)) || s.f(a, b));
  return diversify(sorted);
}
/* Main 18:34 18/12: no shop owns the first screen. One store may hold at most half of the first
   forty cards; anything over that keeps its place in the order but moves below the fortieth, so
   the screen never reads as one shop's shelf and no product is dropped. */
function diversify(list){
  const CAP = 20, HEAD = 40;
  const out = [], over = [], cnt = Object.create(null);
  for (let i = 0; i < list.length; i++){
    const it = list[i];
    const st = String((it && it.s) || '');
    const n = cnt[st] || 0;
    if (out.length < HEAD && n >= CAP) { over.push(it); continue; }
    cnt[st] = n + 1;
    out.push(it);
  }
  return over.length ? out.concat(over) : out;
}
function syncUrl(){
  try{
    const u = new URL(location.href);
    const set = (k, v) => { if (v) u.searchParams.set(k, v); else u.searchParams.delete(k); };
    set('view', view === 'cheap' ? 'cheap' : '');
    /* a sort the user picked belongs in the link: dropping «disc» left the chip lit in the
       session and lost the order on any reload or share */
    set('sort', sortSet ? sortKey : '');
    set('cat', activeCat === 'all' ? '' : activeCat);
    set('store', activeStore === 'all' ? '' : activeStore);
    set('brand', activeBrand || '');
    set('band', '');
    set('pmin', bandMin !== null ? String(bandMin) : '');
    set('pmax', bandMax !== null ? String(bandMax) : '');
    /* Main 01:32 18/12: the box changed the screen and not the address. A search typed on top of a
       ?q= link left the old word in the URL, so a reload or a shared link opened a different search
       from the one on the screen. The query travels with the link now, and an empty box drops it.
       replaceState, never pushState: a keystroke must not add a history entry. */
    set('q', query || '');
    history.replaceState(null, '', u);
  }catch(e){}
}
const sortrow = document.getElementById('sortrow');
const bandrow = document.getElementById('bandrow');
function paintSort(){
  /* a default order is still an order the user can see: leaving the row blank on first paint
     read as «nothing is selected», and every tap looked like it did nothing */
  const onKey = sortKey;
  if (sortrow) sortrow.innerHTML = SORTS.map(s =>
    '<button class="srt' + (s.k === onKey ? ' on' : '') + '" data-sort="' + s.k + '">' + s.n + '</button>').join('') +
    '<button class="srt' + (discOnly ? ' on' : '') + '" data-disc="1" aria-pressed="' + (discOnly ? 'true' : 'false') + '">عليه خصم بس</button>' +
    '<button class="srt' + (dropOnly ? ' on' : '') + '" data-drop="1" aria-pressed="' + (dropOnly ? 'true' : 'false') + '">نزل سعره</button>';
  if (bandrow && !bandrow.querySelector('.rngin')) paintRange();
  else paintRangeLabel();
}
/* two numbers the user writes himself, in the same shape as the outfit budget (300–900) */
function paintChips(){
  if (!bandrow) return;
  bandrow.querySelectorAll('[data-band]').forEach(b => b.remove());
  const html = (BANDS || []).map(b =>
    '<button class="srt' + (b[0] === band ? ' on' : '') + '" data-band="' + b[0] + '" data-lo="' + b[2] + '" data-hi="' + b[3] + '"><bdi dir="ltr">' + b[1] + '</bdi></button>').join('');
  if (html) bandrow.insertAdjacentHTML('afterbegin', html);
}
function paintRange(){
  if (!bandrow) return;
  /* the chips and the two numbers share one row: the chips are the fast path, «من/إلى» is
     for the shopper who knows the number he wants. Removing the chips was a regression. */
  const chips = (BANDS || []).map(b =>
    '<button class="srt' + (b[0] === band ? ' on' : '') + '" data-band="' + b[0] + '" data-lo="' + b[2] + '" data-hi="' + b[3] + '"><bdi dir="ltr">' + b[1] + '</bdi></button>').join('');
  bandrow.innerHTML = chips +
    '<span class="rnglbl">من</span>' +
    '<input class="rngin" id="rngmin" type="text" inputmode="numeric" autocomplete="off" aria-label="أقل سعر بالجنيه" placeholder="0" value="' + (bandMin === null ? '' : ar(bandMin)) + '">' +
    '<span class="rnglbl">إلى</span>' +
    '<input class="rngin" id="rngmax" type="text" inputmode="numeric" autocomplete="off" aria-label="أعلى سعر بالجنيه" placeholder="بلا حد" value="' + (bandMax === null ? '' : ar(bandMax)) + '">' +
    '<button class="srt" id="rngclear"' + (rangeActive() ? '' : ' hidden') + '>مسح المدى</button>' +
    '<span class="rngsum" id="rngsum"></span>';
  paintRangeLabel();
}
function paintRangeLabel(){
  const sum = document.getElementById('rngsum');
  const clr = document.getElementById('rngclear');
  if (clr) clr.hidden = !rangeActive();
  const ia = document.getElementById('rngmin'), ib = document.getElementById('rngmax');
  const lo = window.__lqMin, hi = window.__lqMax;
  if (ia && lo) ia.placeholder = money(lo);
  if (ib && hi) ib.placeholder = money(hi);
  if (!sum) return;
  /* a chip band («حتى 1500») is a range the page honours: stating only the prices of the few
     cards that survived it read «من 5 لـ 5» on a screen that holds 5 to 1500 */
  const chipOn = (bandLo !== null || bandHi !== null);
  const lo2 = chipOn ? Math.max(bandLo === null ? 0 : bandLo, lo || 0) : lo;
  const hi2 = chipOn ? ((bandHi === null || bandHi >= 1e8) ? hi : bandHi) : hi;
  sum.textContent = rangeActive()
    ? ('المدى: من ' + money(rangeLo()) + ' لـ ' + (bandMax === null ? 'ما فوق' : money(bandMax)) + ' ج.م')
    : (lo2 ? ('الأسعار في النتايج: من ' + money(lo2) + ' لـ ' + money(hi2) + ' ج.م') : 'اكتب المدى اللي يناسبك');
}
function readRange(){
  const a = document.getElementById('rngmin'), b = document.getElementById('rngmax');
  const lo = a ? arToEn(a.value) : '', hi = b ? arToEn(b.value) : '';
  const nlo = lo === '' ? null : parseFloat(lo), nhi = hi === '' ? null : parseFloat(hi);
  bandMin = (nlo !== null && isFinite(nlo)) ? Math.max(0, nlo) : null;
  bandMax = (nhi !== null && isFinite(nhi)) ? Math.max(0, nhi) : null;
  if (bandMin !== null && bandMax !== null && bandMax < bandMin) { const t = bandMin; bandMin = bandMax; bandMax = t; }
}
function applyRange(){
  bandTotalFixed = 0;
  readRange(); brKey = ''; syncUrl(); paintRangeLabel(); renderAll(); armSettle();
}
if (sortrow) sortrow.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.disc) { discOnly = !discOnly; paintSort(); shown = 40; renderAll(); return; }
  if (b.dataset.drop) {
    const turn = () => { dropOnly = !dropOnly; paintSort(); shown = 40; renderAll(); };
    if (!STATS) { loadStats(); const t0 = Date.now(); const wait = setInterval(() => {
      if (STATS || Date.now() - t0 > 4000) { clearInterval(wait); turn(); }
    }, 120); } else turn();
    return;
  }
  if (!b.dataset.sort) return;
  sortKey = b.dataset.sort; sortSet = true; paintSort(); syncUrl(); if (query) { engineQ = ''; engineTries = 0; } renderAll();
});
if (bandrow) bandrow.addEventListener('input', e => {
  const t = e.target; if (!t || !t.classList || !t.classList.contains('rngin')) return;
  clearTimeout(rngT); rngT = setTimeout(applyRange, 220);
});
if (bandrow) bandrow.addEventListener('click', e => {
  const cb = e.target && e.target.closest ? e.target.closest('[data-band]') : null;
  if (cb && cb.dataset.band) {
    band = cb.dataset.band;
    /* the flag says «the rows for this band are still being walked», which is only true while
       browsing a section. In a search the list is already in hand, so the filter must run on
       the tap — setting it there left the chip lit and the cards unfiltered */
    bandPending = (activeCat !== 'all');
    bandLo = cb.dataset.lo === undefined ? null : (+cb.dataset.lo || 0);
    bandHi = (cb.dataset.hi === undefined || !isFinite(+cb.dataset.hi)) ? null : +cb.dataset.hi;
    if (band === 'all') { bandLo = null; bandHi = null; bandPending = false; }
    brKey = ''; bandTotalFixed = 0; syncUrl(); paintRange(); renderAll(); armSettle();
    /* a chip is a price condition the engine has to answer: without asking it again the counter
       kept the unbanded total over a banded grid */
    if (query) { engineQ = ''; engineTries = 0; forceMode = engineModeUsed; runEngine(query); forceMode = null; }
    return;
  }
  if (!e.target || e.target.id !== 'rngclear') return;
  bandMin = null; bandMax = null;
  ['rngmin', 'rngmax'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  applyRange();
});
try { readRangeUrl(); } catch (e) {}
/* the price chips are the section's own prices, not numbers that were right for one section:
   four cuts at the quintiles, rounded to something a person reads, so every chip a user taps
   has cards behind it. Fixed 50/150/300 left four of five chips empty in a section whose
   cheapest card is 5,750. */
function niceEdge(v){
  if (!isFinite(v) || v <= 0) return 0;
  if (v < 100) return Math.ceil(v / 10) * 10;
  if (v < 1000) return Math.ceil(v / 50) * 50;
  if (v < 10000) return Math.ceil(v / 500) * 500;
  return Math.ceil(v / 5000) * 5000;
}
function setBandsFrom(sample){
  if (!window.LQ || !LQ.load || !sample || !sample.length) return;
  LQ.load(sample, () => {
    const ps = [];
    for (const sl of sample) { let d = null; try { d = LQ.deal(sl); } catch (e) { d = null; } if (d && d.p > 0) ps.push(Number(d.p)); }
    if (ps.length < 40) return;
    ps.sort((a, b) => a - b);
    const q = f => ps[Math.min(ps.length - 1, Math.max(0, Math.round((ps.length - 1) * f)))];
    const uniq = [...new Set([niceEdge(q(0.2)), niceEdge(q(0.4)), niceEdge(q(0.6)), niceEdge(q(0.8))])].filter(x => x > 0);
    if (uniq.length < 3) return;
    const next = [['all', 'كل الأسعار', 0, 1e9]];
    let lo = 0;
    uniq.forEach((hi, i) => {
      next.push(['b' + (i + 1), (lo ? money(lo) + '–' + money(hi) : 'حتى ' + money(hi)), lo, hi]);
      lo = hi;
    });
    next.push(['b' + (uniq.length + 1), 'أكتر من ' + money(lo), lo, 1e9]);
    BANDS = next;
    if (!BANDS.some(b => b[0] === band)) { band = 'all'; bandLo = null; bandHi = null; }
    paintSort();
  });
}
/* the section's bands and their true counts arrive with the manifest: the chip is drawn from
   the same edges the count was taken with, so the number under it never needs a probe */
let BANDSINFO = Object.create(null);
/* a price chip has to read from the small number to the big one, and no two chips may hold the
   same range: «550–300» and a doubled «300–550» were both on the TV screen. The bounds are put
   in order here, whatever the source handed over. */
function sanitizeBands(list){
  const out = [];
  const seen = Object.create(null);
  for (const b of list || []) {
    const lo = Math.min(b[2], b[3]), hi = Math.max(b[2], b[3]);
    if (b[0] === 'all') { out.push(b); continue; }
    if (!(hi > lo)) continue;
    const key = lo + '-' + hi;
    if (seen[key]) continue;
    seen[key] = 1;
    const label = (hi >= 1e9) ? ('أكتر من ' + money(lo)) : (lo ? money(lo) + '–' + money(hi) : 'حتى ' + money(hi));
    out.push([b[0], label, lo, hi]);
  }
  return out;
}
function setBandsFromEdges(cat){
  const src = (window.__LQBANDS && window.__LQBANDS[cat]) ? window.__LQBANDS : BANDSINFO;
  const info = src[cat]; if (!info || !info.edges || info.edges.length < 2) return false;
  const next = [['all', 'كل الأسعار', 0, 1e9]];
  let lo = 0;
  /* a chip whose band holds nothing is a trap: tapping it can only answer «مفيش نتايج» */
  const cc = info.counts || [];
  info.edges.forEach((hi, i) => {
    if (cc[i] === 0) { lo = hi; return; }
    next.push(['b' + (i + 1), (lo ? money(lo) + '–' + money(hi) : 'حتى ' + money(hi)), lo, hi]);
    lo = hi;
  });
  if (cc[info.edges.length] !== 0) next.push(['b' + (info.edges.length + 1), 'أكتر من ' + money(lo), lo, 1e9]);
  const clean = sanitizeBands(next);
  const sig = clean.map(b => b[1]).join('|');
  if (BANDS.map(b => b[1]).join('|') === sig) return true;
  BANDS = clean;
  if (!BANDS.some(b => b[0] === band)) { band = 'all'; bandLo = null; bandHi = null; }
  paintChips();
  return true;
}
function setBandsFromPrices(ps){
  ps = (ps || []).filter(x => isFinite(x) && x > 0).map(Number).sort((a, b) => a - b);
  if (ps.length < 40) return;
  const q = f => ps[Math.min(ps.length - 1, Math.max(0, Math.round((ps.length - 1) * f)))];
  const uniq = [...new Set([niceEdge(q(0.2)), niceEdge(q(0.4)), niceEdge(q(0.6)), niceEdge(q(0.8))])].filter(x => x > 0);
  if (uniq.length < 2) return;
  const next = [['all', 'كل الأسعار', 0, 1e9]];
  let lo = 0;
  uniq.forEach((hi, i) => {
    next.push(['b' + (i + 1), (lo ? money(lo) + '–' + money(hi) : 'حتى ' + money(hi)), lo, hi]);
    lo = hi;
  });
  next.push(['b' + (uniq.length + 1), 'أكتر من ' + money(lo), lo, 1e9]);
  const clean = sanitizeBands(next);
  const sig = clean.map(b => b[1]).join('|');
  if (BANDS.map(b => b[1]).join('|') === sig) return;
  BANDS = clean;
  if (!BANDS.some(b => b[0] === band)) { band = 'all'; bandLo = null; bandHi = null; }
  paintChips();
}
function minOf(id){ const s = CHEAP.stores && CHEAP.stores[id]; return (s && s.min) ? s.min : null; }
function catMin(id){ const c = CHEAP.cats && CHEAP.cats[id]; return (c && c.min) ? c.min : null; }
function renderAll(){
  if (STORE_MISSING) { const g0 = document.getElementById('grid'); if (g0) g0.innerHTML = ''; const m0 = document.getElementById('morewrap'); if (m0) m0.hidden = true; return; } render(); if (view === 'cheap') renderCheap(); searchEndState(); try { renderSeen(); } catch (e) {} try { syncUrl(); } catch (e) {} }
/* the section buttons belong to the home screen: during a search they point at nothing, and a
   button that only does nothing is worse than no button. This runs last so nothing re-shows them */
let searchExhausted = false;
function searchEndState(){
  if (!query) {
    /* back on the home screen: the two chips belong to it, so let them say their own thing */
    newDayPaint();
    const nl0 = document.getElementById('newline');
    if (nl0) nl0.hidden = !(((NW && NW.items) || []).length);
    return;
  }
  ['sttopmorewrap', 'cheapmorewrap'].forEach(id => {
    const w = document.getElementById(id); if (w) w.hidden = true;
  });
  /* «جديد النهاردة» and «جديد في لقطة» are home-only: on a search screen they say nothing and
     the reader never asked for them. Drawing them and then hiding them was 144px that jumped
     under the reader mid-search (measured CLS 0.34-0.73 on «ايفون», limit 0.1). They are not
     drawn at all now, and the guards below keep the async loads from bringing them back. */
  const nd0 = document.getElementById('newday'); if (nd0) nd0.hidden = true;
  const nl1 = document.getElementById('newline'); if (nl1) nl1.hidden = true;
  if (searchExhausted) {
    const w = document.getElementById('morewrap'); if (w) w.hidden = true;
  }
}

/* ---- tab «الأرخص» ---- */
const cheapsec = document.getElementById('cheapsec');
const cheaprows = document.getElementById('cheaprows');
const cheaphero = document.getElementById('cheaphero');
let cheapShown = 30;
function cheapSource(){
  const src = (CHEAP.items && CHEAP.items.length) ? CHEAP.items :
    DATA.items.map(it => ({id:it.id,t:it.t,p:it.p,o:it.o,s:it.s,sn:it.sn,sc:it.sc,img:it.img,c:it.c,u:it.u,m:[]}));
  return applySort(src.filter(it =>
    (activeCat === 'all' || it.c === activeCat) &&
    (activeStore === 'all' || it.s === activeStore) &&
    (!query || String(it.t).toLowerCase().includes(query.toLowerCase())) &&
    inRange(it.p)
  ));
}
function cheapRow(it, i){
  const off = dealOff(it);
  const multi = (it.m && it.m.length > 1) ? '<span class="cmp">في ' + ar(it.m.length) + ' متاجر — أرخصها ' + it.m[0].sn + '</span>' : '';
  return '<button class="crow" data-id="' + it.id + '">' +
    '<span class="rk">' + ar(i+1) + '</span>' +
    '<span class="ph">' + imgHTML(it.img, {w:200, sizes:'44px', iw:44, ih:44, onerr:"this.closest('.ph').classList.add('noimg');this.style.visibility='hidden'"}) + '</span>' +
    '<span class="cx"><span class="ct">' + it.t + '</span>' +
      '<span class="cp"><span class="p">' + money(it.p) + '<small>ج.م</small></span>' +
      (off ? '<span class="o">' + money(it.o) + '</span><span class="pc">' + ar(off) + '٪</span>' : '') +
      '</span>' +
      '<span class="cs"><i class="sdot" style="background:' + (it.sc || '#334155') + '"></i>' + it.sn + '</span>' + multi + updLine(it) +
    '</span></button>';
}
function renderCheap(){
  if (!cheapsec) return;
  const list = cheapSource();
  const hero = list[0];
  cheaphero.innerHTML = hero ? ('<button class="cheaphero" data-id="' + hero.id + '">' +
    '<span class="ph">' + imgHTML(hero.img, {w:400, sizes:'96px', iw:96, ih:96}) + '</span>' +
    '<span class="hx"><span class="tag">أرخص سعر دلوقتي</span>' +
    '<span class="ht">' + hero.t + '</span>' +
    '<span class="hp">' + money(hero.p) + '<small>ج.م</small></span>' +
    '<span class="hs">' + hero.sn + ((hero.m && hero.m.length > 1) ? ' · في ' + ar(hero.m.length) + ' متاجر' : '') + '</span></span></button>') : '';
  cheaprows.innerHTML = list.slice(0, cheapShown).map(cheapRow).join('');
  paintCountEl(document.getElementById('cheapcount'), ar(list.length) + ' عرض');
  document.getElementById('cheapempty').hidden = list.length > 0;
  document.getElementById('cheapmorewrap').hidden = list.length <= cheapShown;
  const ct = document.getElementById('cheaptitle');
  if (ct) ct.textContent = sortKey === 'save' ? 'أكبر توفير'
      : sortKey === 'cheap' ? 'الأرخص سعراً'
      : sortKey === 'high' ? 'الأغلى سعراً' : 'أوفر مبلغ';
  revealImgs(cheaprows, 3);
}
if (cheaprows) cheaprows.addEventListener('click', e => { const b = e.target.closest('.crow'); if (b) openProduct(b.dataset.id); });
if (cheaphero) cheaphero.addEventListener('click', e => { const b = e.target.closest('.cheaphero'); if (b) openProduct(b.dataset.id); });
const cheapMore = document.getElementById('cheapmore');
if (cheapMore) cheapMore.addEventListener('click', () => { cheapShown += 30; renderCheap(); });
function setView(v, silent){
  view = v;
  const home = document.getElementById('homesec');
  if (home) home.hidden = (v === 'cheap');
  if (cheapsec) { if ((CHEAP.items || []).length) cheapsec.hidden = (v !== 'cheap'); }
  const fit = document.getElementById('fitopen');
  if (fit) fit.hidden = (v === 'cheap');
  document.querySelectorAll('.tabbar .tab').forEach(t =>
    t.classList.toggle('on', t.dataset.view === (v === 'cheap' ? 'cheap' : 'home')));
  if (v === 'cheap' && !sortSet) sortKey = 'cheap';
  paintSort(); syncUrl();
  if (v === 'cheap') renderCheap(); else render();
  if (!silent) window.scrollTo(0, 0);
}
document.getElementById('q').addEventListener('focus', engineBoot);
document.getElementById('q').addEventListener('input', engineBoot);
document.getElementById('q').addEventListener('pointerdown', engineBoot);
document.getElementById('searchwrap') && document.getElementById('searchwrap').addEventListener('pointerdown', engineBoot);
document.getElementById('q').addEventListener('input', e => {
  const nq = e.target.value.trim();
  /* a new query must not keep showing the previous query's cards or counter */
  /* forget the words of the query the reader just left: the engine keeps a per-word entry that
     answers «still pending» for ever, and the same word typed again waited on it (Main 09:37) */
  if (nq !== query) { try { if (window.LQ && LQ.resetPending) LQ.resetPending(query || nq); } catch (e) {} }
  /* the cards of the previous question are not a measure of this one. The deep load stops when
     forty cards are on the screen, and the old forty were still there: it stopped on its first
     tick, never called back, and the page sat on «بنجهّز البحث…» over those old cards for ever
     (Main 09:37: same word typed again after clearing the box). */
  if (nq !== query) { drawnCards = 0; try { grid.innerHTML = ''; } catch (e) {} }
  if (nq !== query) { try { if (!nq) clearCatbarCounts(); else hideCatbarNumbers(); } catch (e) {} engineItems = []; engineTotal = 0; engineDenom = 0; engineQ = ''; engineTries = 0; engineBusy = !!nq; engineGaveUp = false; engineExactN = 0; engineExactSet = null; engineThin = false; ACC_SPLIT = false; ACC_LIST = []; }
  /* an empty search box has no cards to filter, so the brand goes with the query: a brand kept
     behind an empty box would still narrow the engine while nothing on screen said so */
  if (!nq && activeBrand) { activeBrand = null; paintBrandChip(); syncUrl(); }
  query = nq; shown = 40;
  /* Main 19:31: a second query in the same session can take twenty to thirty seconds to settle,
     and for that whole time the line under the grid kept saying what the last query said. It says
     «بنجهّز البحث…» from the first keystroke now, so the wait is visible instead of looking like
     an answer that never changes. */
  if (nq) { try { const gcI = document.getElementById('gridcount'); if (gcI) { cntState.delete(gcI); gcI.textContent = 'بنجهّز البحث…'; } } catch (e) {} }
  /* clearing the box in the same session brings «آخر بحث» back: the chip is painted at boot and
     on a new search, and an empty box is exactly when it belongs on screen */
  if (!nq) { try { if (window.__lqPaintLastQ) window.__lqPaintLastQ(); } catch (e) {} }
  /* the counter belongs to the question on the screen: an empty box is the whole catalogue, and
     it must say so at once instead of holding the last search's «40 من 26» for twenty seconds.
     This runs for every way of emptying the box — backspace, paste, the clear button — because it
     is the input handler, not the button, that decides what the line says. */
  try { const gc1 = document.getElementById('gridcount'); if (gc1) cntState.delete(gc1); } catch (e) {}
  renderAll();
  if (!nq) {
    /* a late tick from the search that was just abandoned still reaches the counter line: say the
       catalogue total again once it has had its say, and once more when the last one lands */
    const sayCatalogue = () => {
      try {
        if (document.getElementById('q').value) return;
        const gc2 = document.getElementById('gridcount');
        if (!gc2) return;
        const n = document.querySelectorAll('#grid .card:not(.sk)').length;
        cntState.delete(gc2);
        var tot = (typeof DATA !== 'undefined' && DATA && DATA.total) ? DATA.total : TOTAL;
        gc2.textContent = 'معروض ' + ar(n) + (tot ? ' من ' + money(tot) + ' عرض' : ' عرض');
      } catch (e) {}
    };
    sayCatalogue();
    setTimeout(sayCatalogue, 80);
    setTimeout(sayCatalogue, 500);
    setTimeout(sayCatalogue, 1500);
  }
});

function demoteNoImg(root){
  if (!root) return;
  /* a card with no picture looks broken next to one that has it. Reorder inside each block of
     the grid, so a search result keeps its "the rest are not X" divider where it belongs, and
     a card whose image URL is missing counts as no picture, not just one that failed to load */
  const kids = [].slice.call(root.children);
  if (!kids.length) return;
  const blocks = [[]];
  for (let i = 0; i < kids.length; i++) {
    const el = kids[i];
    if (el.classList.contains('sep') || el.classList.contains('endnote')) { blocks.push([]); continue; }
    blocks[blocks.length - 1].push(el);
  }
  for (let b = 0; b < blocks.length; b++) {
    const withImg = [], noImg = [];
    for (let i = 0; i < blocks[b].length; i++) {
      const c = blocks[b][i];
      if (!c.classList || !c.classList.contains('card')) { withImg.push(c); continue; }
      const img = c.querySelector('img');
      const broken = !img || !img.getAttribute('src') || (img.complete && img.naturalWidth === 0);
      /* an image that failed after the error handler ran, or answered 400 with bytes, still
         shows a broken square: mark the frame so the fallback draws and hide the picture */
      if (broken && img) {
        img.style.visibility = 'hidden';
        const frame = img.closest('.thumb, .ph, .pimg');
        if (frame) frame.classList.add('noimg');
      }
      (broken ? noImg : withImg).push(c);
    }
    if (!noImg.length) continue;
    const order = withImg.concat(noImg);
    /* put the block back where it was. appendChild sent the cards to the end of the whole grid,
       so an early block with a picture still loading jumped behind every later block: the first
       screen answered «تلفزيون» with the TV units and the devices at the bottom */
    /* the anchor is the node right after the block, so the block lands back where it was:
       inserting before the block's own first card reversed the block, and appending to the
       root sent it behind every later block */
    const anchor = blocks[b][blocks[b].length - 1].nextSibling;
    for (let i = 0; i < order.length; i++) root.insertBefore(order[i], anchor);
  }
}
/* the grid's waiting state: the same cells the cards will fill, not a blank page */
function skelHTML(n){
  let h = '';
  for (let i = 0; i < n; i++) h += '<div class="card sk"><div class="thumb sk-img"></div><div class="cbody"><div class="ctitle sk-t"></div><div class="prow sk-p2"></div><div class="storeline sk-s2"></div></div></div>';
  return h;
}
function revealImgs(root, eagerN){
  if (!root) return;
  const imgs = root.querySelectorAll('img');
  for (let i = 0; i < imgs.length; i++) {
    const img = imgs[i];
    if (i < (eagerN || 0)) { img.loading = 'eager'; img.setAttribute('fetchpriority', 'high'); }
    if (img.complete) img.classList.add('rd');
    else img.addEventListener('load', () => img.classList.add('rd'), {once: true});
  }
}
let hideBadge = false;   /* the discount badge shows everywhere: the old price travels with every row */   /* the home grid shows the price alone: until the old prices are re-read from the stores, a badge there is a claim we cannot back */
/* a discount is only shown when the old price is plausible. An "old" price more than five
   times the new one, or a claim of 85%+ off, is a bad number rather than a bargain. */
/* the badge and the «توفير» line must come from the same two prices: when the old price fails
   the badge's own test (a discount of 85%+ or an old price above 5x the price) it is not
   trustworthy, so neither the badge nor the saving may show it. */
function dealSave(it){
  if (!dealOff(it)) return 0;
  return (+it.o) - (+it.p);
}
function dealOff(it){
  /* a discount computed from a price the shop has not confirmed is a claim we cannot back:
     an unverified row shows its price alone, with the «سعر معلن» tag and nothing else */
  if (it && it.nv) return 0;
  /* Main 06:06 19/12: `ob` — the shop's old price is a permanent decoration (ofive, dstore,
     iravin, tiehou and any store the build's own detection flags). Real price, no badge, no
     «قبل الخصم», and out of every discount and saving sort. The raw `o` stays in the row. */
  if (it && it.ob) return 0;
  const p = +it.p, o = +it.o;
  if (!(o > p) || !isFinite(o) || !isFinite(p)) return 0;
  const off = Math.min(99, Math.round((1 - p/o) * 100));
  /* THE 80% RULE (Main 04:07 19/12 — keep it, it is documented on purpose): above 80% the
     "old" price is a misread far more often than a bargain (a 3,819 oven listed at 45,045 is not
     92% off), so the row shows its price alone: no badge, no «قبل الخصم», no saving, and it drops
     out of the biggest-discount / biggest-saving sorts. The badge is never clipped to 80 — a row
     over the line shows nothing at all. 297 rows sat above it on 19/12 (kiliim 77, homepr 70,
     source 22, binoki 13, bumble 12), every one of them a bad read at the source. */
  if (off > 80 || o > p * 5) return 0;
  return off;
}
/* the counter has to describe the screen, and cards also arrive on paths that never re-reach
   the counter line (a page landing while the engine is still busy): count the cards in the DOM
   whenever the grid changes, and correct only the leading number so «من 336» survives. */
function syncCountToGrid(){
  try {
    const gc = document.getElementById('gridcount');
    const g = document.getElementById('grid');
    if (!gc || !g) return;
    const n = g.querySelectorAll('.card:not(.sk)').length;
    const t = gc.textContent || '';
    const m = /^معروض ([\u0660-\u0669\u06f0-\u06f9\d,.]+)/.exec(t);
    if (!n || !m) return;
    const want = ar(n);
    if (m[1] !== want) {
      const nt = t.replace(m[1], want);
      /* a line queued in paintCountEl that changes more than the drawn number (the total it
         states, or the wording after it) is what the render just worked out. Cancelling it
         here to patch the number left «معروض 70 من 982» on screen with no button under it,
         because the honest line that should have replaced it was thrown away */
      const st = cntState.get(gc);
      const shape = (x) => String(x).replace(/^معروض ([\u0660-\u0669\u06f0-\u06f9\d,.]+)/, 'معروض #');
      if (st && st.pending && st.pending !== nt && shape(st.pending) !== shape(nt)) return;
      gc.textContent = nt;
      if (st) { clearTimeout(st.timer); st.timer = null; st.pending = nt; st.shown = nt; }
    }
  } catch (e) {}
}
try {
  const gEl = document.getElementById('grid');
  if (gEl && 'MutationObserver' in window) {
    let syncT = null;
    new MutationObserver(() => { clearTimeout(syncT); syncT = setTimeout(syncCountToGrid, 120); })
      .observe(gEl, { childList: true, subtree: false });
  }
} catch (e) {}

/* a counter that jumps from 429 to 34 in front of the user reads as a broken app. a number is
   held back for a moment and shown only when it has settled; a loading word («بنجهّز…») or a
   message with no digits shows at once, because it is not a count. */
const cntState = new WeakMap();
function paintCountEl(el, t){
  if (!el) return;
  t = String(t == null ? '' : t);
  /* with the twin filter on, the denominator is what the filter can show: «معروض 20 من 79,917»
     — the catalogue total under a filtered list is a number the reader cannot reach */
  /* Main 17:31: inside a section that substitution printed the whole catalogue's twin total
     under a section line — «معروض 27 من 79,917 في المنزل», a list the reader is not looking at.
     The number the filter can show inside a section is a per-section twin count the page does
     not hold, so inside a section the line keeps the section's own wording and drops the
     denominator instead of printing a number that belongs to a different list. */
  if (twinOnly && TWINBITS && TWINTOTAL > 0) {  /* the total is TWINBITS.length */
    t = (activeCat === 'all')
      ? t.replace(/ من [0-9,٠-٩]+/, ' من ' + money(TWINTOTAL))
      : t.replace(/ من [0-9,٠-٩]+/, '');
  }
  const st = cntState.get(el) || { shown: '', pending: '', timer: null };
  cntState.set(el, st);
  /* the line already on screen is the right one: drop whatever was queued behind it. Leaving
     the old pending text armed made the counter flip back to it 800 ms later, so «معروض 70 جهاز»
     and «معروض 70 من 218 عرض» took turns on the same screen */
  if (t === st.shown) { clearTimeout(st.timer); st.timer = null; st.pending = ''; return; }
  const numeric = /[\u0660-\u0669\u06f0-\u06f9\d]/.test(t);
  if (!numeric) { clearTimeout(st.timer); st.pending = ''; st.shown = t; el.textContent = t; return; }
  /* Main 02:35 18/12: the line held «معروض 35» over forty cards for half a minute. The number of
     cards drawn is not an estimate to settle — it is what is on the screen — so a change that
     touches only that number is written at once, in the frame the cards arrive. The eight-hundred
     millisecond hold stays for a line that changes what it is saying (the total, the wording). */
  const leadOnly = (x) => String(x).replace(/^معروض ([\u0660-\u0669\u06f0-\u06f9\d,.]+)/, 'معروض #');
  if (st.shown && leadOnly(t) === leadOnly(st.shown)) { clearTimeout(st.timer); st.timer = null; st.pending = t; st.shown = t; el.textContent = t; return; }
  if (t === st.pending) return;
  st.pending = t;
  if (!st.shown) el.textContent = '…';
  clearTimeout(st.timer);
  st.timer = setTimeout(() => { if (st.pending === t) { st.shown = t; el.textContent = t; if (el.id === 'gridcount') syncCountToGrid(); } }, 800);
}
/* a card is a 170px thumbnail, but the page asked the shops' CDNs for the original upload:
   40 cards pulled 3.3 MB, one photo alone 836 KB. A Shopify CDN file takes a width
   parameter; every other host keeps the URL it gave us. */
/* a picture behind WordPress's i0.wp.com proxy answers 400 under a grid's worth of parallel
   requests (the same file loads alone, and the origin host always answers). The proxy is a
   resize, not a different picture: read the file from the shop itself (Main 16:28). */
function wpOrigin(u){
  const m = String(u || '').match(/^https?:\/\/i[0-9]\.wp\.com\/(.+?)(?:\?|$)/);
  return m ? ('https://' + m[1]) : String(u || '');
}
function imgURL(u, w){
  u = wpOrigin(u);
  if (!u) return u;
  try {
    const h = new URL(u, location.href);
    if (h.protocol !== 'http:' && h.protocol !== 'https:') return u;
    if (/laqta-push\.mostafaheshameg\.workers\.dev$/i.test(h.hostname)) return u;
    /* Main 19:09: the worker's /img answers AVIF and the same shop photo came back smaller on
       every host measured — a Shopify file 100 KB → 57 KB, a noon file 25 KB → 10 KB, an IKEA
       file 54 KB → 8 KB — at the same speed or faster. Every card picture goes through it now,
       not just 2b's (2b answers 403 to everything else). A host the proxy cannot read falls to
       wsrv.nl in imgFail, and a dead proxy leaves the card's no-image state, not a broken icon. */
    /* Main 08:36 18/12: the worker only accepts 17 of the 102 image hosts in the catalogue — the
       other 85 answered 403 «host not in the allowlist» and every card picture paid a failed
       round trip before wsrv picked it up. The list below is what the worker actually served on
       18/12; a host outside it goes straight to wsrv, one hop instead of a failure and a retry.
       A shop added later lands outside the list and takes the direct path, which still works. */
    if (!WI_OK.has(h.hostname.toLowerCase())) return 'https://wsrv.nl/?url=' + encodeURIComponent(String(u).replace(/^https?:\/\//, '')) + '&w=' + w + '&output=webp';
    return 'https://laqta-push.mostafaheshameg.workers.dev/img?u=' + encodeURIComponent(u);
  } catch (e) { return u; }
}
const WI_OK = new Set(["2b.com.eg", "assets.kenzz.com", "be.fresh.com.eg", "cairosales.com", "cdn.shopify.com", "dream2000.com", "eg.jumia.is", "f.nooncdn.com", "mcprod.hyperone.com.eg", "mcprod.spinneys-egypt.com", "media.btech.com", "prod-fastly.rayashop.com", "rayashop.hypernode.io", "unionaire.com", "www.elarabygroup.com", "www.raneen.com", "www.shoroukbookstores.com"]);
/* a shop that answers 403 to a hotlinked image (2b.com.eg does) used to leave a broken icon on
   the card for ever: the fallback existed but nothing swapped the src. One second chance through
   the worker's /img proxy, then the card takes its no-image state instead of a broken picture. */
window.imgFail = function (el){
  try {
    const src = el.getAttribute('data-src') || el.getAttribute('src') || '';
    if (src && !el.getAttribute('data-fb')) {
      el.setAttribute('data-fb', '1');
      el.removeAttribute('srcset');
      let okw = false;
      try { okw = WI_OK.has(new URL(src, location.href).hostname.toLowerCase()); } catch (e) {}
      el.src = okw ? ('https://laqta-push.mostafaheshameg.workers.dev/img?u=' + encodeURIComponent(src))
                   : ('https://wsrv.nl/?url=' + encodeURIComponent(String(src).replace(/^https?:\/\//, '')) + '&w=340&output=webp');
      return;
    }
    /* the worker is one address; a second one keeps a broken proxy from emptying the grid */
    if (src && el.getAttribute('data-fb') === '1') {
      el.setAttribute('data-fb', '2');
      el.removeAttribute('srcset');
      el.src = 'https://wsrv.nl/?url=' + encodeURIComponent(String(src).replace(/^https?:\/\//, '')) + '&w=340&output=webp';
      return;
    }
  } catch (e) {}
  try { const t = el.closest('.thumb'); if (t) t.classList.add('noimg'); } catch (e) {}
  try { el.style.visibility = 'hidden'; } catch (e) {}
};
function imgHTML(u, o){
  o = o || {};
  const w = o.w || 400, one = imgURL(u, w), two = imgURL(u, 2 * w);
  /* Main 20:35 17/12: a card must not sit as a grey block while its picture travels. A 20px copy
     of the same photo (102 bytes measured on wsrv, against 57 KB for the real one) rides as the
     image's own background, so the card is already showing the product when the full picture
     lands and paints over it. The worker's /img ignores a width, so this one goes to wsrv; if it
     fails the card simply keeps the grey it had before. */
  const tiny = (u && o.lqip) ? 'https://wsrv.nl/?url=' + encodeURIComponent(String(u)) + '&w=20&output=webp&q=40' : '';
  const set = (one !== String(u || '') || two !== String(u || '')) ?
    ' srcset="' + one + ' ' + w + 'w, ' + two + ' ' + (2 * w) + 'w" sizes="' + (o.sizes || '170px') + '"' : '';
  /* Main 05:55 19/12: the first screen asked for forty pictures at once — measured on the live
     site, all 43 image requests started inside the first 3 seconds while only six cards were on
     screen. `loading="lazy"` is a hint the browser drops on a fast connection, so the deferral is
     explicit now: only the eager cards carry a real src, the rest carry data-lz and the observer
     in index.html swaps it in when the card comes within 300px of the screen. The width/height
     and the .thumb aspect-ratio already hold the space, so nothing jumps. */
  const eager = !!o.eager || !('IntersectionObserver' in window) || !window.LQ_LZ;
  const PX = (window.LQ_LZ && window.LQ_LZ.PX) || 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const imgAttrs = eager
    ? (' src="' + one + '"' + set)
    : (' src="' + PX + '" data-lz="' + one + '"' + (set ? ' data-lzs="' + one + ' ' + w + 'w, ' + two + ' ' + (2 * w) + 'w" data-sizes="' + (o.sizes || '170px') + '"' : ''));
  return '<img' + imgAttrs + ' data-src="' + String(u || '') + '"' + (tiny ? ' style="background-image:url(\'' + tiny + '\');background-size:cover;background-position:center"' : (u ? ' data-lqip="https://wsrv.nl/?url=' + encodeURIComponent(String(u)) + '&w=20&output=webp&q=40"' : '')) + ' alt="" loading="' + (eager ? 'eager' : 'lazy') + '"' + (eager ? ' fetchpriority="high"' : '') + ' decoding="async" width="' + (o.iw || 170) + '" height="' + (o.ih || 170) + '"' +
    ' referrerpolicy="no-referrer" onerror="' + (o.onerr || 'imgFail(this)') + '">';
}
const MONTHS_AR = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
/* «اتأكدنا النهاردة ٢:١٥ م» · «آخر تأكيد: امبارح ٦ م» · «آخر تأكيد: ١٠ ديسمبر» */
function whenText(iso){
  const d = new Date(String(iso || ''));
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const hm = (x) => { let h = x.getHours(); const m = x.getMinutes(); const ap = h < 12 ? 'ص' : 'م'; h = h % 12 || 12; return ar(h) + ':' + (m < 10 ? '0' : '') + ar(m) + ' ' + ap; };
  const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dd = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((day0 - dd) / 86400000);
  if (days <= 0) return 'اتأكدنا النهاردة ' + hm(d);
  if (days === 1) return 'آخر تأكيد: امبارح ' + hm(d);
  return 'آخر تأكيد: ' + ar(d.getDate()) + ' ' + MONTHS_AR[d.getMonth()];
}
function confirmFresh(){
  const d = new Date(String(DATA.updated || ''));
  return !isNaN(d.getTime()) && (Date.now() - d.getTime()) < 48 * 3600 * 1000;
}
/* one offer, one link: the card's share button hands the phone's own share sheet the same
   ?p=<id> URL the product sheet uses, with the price in the text so the message reads as an
   offer and not a bare link (Main 11:58). No share sheet (desktop Chrome, some in-app
   browsers) falls back to copying the link. */
function copyOfferLink(u){
  /* the note says the link was copied only after the copy resolves: on a desktop Chrome without a
     share sheet the old line said «اتنسخ» whether or not the clipboard call worked */
  const ok = () => noteLine('اتنسخ لينك العرض');
  const bad = () => noteLine('مقدرتش أنسخ، ده اللينك: ' + u);
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(u).then(ok).catch(bad);
      return;
    }
  } catch (e) {}
  bad();
}
function shareLink(u, title, txt){
  if (navigator.share) { try { navigator.share({ title: title, text: txt, url: u }).catch(function () {}); } catch (e) {} return; }
  copyOfferLink(u);
}
function shareOffer(it){
  if (!it) return;
  const u = 'https://mostafaheshameg.github.io/apps/laqta/?p=' + encodeURIComponent(it.id);
  const txt = money(it.p) + ' ج.م' + (dealOff(it) ? ' بدل ' + money(it.o) + ' ج.م' : '') + ' — ' + (it.sn || '');
  shareLink(u, (it.t || 'عرض') + ' — لقطة', txt);
}
/* the section itself: ?cat=<id> is the link the app already opens on that section */
/* «شارك القسم كصورة»: the same card the product share draws, for a whole section — a 2×2 of
   what is on screen with its prices, the section name and the count. A shop group wants the
   picture, not a link. Where the browser cannot share files, the picture opens in the same
   preview box the product card uses. */
function sectionCardBox(blob){
  let box = document.getElementById('pimgbox');
  if (!box) {
    box = document.createElement('div');
    box.id = 'pimgbox';
    box.setAttribute('style', 'position:fixed;inset:0;background:#0b0f14ee;z-index:80;display:none;align-items:center;justify-content:center;padding:16px');
    box.innerHTML = '<div style="max-width:min(92vw,420px);text-align:center">'
      + '<img id="pimgprev" alt="صورة القسم" style="width:100%;border-radius:14px;display:block">'
      + '<div style="display:flex;gap:8px;margin-top:10px">'
      + '<a id="pimgget" download="laqta-section.png" style="flex:1;background:#16233f;color:#fff;border-radius:12px;padding:12px;font:800 14px system-ui;text-decoration:none">حمّل الصورة</a>'
      + '<button type="button" id="pimgclose" style="flex:0 0 auto;background:#1b2027;color:#f2efe6;border:1px solid #2a3038;border-radius:12px;padding:12px 16px;font:700 14px system-ui">إغلاق</button>'
      + '</div></div>';
    document.body.appendChild(box);
    box.querySelector('#pimgclose').onclick = () => { box.style.display = 'none'; };
    box.addEventListener('click', (e) => { if (e.target === box) box.style.display = 'none'; });
  }
  const u = URL.createObjectURL(blob);
  const prev = box.querySelector('#pimgprev'), get = box.querySelector('#pimgget');
  if (prev) prev.src = u;
  if (get) get.href = u;
  box.style.display = 'flex';
}
function drawSectionCard(){
  if (activeCat === 'all') return false;
  const nm = CATNAME[activeCat] || 'القسم';
  const cards = [...document.querySelectorAll('#grid .card')].slice(0, 4).map(cd => {
    const im = cd.querySelector('img');
    const pr = cd.querySelector('.price');
    return { img: im ? (im.getAttribute('src') || '') : '', price: pr ? pr.textContent.trim() : '' };
  });
  const W = 1080, H = 1350;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const RTL = 'system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif';
  c.fillStyle = '#f5f3ef'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#16233f'; c.fillRect(0, 0, W, 170);
  c.textAlign = 'right';
  c.fillStyle = '#ffffff'; c.font = '800 62px ' + RTL; c.fillText('لقطة', W - 56, 106);
  c.font = '600 26px ' + RTL; c.fillStyle = '#c8d3e6'; c.fillText('عروض وتخفيضات مصر', W - 56, 146);
  c.fillStyle = '#121615'; c.font = '800 56px ' + RTL; c.fillText(nm, W - 56, 268);
  const n = (DATA.catCounts && DATA.catCounts[activeCat]) || 0;
  if (n) { c.fillStyle = '#067647'; c.font = '700 34px ' + RTL; c.fillText(money(n) + ' عرض في القسم', W - 56, 322); }
  const cw = 470, ch = 420, gap = 30, x0 = 56, y0 = 380;
  const pos = [[x0 + cw + gap, y0], [x0, y0], [x0 + cw + gap, y0 + ch + gap], [x0, y0 + ch + gap]];
  let left = cards.length;
  const finishNow = () => {
    c.textAlign = 'center';
    c.fillStyle = '#6b7280'; c.font = '700 30px ' + RTL;
    c.fillText('mostafaheshameg.github.io/apps/laqta', W / 2, H - 46);
    c.textAlign = 'right';
    try {
      cv.toBlob(function (blob) {
        if (!blob) { noteLine('مش عارف أجهّز الصورة'); return; }
        let file = null;
        try { file = new File([blob], 'laqta-' + String(activeCat) + '.png', { type: 'image/png' }); } catch (e) { file = null; }
        const u = 'https://mostafaheshameg.github.io/apps/laqta/?cat=' + encodeURIComponent(activeCat);
        const txt = nm + (n ? ' · ' + money(n) + ' عرض' : '') + ' — لقطة';
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            navigator.share({ files: [file], title: 'لقطة — ' + nm, text: txt + ' ' + u })
              .catch(function (err) { if (!(err && err.name === 'AbortError')) sectionCardBox(blob); });
            return;
          } catch (e) {}
        }
        sectionCardBox(blob);
      }, 'image/png');
    } catch (e) { noteLine('مش عارف أجهّز الصورة'); }
  };
  if (!left) { finishNow(); return true; }
  cards.forEach((cd, i) => {
    const [x, y] = pos[i];
    c.fillStyle = '#ffffff'; c.fillRect(x, y, cw, ch);
    c.fillStyle = '#121615'; c.font = '800 36px ' + RTL; c.textAlign = 'right';
    if (cd.price) c.fillText(cd.price, x + cw - 4, y + ch + 52);
    if (!cd.img) { if (--left === 0) finishNow(); return; }
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { try { const r = Math.min(cw / im.width, ch / im.height); const w = im.width * r, h = im.height * r; c.drawImage(im, x + (cw - w) / 2, y + (ch - h) / 2, w, h); } catch (e) {} if (--left === 0) finishNow(); };
    im.onerror = () => { if (--left === 0) finishNow(); };
    im.src = cd.img;
  });
  return true;
}
try { window.__lqSectionCard = drawSectionCard; } catch (e) {}

function shareSection(){
  if (activeCat === 'all') return;
  /* the picture first: a section shared as a link is a blue line in a group chat */
  try { if (drawSectionCard()) return; } catch (e) {}
  const u = 'https://mostafaheshameg.github.io/apps/laqta/?cat=' + encodeURIComponent(activeCat);
  const nm = CATNAME[activeCat] || 'القسم';
  const n = (DATA.catCounts && DATA.catCounts[activeCat]) || 0;
  shareLink(u, nm + ' — لقطة', 'عروض ' + nm + ' على لقطة' + (n ? ' · ' + money(n) + ' عرض' : ''));
}
/* Main 13:17 19/12: an offer with no age is a price the reader cannot judge — the first card they
   see has to say when it was checked. Real dates only: no date on the row, no line on the card. */
/* Main 13:36 19/12: one place reads a row's date. The product page read `v`/`lv` while the
   catalogue cards carry `upd`, so «آخر تحقق» was in the DOM on every product page and empty on
   every one of them. The order is the same everywhere: upd, then last_verified, then lv, then v.
   A value that is not a date (cheap.json's `v` is a number) is not a date: no line, not a wrong
   one. */
function updDate(it){
  if (!it) return '';
  const cand = [it.upd, it.last_verified, it.lv, it.v];
  for (let i = 0; i < cand.length; i++) {
    const s = cand[i] ? String(cand[i]) : '';
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s;
  }
  return '';
}
function updLine(it){
  const v = updDate(it);
  if (!v) return '';
  const d = new Date(String(v));
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const midnight = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(d)) / 86400000);
  const txt = days <= 0 ? 'النهاردة' : days === 1 ? 'امبارح'
    : (ar(d.getDate()) + ' ' + MONTHS_AR[d.getMonth()]);
  return '<div class="updline">آخر تحقق: ' + txt + '</div>';
}
function cardHTML(it, opt){
  opt = opt || {};
  const off = dealOff(it);
  /* Main 11:06 19/12: data-aff marks the card whose buy button carries our commission link, so
     the publish gate can count how many of the first forty actually earn — the number that was
     0/40 before this. It is a marker, not a ranking: nothing here changes the order. */
  const affM = /(\d{6,})(?:\.html)?(?:[?#].*)?$/.exec(String(it.u || ''));
  const affMark = (String(it.s || '') === 'jumia' && affM && AFF[affM[1]]) ? ' data-aff="1"' : '';
  return '<div class="card" role="button" tabindex="0" data-id="' + it.id + '"' + affMark + '>' +
    '<div class="thumb' + (it.img ? '' : ' noimg') + '" data-sn="' + (it.sn || '') + '">' +
      /* the heart sits on the picture, not inside the sheet: saving an offer used to mean opening
         it first, and the entry in the nav pointed at «#» */
      '<span class="csave' + (savedIds().has(it.id) ? ' on' : '') + '" role="button" tabindex="0" data-save-id="' + it.id + '" aria-label="حفظ العرض">' +
        '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-9.2A4.3 4.3 0 0 1 12 7.7a4.3 4.3 0 0 1 7 3.1C19 15.6 12 20 12 20z"/></svg>' +
      '</span>' +
      '<span class="cshare" role="button" tabindex="0" data-share-id="' + it.id + '" aria-label="شارك العرض">' +
        '<svg viewBox="0 0 24 24"><path d="M12 16V4"/><path d="M8 8l4-4 4 4"/><path d="M5 14v5h14v-5"/></svg>' +
      '</span>' +
      (off && !hideBadge ? '<span class="badge">' + ar(off) + '٪</span>' : '') +
      (PROMO[it.id] ? '<span class="badge2">خصم إضافي</span>' : '') +
      (LOW[it.id] && LOWTEXT ? '<span class="badge3" title="' + LOWTEXT + '" aria-label="' + LOWTEXT + '">أقل سعر</span>' : '') +
      statsBadge(it.id) +
      (seenHas(it.id) ? '<span class="badge seen">شوفته</span>' : '') +
      (it.img ? imgHTML(it.img, {w:400, sizes:'170px', eager: (EAGER_LEFT-- > 0), lqip: (LQIP_LEFT-- > 0), onerr:'imgFail(this)'}) : '') +
    '</div>' +
    '<div class="cbody">' +
      '<div class="ctitle">' + it.t + '</div>' +
      '<div class="prow">' +
        '<div class="price">' + money(it.p) + '<small>ج.م</small></div>' +
        (it.nv ? '<span class="nvtag">سعر معلن</span>' : '') +
        (off && !hideBadge ? '<div class="old">' + money(it.o) + '<small>ج.م</small></div>' : '') +
        /* Main 11:12 19/12: on the «عروض جوميا» shelf the reader sees what they keep in money, not
           only a percentage: «توفير ١٬٢٠٠ ج.م» beside the old price. */
        (opt.shelf && off ? '<div class="saveline">توفير ' + money(it.o - it.p) + ' ج.م</div>' : '') +
        (opt.shelf ? updLine(it) : '') +
      '</div>' +
      promoLine(it) +
      moveLine(it) +
      (query && brandOf(it.t) ? '<span class="bchip" role="button" tabindex="0" data-brand="' + escH(brandOf(it.t)) + '">' + escH(brandLabel(brandOf(it.t))) + '</span>' : '') +
      '<div class="storeline"><i class="sdot" style="background:' + it.sc + '"></i><span class="stlink" data-store="' + (it.s || '') + '">' + it.sn + '</span></div>' +
      (seenPriceSet(it.id, it.p), '') +

    '</div>' +
  '</div>';
}
/* ---- one card per real offer, using the catalogue's own duplicate map ----
   never by title: 88% of same-store/same-title/same-price rows are real
   different products (a tie shop has 180 different ties at 250). */
/* the same offer can arrive under two titles: «ايفون ديو 1 ترابايت Apple - إسيم - ستانلس - 56»
   and the same words with a different dash or a doubled space are one card, and two of them sat
   side by side at the top of the first screen. Everything that a shop varies by accident is
   flattened before the comparison: diacritics, punctuation, dash shapes, Arabic digits, spacing. */
function normKey(v){
  return String(v == null ? '' : v)
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[\u0660-\u0669]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\u06F0-\u06F9]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[\u2013\u2014\u2212\u2010\u2011]/g, '-')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();
}
function dedupe(list){
  const out = [], seen = Object.create(null), seenOffer = Object.create(null);
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (DUPES[it.id]) continue;
    /* the repeated offer is already folded in the build (dupes.json): deciding it here made the
       card count move between two renders of the same screen */
    /* same store + same title + same price is one card on screen; the catalogue keeps both */
    /* the same product in two stores is still one card on screen */
    const title = normAr(it.t || '').trim().replace(/\s+/g, ' ');
    /* a model code is the part of the title that names the product: LG 43LM6370PVA sold under
       three different titles is still one TV, and the title alone never collapses them */
    /* 256GB is a capacity, not a model: collapsing every 256GB phone into one card would hide
       real products, so a unit-shaped token is skipped and the next candidate is used */
    const UNIT = /^\d+(GB|TB|MB|ML|L|KG|G|W|MAH|HZ|P|IN)$/i;
    /* a code that names a component is not a model: collapsing on one of these merged five
       different Vivobooks into a card called X1504MA and a Latitude 3450 with a 5440 on
       «1335U». The real product code is the whole hyphenated SKU, X1504MA-BQ853W. */
    const SPECW = /^(i[3579]|ryzen|coreultra|core|ultra|snapdragon|celeron|pentium|athlon|gtx|rtx|rx|radeon|arc|iris|uhd|fhd|qhd|oled|qled|lcd|ips|touch|5g|4g|lte|wifi|bluetooth|x360|yoga|ideapad|thinkpad|vivobook|pavilion|envy|latitude|inspiron|macbook|galaxy|redmi|pro|plus|max|air|se|gen)$/;
    const modelKey = t => {
      /* 1. a hyphenated code is the SKU: X1504MA-BQ853W, SM-A155F, i5-1335U */
      const skus = t.match(/\b[A-Za-z]{1,6}\d{2,}[A-Za-z0-9]*[-\u2013][A-Za-z0-9]{2,}\b/g) || [];
      for (const s of skus) {
        const parts = s.split(/[-\u2013]/);
        const head = parts[0].toLowerCase();
        /* a CPU part number wears a hyphen too: i5-1335U, i7-10310U */
        if (/^i[3579]$/.test(head)) continue;
        if (parts.every(p => p.length >= 2 && !SPECW.test(p.toLowerCase()))) return 'sku:' + s.toUpperCase();
      }
      /* 2. one token, minus units, families and part numbers */
      const cand = t.match(/\b[A-Za-z]{1,5}\d{2,}[A-Za-z0-9]{1,10}\b|\b\d{2,}[A-Za-z]{1,6}[A-Za-z0-9]{0,10}\b/g) || [];
      for (const x of cand) {
        const lx = x.toLowerCase();
        if (UNIT.test(x) || SPECW.test(lx)) continue;
        if (/^i[3579]/.test(lx)) continue;          /* i5, i7-… */
        if (/^(gtx|rtx|rx)\d/.test(lx)) continue;   /* a graphics card */
        if (/^\d{2,}[a-z]$/.test(lx)) continue;     /* 1335U, 10310U: a CPU suffix, not a model */
        if (/^\d{3,}[a-z]\d{0,2}$/.test(lx)) continue; /* 1135G7, 1255U: an Intel part number */
        return 'm:' + x.toUpperCase();
      }
      return null;
    };
    const normT = t => String(t || '').toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim().replace(/\s+/g, ' ');
    const nearSame = (a, b) => {
      if (a === b) return true;
      const A = new Set(a.split(' ')), B = new Set(b.split(' '));
      let inter = 0;
      A.forEach(w => { if (B.has(w)) inter++; });
      return inter / (Math.max(A.size, B.size) || 1) >= 0.95;
    };
    const mm = modelKey(title);
    /* the store and the price belong in the key: two shops selling the same model at
       35,999 and 43,799 are two offers, and collapsing them hid the cheaper one */
    /* the shop is not part of the key: the same product listed by two shops is one card.
       the price stays in it, so the same product at a different price still shows: that
       difference is the whole point, it says which shop is cheaper */
    /* two shops often list the same product under a title that only differs in a trailing
       colour or size («… sneakers» / «… sneakers - brown»), so without a model code the key
       is the first seven words of the title, not the whole of it. the price stays in the key */
    /* one card per product, at the cheapest shop: the price used to sit in the key, so the same
       product at 1,299 in one shop and 1,225 in another was two cards and the list could show
       the dearer one first. The key is the model code when the title carries one, else the whole
       title; the card keeps the cheapest row and remembers the others for the product sheet */
    /* a title of one or two words and no model code names a kind of thing, not a product: «hoodie»
       at 895, 975, 1,195 and 1,295 are four products, and 76 Avenue rows drew 24 cards while the
       counter promised 76. Such a row only merges with a row of the same shop, the same product
       link (all of it: the part that carries a size or a model stays) and the same selling price. */
    const k = mm || ((title.split(' ').length < 3)
      ? ('s:' + (it.s || '') + '|' + (it.u || it.id || '') + '|' + Math.round(it.p || 0) + '|' + title)
      : ('t:' + title));
    const prev = seen[k];
    if (!prev) { seen[k] = { row: it, offers: [it], t: normT(title) }; out.push(k); continue; }
    /* two rows that carry the same code are not always the same product: a 32,800 Vivobook and a
       43,899 one are two machines. Below the bar a merge is only allowed when the cleaned names
       are all but identical, so an unsure merge never hides a product. */
    const hi = Math.max(prev.row.p || 0, it.p || 0), lo = Math.min(prev.row.p || 0, it.p || 0);
    if (lo > 0 && hi > lo * 1.25 && !nearSame(prev.t, normT(title))) {
      const k2 = k + '|' + Math.round(it.p || 0);
      const p2 = seen[k2];
      if (!p2) { seen[k2] = { row: it, offers: [it], t: normT(title) }; out.push(k2); continue; }
      p2.offers.push(it);
      if ((it.p || 0) < (p2.row.p || 0)) p2.row = it;
      continue;
    }
    prev.offers.push(it);
    if ((it.p || 0) < (prev.row.p || 0)) prev.row = it;
  }
  return out.map(k => {
    const g = seen[k];
    if (g.offers.length > 1 && !(g.row.m && g.row.m.length)) {
      g.row = Object.assign({}, g.row);
      g.row.m = g.offers.slice().sort((x, y) => (x.p || 0) - (y.p || 0))
        .map(o => ({ id: o.id, sn: o.sn, s: o.s, p: o.p, u: o.u }));
    }
    return g.row;
  });
}
/* the brand the user named comes first; say where the rest stops being it */
let EAGER_LEFT = 6;   /* the first six cards of a render load eagerly, the rest stay lazy */
/* Main 21:30 17/12: the 20px placeholder cost 139 extra requests on a phone line. It is worth a
   request only where the reader is looking: the first twelve cards of a render carry it, the
   rest keep the plain grey they had. */
let LQIP_LEFT = 2;   /* Main 05:55 19/12: a 20px preview is still a request. Six eager pictures plus
                        two previews is the first screen; the rest hold their grey until they are
                        within 300px, then load the real one. */
function cardsHTML(vis){
  EAGER_LEFT = 6;
  LQIP_LEFT = 12;
  /* every home row carries its old price from the feed, so the badge there is a claim we can
     back: the grid shows the discount again instead of the bare price */
  hideBadge = false;
  let _r;
  /* the switch from devices to covers is said out loud: without the line the grid looks like
     it lost its mind halfway down */
  if (accBoundary > 0 && accBoundary < vis.length) {
    _r = _cardsHTML(vis.slice(0, accBoundary)) + accSepHTML() + _cardsHTML(vis.slice(accBoundary));
  } else {
    _r = _cardsHTML(vis);
  }
  hideBadge = false;
  return _r;
}
/* the accessories block: one shelf under the results, its own count, never inside the grid */
let accShown = 12;
/* Main 07:15 19/12: render() runs many times while a search fills in, and this painted the
   shelf on every pass — it entered the page and left it again (measured: accsec 0→745→0, one of
   the two remaining layout shifts on «ايفون»). It now paints only when the list it would draw is
   different from what is already on the screen. */
let accKey = '';
function paintAccSec(){
  /* the commission shelf follows the same rule as the accessory shelf: home only, and only once
     it has something to show */
  try {
    const js = document.getElementById('jumiashelf');
    if (js && js.dataset.ready === '1') js.hidden = !!query;
  } catch (e) {}
  const sec = document.getElementById('accsec'), sg = document.getElementById('accgrid');
  if (!sec || !sg) return;
  /* Main 07:19 19/12: the accessory shelf is a home-screen shelf. During a search it entered the
     page and left it again as ACC_LIST filled in (measured 0→745→0, the 0.48 run), so it is not
     drawn in a search at all — same rule as the two chips above the grid. */
  const list = (!query && !sortSet) ? ACC_LIST : [];
  const want = !list.length;
  if (sec.hidden !== want) sec.hidden = want;
  if (!list.length) { if (sg.innerHTML) sg.innerHTML = ''; accShown = 12; accKey = ''; return; }
  const key = list.length + ':' + accShown + ':' + list.slice(0, accShown).map(x => x.id).join(',');
  if (key === accKey) return;
  accKey = key;
  const c = document.getElementById('acccount');
  if (c) c.textContent = ar(list.length) + ' إكسسوار وأغطية';
  sg.innerHTML = list.slice(0, accShown).map(cardHTML).join('');
  const mw = document.getElementById('accmorewrap');
  if (mw) mw.hidden = list.length <= accShown;
  revealImgs(sg, 4);
}
function accSepHTML(){
  return '<div class="sep accsep" style="grid-column:1/-1;display:flex;align-items:center;gap:8px;margin:16px 2px 4px;font-size:11.5px;color:#9aa3ad;direction:rtl">' +
    '<span style="flex:1;height:1px;background:#2a3038"></span>' +
    '<span>إكسسوارات وأغطية</span>' +
    '<span style="flex:1;height:1px;background:#2a3038"></span></div>';
}
function _cardsHTML(vis){
  if (!query || sortSet || !engineExactSet || !engineExactN) return vis.map(cardHTML).join('');
  const out = []; let put = 0, seen = 0;
  for (let i = 0; i < vis.length; i++) {
    if (!put && seen && !engineExactSet[vis[i].id]) { out.push(dividerHTML()); put = 1; }
    if (engineExactSet[vis[i].id]) seen++;
    out.push(cardHTML(vis[i]));
  }
  return out.join('');
}
function dividerHTML(){
  return '<div class="sep" style="grid-column:1/-1;display:flex;align-items:center;gap:8px;margin:16px 2px 4px;font-size:11.5px;color:#9aa3ad;direction:rtl">' +
    '<span style="flex:1;height:1px;background:#2a3038"></span>' +
    '<span>' + ar(engineExactN) + ' كارت مطابق لـ«' + query + '» · الباقي مش مطابق</span>' +
    '<span style="flex:1;height:1px;background:#2a3038"></span></div>';
}
function storeName(id){
  /* STORES is only the twenty-four shops in the strip: asking it for any other id answered with
     the raw id, so the filter chip read «بتشوف نتايج furviv بس» instead of the shop's name */
  const st = STORE_BY_ID[id] || STORES.find(x => x.id === id);
  return (st && (st.sn || st.n)) || id;
}
/* a filter the user cannot see is the worst kind: whatever put it there (a tap, an old
   saved preference, a link), say it in words and give a way out of it */
function paintStoreChip(){
  const el = document.getElementById('storechip'); if (!el) return;
  const on = activeStore !== 'all';
  /* Main 08:52 19/12: an old store link («kenzae», «hyperone-0») names a shop id the catalogue
     no longer uses; the alias map turns it into the current id. */
  try {
    const al = (window.STORE_ALIAS || STORE_ALIAS || {});
    if (activeStore !== 'all' && al && al[activeStore]) activeStore = al[activeStore];
  } catch (e) {}
  if (el.hidden !== !on) el.hidden = !on;   /* a write on every render is a write the reader pays for */
  if (!on) return;
  const sub = document.getElementById('storechipsub');
  if (sub) sub.innerHTML = 'بتشوف نتايج <b>' + storeName(activeStore) + '</b> بس' + (query ? ' في «' + query + '»' : '');
  const vi = document.getElementById('storechipvisit');
  if (vi) {
    const u = (STORE_BY_ID[activeStore] || {}).u || '';
    if (u) { vi.href = u; vi.hidden = false; } else { vi.removeAttribute('href'); vi.hidden = true; }
  }
}
function clearStoreFilter(){
  activeStore = 'all'; shown = 40;
  try { localStorage.removeItem('laqta.store'); } catch (e) {}
  paintStores(); syncUrl(); renderAll();
}
/* picking a section is an explicit choice of section, not of shop: a store filter saved from
   an older visit must not empty the section the user just asked for */
function dropStoreOnBrowse(){
  if (query || activeStore === 'all') return;
  activeStore = 'all'; shown = 40;
  try { localStorage.removeItem('laqta.store'); } catch (e) {}
  paintStores();
  noteStoreDropped();
}
/* a filter that disappears by itself has to say so once, or the results look like they
   changed on their own */
function noteStoreDropped(){ noteLine('شيلنا فلتر المتجر — بتشوف القسم كله'); }
/* chunks/p - id -> row for cold product links.
 *
 * Path:  chunks/p/<first 3 chars of the id>.bin
 *        chunks/p/<first 4 chars>.bin      when that 3-char prefix is listed in split.json
 *        chunks/p/split.json               {"split":["sh0","wo1",...]}
 *
 * Fetch split.json once (350 B), then for an id:
 *   var p = id.slice(0,3);
 *   if (split.has(p)) p = id.slice(0,4);
 *   var row = await lqIdRow(p, id);      // one small file, ~370 B typically, 7 KB at worst
 *
 * File format, little endian, no header:
 *   varint n                        how many ids the file holds
 *   n entries, ascending by id:
 *     u8  cp|len                    high nibble: characters shared with the previous id's tail
 *                                   low nibble:  characters that follow
 *     ..  bytes                     those characters (UTF-8, ascii here)
 *     ..  varint                    zigzag of this row's distance from the previous row
 *   The file name's prefix is not stored: the reader puts it back.
 */
var LQ_ID = { split: null, cache: Object.create(null) };

function lqIdSplit(base){
  if (!LQ_ID.split) LQ_ID.split = fetch(base + '/split.json').then(function(r){ return r.json(); })
    .then(function(o){ return new Set((o && o.split) || []); })
    .catch(function(){ return new Set(); });
  return LQ_ID.split;
}

function lqIdParse(buf, prefix){
  var dv = new Uint8Array(buf), i = 0, x, z = 0, sh = 0;
  do { x = dv[i++]; z |= (x & 0x7f) << sh; sh += 7; } while (x & 0x80);
  var n = z, out = Object.create(null), prev = '', row = 0;
  for (var k = 0; k < n; k++) {
    var h = dv[i++], cp = h >> 4, ln = h & 15, rest = '';
    for (var j = 0; j < ln; j++) rest += String.fromCharCode(dv[i + j]);
    i += ln;
    var tail = prev.slice(0, cp) + rest;
    z = 0; sh = 0;
    do { x = dv[i++]; z |= (x & 0x7f) << sh; sh += 7; } while (x & 0x80);
    row += (z & 1) ? -((z + 1) >> 1) : (z >> 1);
    out[prefix + tail] = row;
    prev = tail;
  }
  return out;
}

function lqIdRow(base, id){
  return lqIdSplit(base).then(function(split){
    var p = id.slice(0, 3);
    if (split.has(p)) p = id.slice(0, 4);
    if (LQ_ID.cache[p]) return LQ_ID.cache[p][id];
    return fetch(base + '/' + p + '.bin').then(function(r){
      if (!r.ok) return null;
      return r.arrayBuffer();
    }).then(function(ab){
      if (!ab) return null;
      LQ_ID.cache[p] = lqIdParse(ab, p);
      return LQ_ID.cache[p][id];
    });
  });
}
/* usage on a cold link:
   var id = new URLSearchParams(location.search).get('p');
   if (id) lqIdRow('../chunks/p', id).then(function(row){
     if (row === null || row === undefined) return;         // unknown id
     LQ.deal(row);                                          // the existing renderer, by row
   });
*/


/* ---- a cold product link ----
   the id map says which row an id sits on. The row's 12-byte record in rows.bin says which
   store, which card page and which position, so the page reads 12 bytes with a Range request
   and then one card page (~2-12 KB). Normal browsing never touches either file. */
function lqColdCard(id){
  if (!window.LQ || !LQ.deal) return Promise.resolve(null);
  return lqIdRow('chunks/p', id).then(function (row) {
    if (row === null || row === undefined) return null;
    var off = 12 * row;
    return fetch('chunks/mp/rows.bin', { headers: { Range: 'bytes=' + off + '-' + (off + 11) } })
      .then(function (r) {
        /* a server that ignores Range answers 200 with the whole file, and reading it would take
           row 0 as this row and hang another product's link on the card. no 206, no link. */
        if (!r || r.status !== 206) return null;
        return r.arrayBuffer();
      })
      .then(function (ab) {
        if (!ab || ab.byteLength !== 12) return null;
        var d = new DataView(ab);
        var store = d.getUint16(1, true), price = d.getUint32(5, true);
        var page = d.getUint16(9, true), pos = d.getUint8(11);
        return fetch('chunks/mp/pmap.json').then(function (r) { return r.ok ? r.json() : null; })
        .then(function (pm) {
        var st = (pm && pm.stores) || [], hs = (pm && pm.hosts) || [], nm = st[store] || '', host = hs[store] || '';
        if (!nm) return null;
        return fetch('chunks/mp/cp/cp-' + nm + '-' + page + '.json')
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (recs) {
            var rec = recs && recs[pos];
            if (typeof rec === 'string') { try { rec = JSON.parse(rec); } catch (e) { rec = null; } }
            /* the card page is only trusted for the id that was asked for: a record that answers a
               different id would put another product's link on this card */
            if (!rec || !rec.id || rec.id !== id) return null;
            /* Main 14:17 19/12: a shared `?p=` link is the surface the reader meets first, and it
               showed a price with no «آخر تحقق» and no seller while the same product opened from a
               card showed both: this path rebuilt the card from the card page and dropped `v` and
               `sl`. The card page carries them now, so they ride along. */
            return toCard({ id: rec.id, t: rec.t || '', p: price / 100, o: rec.o || null,
                            img: rec.m || '', s: nm, v: rec.v || '',
                            sl: rec.sl || '', sls: rec.sls || '',
                            u: rec.u ? 'https://' + (rec.h || host) + rec.u : '' });
          });
        });
      });
  }).catch(function () { return null; });
}

function noteLine(txt){
  try {
    const n = document.createElement('div');
    n.textContent = txt;
    n.setAttribute('style', 'position:fixed;left:12px;right:12px;bottom:76px;z-index:60;background:#1b2027;color:#f2efe6;border:1px solid #2a3038;border-radius:12px;padding:10px 14px;font:600 13px/1.4 system-ui,-apple-system,sans-serif;text-align:center;direction:rtl;opacity:0;transition:opacity .18s');
    document.body.appendChild(n);
    requestAnimationFrame(() => { n.style.opacity = '1'; });
    setTimeout(() => { n.style.opacity = '0'; setTimeout(() => n.remove(), 250); }, 3200);
  } catch (e) {}
}
/* ---- «جديد النهاردة» ---- */
/* the rows the pipeline first saw today. The chip's number comes from chunks/new.json, the cards
   from chunks/new-cards.json, both written by tools/gen_new_today.py: the shelf is drawn from
   that file, never from the engine, whose id table does not know the catalogue's ids. Every
   function here is on window because the catalogue block and inline handlers call them. */
function ndOn(){ return !!(window.__ND && window.__ND.on); }
function ndN(){ return (window.__ND && window.__ND.n) || 0; }
function ndCount(){ const d = window.__LQND; return (d && d.n) || 0; }
function newDayPaint(){
  const w = document.getElementById('newday'), b = document.getElementById('newdaybtn');
  if (!w || !b) return;
  const n = ndCount();
  w.hidden = !n || !!query;   /* a search screen has no «جديد النهاردة» chip */
  b.textContent = n ? ('جديد النهاردة ' + ar(n)) : 'جديد النهاردة';
  b.setAttribute('aria-pressed', ndOn() ? 'true' : 'false');
  b.classList.toggle('on', ndOn());
}
function setNewDay(on){
  const clear = () => { window.__ND = null; brItems = []; brSlots = []; brCursor = 0; brMissed = []; };
  if (!on || ndOn()) { clear(); newDayPaint(); renderAll(); return; }
  /* every other filter steps aside: the chip answers «what is new», not «what is new inside the
     last thing I tapped», and a second filter on top would make its number a guess */
  query = ''; activeCat = 'all'; activeStore = 'all';
  band = 'all'; bandLo = null; bandHi = null; bandPending = false;
  const n = ndCount();
  if (!n) { newDayPaint(); return; }   /* nothing new today: the chip is hidden, and a click on it opens nothing */
  const draw = (d) => {
    const items = ((d && d.items) || []).map(toCard);
    brItems = items; brSlots = []; brCursor = 0; brMissed = [];
    brTotal = items.length; shown = 40;
    window.__ND = { on: true, n: (d && d.n) || items.length, items: items };
    newDayPaint(); renderAll();
  };
  fetch(catV('chunks/new-cards.json'), {cache: 'default'})
    .then(r => r.ok ? r.json() : null)
    .then(draw)
    .catch(() => { window.__ND = { on: true, n: n, items: [] }; newDayPaint(); renderAll(); });
}
try {
  const ndb = document.getElementById('newdaybtn');
  if (ndb) ndb.addEventListener('click', () => setNewDay(!ndOn()));
  window.lqNewDayPaint = newDayPaint; window.lqSetNewDay = setNewDay;
} catch (e) {}
/* the count arrives with the catalogue: wait for it instead of depending on which block runs the
   fetch, and paint once — a chip that appears and then corrects itself is a moving number */
(function newDayWait(t){ if (t > 80) return; if (ndCount()) { try { newDayPaint(); } catch (e) {} return; } setTimeout(function () { newDayWait(t + 1); }, 250); })(0);
/* the clear button sits inside the search box, at the reading edge, and only exists while there is
   something to clear */
const QCLR = document.getElementById('qclear');
function paintClearBtn(){ try { if (QCLR) QCLR.hidden = !document.getElementById('q').value; } catch (e) {} }
if (QCLR) {
  QCLR.addEventListener('click', () => {
    const q0 = document.getElementById('q');
    q0.value = '';
    q0.dispatchEvent(new Event('input', { bubbles: true }));
    paintClearBtn();
    try { q0.blur(); } catch (e) {}
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) {}
  });
}
try { document.getElementById('q').addEventListener('input', paintClearBtn); } catch (e) {}
try { document.getElementById('twinchip').addEventListener('click', function () {
  /* Main 03:21 19/12: the first press is what starts the 319 KB fetch; the press that turns the
     filter on is the one that finds the index already in hand. */
  if (!TWINBITS) { try { loadTwinBits(true); } catch (e) {} return; }
  twinOnly = !twinOnly; shown = 40; paintTwinChip(); render();
}); } catch (e) {}
/* «يمكن تقصد»: البحث بيقف على شاشة فاضية لما الكلمة فيها غلطة كتابة (سامسونجج · تلفزون ·
   ايفوون · لابتب كلهم صفر نتيجة، مقيس على اللايف 23:34). الحل من غير أي ملف بيانات جديد:
   نجرّب نسخ قريبة من الكلمة — نشيل الحرف المكرر، نبدّل (ة/ه · ي/ى · أ/إ/آ→ا)، ونشيل حرف
   واحد — وأول نسخة ترجّع ٢٠ نتيجة أو أكتر تبقى الاقتراح. مفيش اقتراح إلا لما الأصل يبقى فاضي. */
const DYM_CACHE = { q: null, term: '' };
function dymVariants(q){
  const s = String(q || '').trim();
  if (!s) return [];
  /* one token at a time, and never a token with a digit in it: «لابتوب 1500» once suggested
     «لابتوب 1و500» — a number is not a misspelling */
  const toks = s.split(/\s+/);
  const out = [];
  const push = (arr) => { const v = arr.join(' ').trim(); if (v && v !== s) out.push(v); };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (!t || /[0-9\u0660-\u0669]/.test(t)) continue;
    const vs = [];
    const dd = t.replace(/(.)\1+/g, '$1'); if (dd !== t) vs.push(dd);
    const swaps = [['ة', 'ه'], ['ه', 'ة'], ['ى', 'ي'], ['ي', 'ى'], ['أ', 'ا'], ['إ', 'ا'], ['آ', 'ا']];
    for (const [a, b] of swaps) { if (t.indexOf(a) > -1) { const v = t.split(a).join(b); if (v !== t) vs.push(v); } }
    /* a missing letter is the other half of the same mistake: «لابتب» → «لابتوب» and «تلفزون» →
       «تلفزيون» are both one inserted letter, and deleting would answer «تلفون» instead */
    for (const ch of ['و', 'ي', 'ا', 'ه']) { for (let k = 1; k < t.length; k++) vs.push(t.slice(0, k) + ch + t.slice(k)); }
    if (t.length >= 4) for (let k = 0; k < t.length; k++) { const v = t.slice(0, k) + t.slice(k + 1); if (v.length >= 3) vs.push(v); }
    for (const v of vs) { const arr = toks.slice(); arr[i] = v; push(arr); }
  }
  const seen = new Set([s]);
  return out.filter(x => { if (seen.has(x)) return false; seen.add(x); return true; });
}
function dymFind(q){
  if (DYM_CACHE.q === q) return DYM_CACHE.term;
  let best = '', pending = false;
  const storeArg = activeStore === 'all' ? '' : activeStore;
  /* engQ() writes engBoundKind as a side effect. Calling it here without putting it back left
     «لابتوب 1500» with no price-cap escape («شوف … من غير السعر»), and the publish gate caught it */
  const savedBoundKind = engBoundKind;
  /* the engine answers null while the index is still loading: that is «مش عارف»، not «صفر» —
     caching it as zero hid the suggestion on every cold search */
  const mode = forceMode !== null ? forceMode : (SORTMODE[sortKey] || '');
  let bestN = 0;
  for (const v of dymVariants(q)) {
    let r = null;
    try { r = LQ.search(engQ(v), mode, storeArg); } catch (e) { r = null; }
    if (r === null) { pending = true; continue; }
    /* the widest answer wins, not the first: «تلفزون» is one letter from both «تلفون» and
       «تلفزيون», and the one the catalogue actually uses is the better guess */
    if (r.length >= 20 && r.length > bestN) { best = v; bestN = r.length; }
  }
  /* a pass that ran while the index was still loading saw null for some variants: keep the
     answer it has, but do not cache it — the next pass gets the widest word («تلفزون» gave
     «تلفون» on the cold pass and «تلفزيون» once the index was ready) */
  try { engBoundKind = savedBoundKind; } catch (e) {}
  if (pending) return best;
  DYM_CACHE.q = q; DYM_CACHE.term = best;
  return best;
}
let DYM_TRIES = 0;
function paintDym(){
  const el = document.getElementById('dym');
  if (!el) return;
  /* a query with a number in it is a price or a size, and its empty screen already offers the
     way out («شوف ١٢٧١ لابتوب من غير السعر»). Spelling advice there is noise */
  const numeric = /[0-9\u0660-\u0669]/.test(query || '');
  const empty = query && !numeric && !engineBusy && engineTotal === 0 && !document.querySelector('#grid .card');
  if (!empty) { el.hidden = true; el.textContent = ''; DYM_TRIES = 0; return; }
  const term = dymFind(query);
  if (!term) {
    el.hidden = true; el.textContent = '';
    /* the index answers null while it is still loading, and a search that already came back
       empty never renders again — so ask again in a moment instead of waiting for a render
       that will not happen */
    if (DYM_CACHE.q !== query && DYM_TRIES < 20) { DYM_TRIES++; setTimeout(() => { try { paintDym(); } catch (e) {} }, 400); }
    return;
  }
  el.hidden = false;
  el.innerHTML = 'يمكن تقصد: <b>' + escH(term) + '</b>';
  el.setAttribute('data-q', term);
  if (DYM_CACHE.q !== query && DYM_TRIES < 20) { DYM_TRIES++; setTimeout(() => { try { paintDym(); } catch (e) {} }, 400); }
  else DYM_TRIES = 0;
}
/* paint the suggestion after every draw, and let a tap run the corrected search */
const _renderBase = render, _renderAllBase = renderAll;
render = function(){ const r = _renderBase.apply(this, arguments); try { paintDym(); } catch (e) {} return r; };
renderAll = function(){ const r = _renderAllBase.apply(this, arguments); try { paintDym(); } catch (e) {} return r; };
try {
  document.getElementById('dym').addEventListener('click', function(){
    const v = this.getAttribute('data-q'); if (!v) return;
    const inp = document.getElementById('q'); if (!inp) return;
    inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true }));
    try { inp.blur(); } catch (e) {}
  });
} catch (e) {}
/* «متوفر في أكتر من متجر»: twins/idx.bin is 319,668 bytes — 79,917 sorted 32-bit FNV-1a hashes,
   4 bytes each — and sorted hashes do not compress, so it is ~305 KB over the wire. The 70 KB this
   comment used to claim was the first version: one bit per catalogue slot, replaced when LQ.slotOf's
   numbering turned out not to match the order the index was built in.
   Main 03:21 19/12: it is fetched on the first press of the chip, not for every visitor. The chip
   is on screen from the first paint and says what it is doing: «بنجهّز الفلتر…» while the file is
   in flight (the spinner is the progress signal — the «…» was dropped, it sat oddly in RTL),
   «مش متاح دلوقتي» if the fetch failed (the next press tries again). */
let twinOnly = false, TWINBITS = null, TWINTOTAL = 0;
let twinState = 'idle';  /* idle | loading | ready | err */
/* the index is sorted FNV-1a hashes of the ids that have a twin. The first version was one bit
   per catalogue slot, and LQ.slotOf's numbering is not the order the index was built in
   (496,769 rows against 562,680 lines), so the filter kept random products — a number that went
   down while the rows were wrong. A hash of the id needs no shared order. */
function twinH32(s){ let h = 0x811c9dc5 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
function twinHas(id){
  if (!TWINBITS) return false;
  const x = twinH32(String(id == null ? '' : id));
  let lo = 0, hi = TWINBITS.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (TWINBITS[m] === x) return true; if (TWINBITS[m] < x) lo = m + 1; else hi = m - 1; }
  return false;
}
function paintTwinChip(){
  const b = document.getElementById('twinchip');
  if (!b) return;
  /* Main 03:21 19/12: the chip no longer hides while the index is missing — the press on it is the
     only way the fetch starts, so hiding it would leave the filter with no door. */
  b.hidden = false;
  b.classList.toggle('on', !!twinOnly);
  b.classList.toggle('busy', twinState === 'loading');
  b.setAttribute('aria-busy', twinState === 'loading' ? 'true' : 'false');
  if (twinState === 'err') { b.textContent = 'مش متاح دلوقتي'; return; }
  if (twinState === 'loading') { b.textContent = 'بنجهّز الفلتر'; return; }
  b.textContent = twinOnly ? 'متوفر في أكتر من متجر · شغّال' : 'متوفر في أكتر من متجر';
}
function loadTwinBits(wantOn){
  if (TWINBITS) {
    twinState = 'ready';
    if (wantOn && !twinOnly) { twinOnly = true; shown = 40; try { render(); } catch (e) {} }
    paintTwinChip(); return;
  }
  if (twinState === 'loading') return;
  twinState = 'loading'; paintTwinChip();
  const v = PAGEV ? ('?v=' + PAGEV) : '';
  fetch('twins/idx.bin' + v).then(r => (r && r.ok) ? r.arrayBuffer() : null).then(buf => {
    if (!buf) { twinState = 'err'; paintTwinChip(); return; }
    TWINBITS = new Uint32Array(buf);
    /* one entry per twin id, so the file itself carries the total: no second request, and no
       window where the filter is on while the denominator is still unknown */
    TWINTOTAL = TWINBITS.length;
    twinState = 'ready';
    if (wantOn) { twinOnly = true; shown = 40; }
    paintTwinChip();
    /* the counter is written from several places, some of them straight to textContent: watch the
       element instead of chasing every writer, so «من 79,917» holds whichever branch painted it */
    try {
      const gcEl = document.getElementById('gridcount');
      if (gcEl && !window.__lqTwinObs) {
        const fix = function () {
          if (!twinOnly || !TWINTOTAL) return;
          const t = gcEl.textContent || '';
          /* Main 17:31: inside a section this wrote the catalogue's twin total under a section
             line — «معروض 9 من 79,917 في القسم», a list the reader is not looking at. The section's
             own twin count is not on the page, so inside a section the denominator is dropped
             instead of borrowed; outside one the twin total is exactly what the filter shows. */
          const next = (activeCat === 'all')
            ? t.replace(/ من [0-9,\u0660-\u0669]+/, ' من ' + money(TWINTOTAL))
            : t.replace(/ من [0-9,\u0660-\u0669]+/, '');
          /* writing the same string still replaces the text node, which fires this observer
             again: the first version looped for ever and froze the page on the chip's click */
          if (next !== t) gcEl.textContent = next;
        };
        window.__lqTwinObs = new MutationObserver(fix);
        window.__lqTwinObs.observe(gcEl, { childList: true, characterData: true, subtree: true });
      }
    } catch (e) {}
    if (twinOnly) render();
  }).catch(() => { twinState = 'err'; paintTwinChip(); });
}
try { window.__lqLoadTwinBits = loadTwinBits; window.__lqPaintTwinChip = paintTwinChip; } catch (e) {}
function render(){
  /* a search result starts under the header: the tools banner and the «أرخص الأقسام» block are
     home furniture, and on a 384px screen they pushed the results and the empty message down */
  try {
    const _fit = document.getElementById('fitopen');
    if (_fit) _fit.hidden = !!query || view === 'cheap';
    const _bp = document.getElementById('bestpages');
    if (_bp) _bp.hidden = !!query;
  } catch (e) {}
  paintStoreChip();
  let list;
  /* any other filter switch ends the shelf: the chip and the counter describe one thing */
  if (ndOn() && (query || activeCat !== 'all' || activeStore !== 'all')) { window.__ND = null; newDayPaint(); }
  if (query) {
    if (engineQ !== query) runEngine(query);
    const f = engineItems.filter(it => (activeCat === 'all' || it.c === activeCat) && (activeStore === 'all' || it.s === activeStore));
    list = sortSet ? applySort(f) : f;
  } else if (ndOn()) {
    /* today's cards are already in memory: the shelf sorts them like any other list */
    list = applySort((window.__ND.items || []).slice());
  } else if (activeCat !== 'all' || activeStore !== 'all') {
    const key = activeCat + '|' + activeStore + '|' + sortKey;
    if (brKey !== key) runBrowse();
    list = applySort(brItems.filter(it =>
      (activeCat === 'all' || it.c === activeCat) &&
      (activeStore === 'all' || it.s === activeStore)
    ));
    /* the shop's own rows are the source of truth: when the walk comes back with nothing while
       the store holds thousands (kenzz: 10,457 rows, no discounts), read the shop's slot list
       and draw it directly instead of telling the reader the shop is empty */
    if (!list.length && !brBusy && !query) {
      try {
        const sl = (window.LQ && LQ.store) ? (LQ.store(activeStore, '') || []) : [];
        if (sl.length) {
          brTotal = sl.length;
          if (brSlots.length !== sl.length) { brSlots = sl; brCursor = 0; brMissed = []; }
          if (!storeFallback[key]) {
            storeFallback[key] = 1;
            const first = sl.slice(0, 60);
            LQ.load(first, () => {
              const got = [];
              for (let i = 0; i < first.length; i++) { const d = LQ.deal(first[i]); if (d) got.push(toCard(d)); }
              if (got.length) { brItems = got; render(); }
            });
          }
        }
      } catch (e) {}
    }
    try { window.__lqStoreDebug = { key, brKey, store: activeStore, items: brItems.length, slots: brSlots.length, total: brTotal, busy: brBusy, list: list.length, firstS: brItems[0] && brItems[0].s }; } catch (e) {}
  } else {
    list = applySort(DATA.items.filter(it => true));
    /* the home grid reads its own prices: the grocery bands (حتى 50 · 50–150) belong to food */
    /* the chips need a price spread: the first feed page is 40 cards, and its quintiles can
       collapse to one edge. Read the cheap list too, which carries every section's floor. */
    if (!query) { try { setBandsFromPrices((DATA.items || []).map(x => x.p).concat((CHEAP.items || []).map(x => x.p))); } catch (e) {} }
  }
  list = dedupe(list);
  /* the «عليه خصم بس» chip filters every view, searches included: a sort must never be the
     thing that hides a product, so the only filter is the one the reader can see and switch off */
  if (discOnly) list = list.filter(it => saveOf(it) > 0);
  /* the same shape as «عليه خصم بس»: a visible chip the reader can switch off */
  if (twinOnly) list = list.filter(it => twinHas(it.id));
  /* Main 14:48 18/12: «نزل سعره» — our own record says the price really came down, so the
     chip works on a first visit with nothing stored in the browser. */
  if (dropOnly) list = list.filter(it => STATS && STATS[it.id] >= 5);
  /* the chips must describe the section the user opened, not the home screen's prices: they were
     drawn from DATA.items (the home feed) and stayed there after a section browse */
  try {
    const vk = activeCat + '|' + activeStore + '|' + (query || '');
    /* only once the grid holds enough prices to describe the section: an empty list on the
       first frame used to consume the key, and the chips stayed the home screen's for good */
    if (vk !== window.__bandKey) {
      /* the section's edges arrive with the manifest, so they are ready before a single card is
         loaded: waiting for forty cards (and for no chip to be lit) left رياضة wearing أزياء's
         chips — 100/200/300/550 — and every tap inside them came back empty */
      if (activeCat !== 'all' && setBandsFromEdges(activeCat)) window.__bandKey = vk;
      else if (!query && bandLo === null && bandHi === null && list.length >= 40) {
        window.__bandKey = vk;
        setBandsFromPrices(list.map(x => x.p));
      }
    }
  } catch (e) {}
  /* the «من/إلى» hint names the market in front of the user before he types a number:
     «من 199 لـ 59,999» tells him where the prices live, a blank box tells him nothing */
  try {
    let lo = Infinity, hi = 0;
    for (const it of list) { const v = +it.p; if (v > 0) { if (v < lo) lo = v; if (v > hi) hi = v; } }
    if (isFinite(lo) && hi > 0) { window.__lqMin = lo; window.__lqMax = hi; } else { window.__lqMin = null; window.__lqMax = null; }
    paintRangeLabel();
  } catch (e) {}
  /* a chosen price chip is a filter like any other: it narrows every view, and it stays lit */
  if ((bandLo !== null || bandHi !== null) && !bandPending) {
    list = list.filter(it => {
      const v = +it.p;
      return v >= (bandLo === null ? 0 : bandLo) && (bandHi === null || v < bandHi);
    });
  }
  if (!query && activeCat !== 'all' && activeStore === 'all') {
    /* the first three stay the biggest savings; after them the shops take turns */
    list = list.slice(0, 3).concat(interleaveByStore(list.slice(3)));
  }
  /* the range the user wrote filters every view: home, a section, a search result, «الأرخص» */
  if (rangeActive()) list = list.filter(it => inRange(it.p));
  listTotal = list.length;
  const ht = document.getElementById('hometitle');
  /* the heading has to name what the grid actually holds: a section browse is not «أقوى الخصومات» */
  if (ht) ht.textContent = query ? ('نتايج «' + query + '»' + (activeCat !== 'all' ? ' في ' + (CATNAME[activeCat] || 'القسم') : ''))
    : (activeCat !== 'all' ? (CATNAME[activeCat] || 'القسم')
      : (activeStore !== 'all' ? ('عند ' + storeName(activeStore))
        : (sortKey === 'cheap' ? 'الأرخص سعراً' : (sortKey === 'high' ? 'الأغلى سعراً'
          : (sortKey === 'save' ? 'أكبر توفير' : 'أقوى الخصومات')))));
  if (ht && ndOn()) ht.textContent = 'جديد النهاردة';
  /* the section share button only exists where there is a section to share: «أقوى الخصومات» and a
     search result are not a link anyone can be handed */
  const ssb = document.getElementById('secshare');
  if (ssb) ssb.hidden = !(activeCat !== 'all' && !query && !ndOn());
  const stSec = document.getElementById('sttop');
  /* a section page shows that section: the store strip lists every section's offers */
  if (stSec) {
    /* while STTOP is still empty the section keeps its reserved height; collapsing it first and
       filling it later is what moved the grid down under the reader */
    /* the strip is a block inside a section: it opens on the section the reader is in, and it
       hides when that section holds no offer at all rather than borrowing one from outside */
    if (STTOP.length) {
      const secHas = activeCat === 'all' || STTOP.some(x => x && x.c === activeCat);
      /* a running search hides the strip's content but keeps its reserved height: the space is
         what the rest of the page was laid out against, and collapsing it moved everything
         below by 0.37 of the viewport on every search */
      if (query && secHas) { stSec.hidden = false; stSec.classList.add('ghost'); }
      else { stSec.classList.remove('ghost'); stSec.hidden = !!query || !secHas; }
    }
  }
  /* the build tag lives in the console: a «v46» printed on the page reads as a bug to anyone
     who sees it, and it told the user nothing */
  if (window.console && console.info) console.info('laqta build', APPV);
  const cu = document.getElementById('catupd');
  if (cu) {
    const t = whenText(DATA.updated);
    cu.hidden = !t || !list.length;
    cu.textContent = t ? ('الكتالوج اتحدّث ' + t.replace(/^اتأكدنا /, '').replace(/^آخر تأكيد: /, '')) : '';
  }
  const emptyEl = document.getElementById('empty');
  /* Main 10:36 19/12: «النتايج هتظهر لوحدها» was a promise the page could not keep — when the
     engine never answered, the reader waited on it for ever. While it is preparing, say only
     that it is preparing; when it has given up, say so and give a way out. */
  if (query && engineBusy && engineGaveUp && !list.length) {
    grid.innerHTML = '';
    emptyEl.hidden = false;
    emptyEl.textContent = 'مش قادر أحمّل البحث، جرّب تحدّث الصفحة';
    document.getElementById('gridcount').textContent = 'مش قادر أحمّل البحث';
    const mw1 = document.getElementById('morewrap'); if (mw1) mw1.hidden = true;
    return;
  }
  if (query && engineBusy && !list.length) {
    grid.innerHTML = '';
    emptyEl.hidden = false;
    emptyEl.textContent = 'بنجهّز البحث…';
    document.getElementById('gridcount').textContent = 'بنجهّز البحث…';
    const mw0 = document.getElementById('morewrap'); if (mw0) mw0.hidden = true;
    return;
  }
  if (!query) { const pn = document.getElementById('plannote'); if (pn) { pn.hidden = true; pn.textContent = ''; } }
  /* a cold cache used to sit on an empty grid for ten seconds while the catalogue and the row
     table came down. first.json carries ready-made cards, so the first twenty are on screen
     from one 124 KB file and everything else fills in behind them */
  const BOOT_SHOWN = (!list.length && !query && (activeCat === 'all' ? BOOT_CARDS_CAT === 'all' : BOOT_CARDS_CAT === activeCat) && !rangeActive() && BOOT_CARDS.length) ? BOOT_CARDS : null;
  try { const hs = document.getElementById('homesec'); if (hs) hs.classList.toggle('q', !!query); } catch (e) {}
  const vis = BOOT_SHOWN ? BOOT_SHOWN : list.slice(0, shown);
  grid.innerHTML = cardsHTML(vis);
  /* the counter counts what is on the screen: a card the renderer drops is not "معروض" */
  /* the first screen's cards are not the answer: counting them made «عرض المزيد» think forty
     results were already drawn and refuse to load any (gate: «ايفون مازادش ولا كارت») */
  drawnCards = grid.querySelectorAll('.card:not(.sk):not(.lqfirst)').length;
  /* the line describes this grid, so it is corrected here rather than by the observer 120ms later */
  try { syncCountToGrid(); } catch (e) {}
  paintAccSec();
  const mw = document.getElementById('morewrap');
  /* the page holds only the slots it has loaded so far, so "more" has to compare the
     cards on screen with what the query can still give, not with what is loaded */
  if (mw) mw.hidden = query
    /* a section walks the whole answer, so its button lives until the slots run out: the 2000
       ceiling here hid it at 30 cards while the section's chip said 118 (Main 18:50) */
    ? (!vis.length || !(shown < engineItems.length
        || (engineLoaded < engineAll.length && (activeCat !== 'all' || engineLoaded < 2000))
        || (activeCat !== 'all' && catTotal() > drawnCards)))
    : (list.length <= shown && brCursor >= brSlots.length && !brMissed.length);
  /* the empty line has to name the cause: «بالاسم ده» on a screen where nothing was typed reads broken */
  /* the waiting cells belong to a search that is still running: once it has answered with
     nothing, they are eight empty boxes on a screen that has nothing to show */
  /* «zero cards on screen» closes the waiting state at once, busy or not: a section that holds
     none of the results would otherwise keep eight empty boxes for ever under «بنجهّز» */
  if (!list.length && grid.querySelector('.card.sk') && (!engineBusy || (Date.now() - engineStartTs) > 1500)) grid.innerHTML = '';
  if (!engineFailed && !list.length && activeStore !== 'all') {
    emptyEl.innerHTML = 'مفيش نتايج عند ' + (activeCat !== 'all' ? (storeName(activeStore) + ' في «' + (CATNAME[activeCat] || 'القسم') + '»') : 'المتجر ده')
      + '<div style="margin-top:10px"><button type="button" id="lqclearstore" style="background:#1b2027;color:#f2efe6;border:1px solid #2a3038;border-radius:10px;padding:9px 16px;font:600 13px system-ui">امسح الفلتر</button></div>';
    emptyEl.hidden = false;
    const cb = document.getElementById('lqclearstore');
    if (cb) cb.onclick = () => clearStoreFilter();
    grid.innerHTML = '';
    const gc0 = document.getElementById('gridcount');
    if (gc0) gc0.textContent = brBusy ? 'بنجهّز…' : ('معروض 0 نتيجة' + (activeCat !== 'all' ? ' في ' + (CATNAME[activeCat] || 'القسم') : ' عند ' + storeName(activeStore)));
    const mw0 = document.getElementById('morewrap'); if (mw0) mw0.hidden = true;
    return;
  }
  if (engineFailed) {
    emptyEl.innerHTML = 'مش عارف أحسب النتايج دلوقتي — جرّب تاني<div style="margin-top:10px"><button type="button" id="lqretry" style="background:#1b2027;color:#f2efe6;border:1px solid #2a3038;border-radius:10px;padding:9px 16px;font:600 13px system-ui">جرّب تاني</button></div>';
    emptyEl.hidden = list.length > 0 || !!BOOT_SHOWN;
    const rb = document.getElementById('lqretry');
    if (rb) rb.onclick = () => { engineFailed = false; brKey = ''; engineQ = ''; engineTries = 0; renderAll(); };
  } else {
  /* «مفيش نتايج» tells the user the product does not exist. Showing it while the search is
     still running made people close the app, so until the search has settled and come back
     empty the screen says it is still working */
  /* the default state before any data has arrived is «بيحمّل», never «مفيش نتايج»: on a slow
     network the old code told the user there was nothing for the whole first load */
  /* with a range on, an empty grid is the answer the user asked for, not a screen that is
     still loading: keeping the skeleton up told him the filter did nothing */
  const rangeKnown = rangeActive() && (DATA.items.length || brItems.length || engineItems.length);
  const stillWorking = !BOOT_SHOWN && !list.length && !rangeKnown && (query
    ? (!secEmpty && !engineGaveUp && (engineBusy || (engineLoaded < engineAll.length && engineLoaded < 2000)))
    /* a band chip tapped before the section finished loading left the grid empty with
       «مفيش حاجة» and «معروض 0 من 564» while the walk was still running: the pending flag
       has to count as work in progress, or the first tap on a cold section reads as empty */
    : (brBusy || bandBusy || bandPending || !brKey));
  if (stillWorking) {
    /* the line explains the wait and the skeleton fills the screen: an empty grid for forty
       seconds on a cold browser is what made the app look dead */
    emptyEl.textContent = query ? searchProgress() : 'بنجهّز القسم…'; emptyEl.hidden = false;
    /* eight waiting cells under «معروض 0 نتيجة» are a screen that lies: with a section chosen and
       nothing in it yet, say what is happening and leave the boxes out */
    const skOk = !(query && activeCat !== 'all' && !list.length);
    if (skOk && !grid.querySelector('.card.sk') && !grid.querySelector('.card[data-id]')) grid.innerHTML = skelHTML(8);
    else if (!skOk && grid.querySelector('.card.sk')) grid.innerHTML = '';
  }
  else {
  /* an empty screen owes the reader a way out: the words that were searched, the words one at a
     time when the query had more than one, and the way back to the offers. «مفيش نتايج بالاسم ده»
     named neither the name nor the next step. */
  const emptyQuery = () => {
    const qq = String(query || '').trim();
    const toks = qq.split(/\s+/).filter((t) => t.length > 1).slice(0, 3);
    const chips = toks.length > 1
      ? '<div class="emptytry">جرّب كلمة واحدة: ' + toks.map((t) => '<button type="button" class="etok" data-tok="' + escH(t) + '">' + escH(t) + '</button>').join('') + '</div>'
      : '';
    return 'مفيش نتايج لـ«' + escH(qq) + '»' + chips +
      '<div class="emptyact"><button type="button" class="ebtn" id="lqhome">شوف أقوى الخصومات</button></div>';
  };
  const alt = (query && !rangeActive() && activeStore === 'all' && activeCat === 'all') ? capAlt(query) : null;
  if (alt) {
    /* a link that is only a colour reads as part of the sentence, and an Arabic underline lands
       through the middle of the words: this is a button, and it says what it does */
    emptyEl.innerHTML = 'مفيش ' + escH(alt.q) + ' في النطاق ده' +
      '<div style="margin-top:10px"><button type="button" id="lqnocap" style="background:#1b2027;color:#f2efe6;border:0;border-radius:10px;padding:9px 16px;font:600 13px system-ui;cursor:pointer">' +
      'شوف ' + money(alt.n) + ' ' + escH(alt.q) + ' من غير السعر</button></div>';
    const a = document.getElementById('lqnocap');
    if (a) a.onclick = function (ev) {
      ev.preventDefault();
      const inp = document.getElementById('q');
      if (inp) { inp.value = alt.q; inp.dispatchEvent(new Event('input', { bubbles: true })); }
    };
  } else {
  /* a chip band is a range too: an empty screen under «حتى 100» has to say the range, not
     the store it happened to be in */
  const emptyTxt = (rangeActive() || bandLo !== null || bandHi !== null)
    ? ('مفيش حاجة في المدى ده · جرّب مدى أوسع')
    : activeStore !== 'all'
    ? (brBusy
      ? ('بنجيب عروض ' + storeName(activeStore) + '…')
      : (activeCat !== 'all'
        ? ('مفيش نتايج عند ' + storeName(activeStore) + ' في «' + (CATNAME[activeCat] || 'القسم') + '»')
        : 'مفيش نتايج عند المتجر ده'))
    : (query ? (activeCat !== 'all'
      ? (secEmpty ? ('مفيش نتايج في ' + (CATNAME[activeCat] || 'القسم') + ' للبحث ده' +
         '<div style="margin-top:10px"><button type="button" id="lqallsec" style="background:#1b2027;color:#f2efe6;border:0;border-radius:10px;padding:9px 16px;font:600 13px system-ui;cursor:pointer">شوف في الكل</button></div>')
        /* the chip has a number: the answer does hold rows here, so the screen says what is drawn
           and what the answer holds instead of claiming there is nothing */
        : ('معروض 0 نتيجة في ' + (CATNAME[activeCat] || 'القسم') + catDenom()))
      : emptyQuery())
      /* a band that holds rows is not an empty section: while its count is above zero and no card
         is up yet the screen is preparing, and «مفيش حاجة» waits for a real empty answer */
      : (activeCat !== 'all' ? (brTotal > 0 ? 'بنجهّز القسم…' : 'مفيش حاجة في القسم ده دلوقتي') : 'مفيش حاجة هنا دلوقتي'));
  /* the empty screen's own buttons are markup; every other message is a sentence, and a sentence
     with a «<» in a product name must never be read as a tag */
  emptyEl[emptyTxt.indexOf('<') >= 0 ? 'innerHTML' : 'textContent'] = emptyTxt;
  } }
  emptyEl.hidden = list.length > 0;
  if (!emptyEl.hidden) {
    emptyEl.querySelectorAll('.etok').forEach((b) => {
      b.onclick = function (ev) {
        ev.preventDefault();
        const inp = document.getElementById('q');
        if (inp) { inp.value = b.dataset.tok || ''; inp.dispatchEvent(new Event('input', { bubbles: true })); }
      };
    });
    const ab = document.getElementById('lqallsec');
    if (ab) ab.onclick = function (ev) {
      ev.preventDefault();
      /* the same path a chip tap takes, so the totals, the url and the pull all follow */
      const allPill = catbar && catbar.querySelector('[data-cat="all"]');
      if (allPill) allPill.click();
    };
    const hb = document.getElementById('lqhome');
    if (hb) hb.onclick = function (ev) {
      ev.preventDefault();
      const inp = document.getElementById('q');
      if (inp) { inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); }
    };
  }
  }
  const pg = document.getElementById('lqprog');
  /* the bar belongs to a search that is running: a query with no results has no total either,
     and a bar that keeps moving over «مفيش» says the screen is still working when it is done */
  if (pg) pg.hidden = !(query && engineBusy && !engineTotal && !engineGaveUp);
  const gc = document.getElementById('gridcount');
  if (ndOn() && !query) {
    /* the denominator is the file's own count, never the cards read so far */
    paintCountEl(gc, 'معروض ' + ar(drawnCards) + ' من ' + money(ndN()) + ' جديد النهاردة');
  } else if (query && engineThin && !ACC_SPLIT) { paintCountEl(gc, 'معروض ' + ar(drawnCards) + ' نتيجة'); }
  /* a price chip narrows the grid exactly like «من/إلى» does: leaving it in the general
     branch printed the whole catalogue («معروض 40 من 407,700») over a grid that was all
     under 150 */
  else if (rangeActive() || bandLo !== null || bandHi !== null) {
    /* a chip asks a question about the section, not about the rows loaded so far: the
       denominator is the section's own count inside the band (brTotal), and it no longer
       moves as «عرض المزيد» pulls more rows in */
    /* a screen with no card on it never says «بنجهّز»: if nothing is drawn, the answer is zero,
       whatever the counters behind it are still doing */
    if (drawnCards > 0 && (bandBusy || bandPending) && activeCat !== 'all') { gc.textContent = 'بنجهّز العدّ…'; }
    else {
    /* with a query the number is the engine's, taken once and held: the section counters move as
       rows land, and a denominator that grows with every press reads as a bug */
    const bt = query
      ? (engineDenom || engineTotal)
      : ((activeCat !== 'all' && (bandLo !== null || bandHi !== null) && brTotal) ? brTotal : listTotal);
    /* with a price filter on a search there is no count anyone can stand behind: the engine's
       band answer disagrees with the cards, and the loaded count grows with every press. State
       what is drawn and promise nothing — a fixed number that is short beats a moving one */
    const noDen = query;
    gc.textContent = noDen
      ? ('معروض ' + ar(drawnCards) + ' في المدى ده')
      : bt
        ? ('معروض ' + ar(drawnCards) + ' من ' + money(bt) + ' عرض في المدى ده')
        : 'مفيش نتايج في المدى ده';
    }
  }
  else if (query && engineBusy && !engineTotal) { gc.textContent = searchProgress(); }
  else if (query) {
    const nst = new Set(vis.map(x => x.s)).size;
    /* the big number is only honest while more cards can still arrive: once every slot is
       in and nothing is left to show, "34 of 426" is a lie, so say "34" */
    /* inside a section the 2000-slot ceiling is not the end of the answer: the section's rows can
       sit anywhere in the query's slots, and the button used to disappear at the ceiling with the
       section half drawn (Main 18:37). A section walk goes to the end of the answer. */
    /* the ceiling is secWalkCap, not the fixed SECWALK_MAX: this line is what force-hides
       «عرض المزيد» through the !morePossible block below, and it kept the button away after one
       press while the section still owed 34 cards (Main 16/12 08:27). */
    /* inside a section the only two questions are: does the section still owe cards, and are
       there slots left to read? The walk's ceiling must not answer for the section — it hid the
       button after one press while 34 cards were still missing (Main 16/12 08:27). */
    const morePossible = shown < engineItems.length
      || (engineLoaded < engineAll.length && (activeCat !== 'all'
            ? catTotal() > drawnCards
            : engineLoaded < 2000));
    searchExhausted = !morePossible;
    if (!morePossible && !document.querySelector('#grid .endnote')) {
      grid.insertAdjacentHTML('beforeend',
        '<div class="endnote" style="grid-column:1/-1;text-align:center;margin:18px 0 6px;font-size:12px;color:#9aa3ad;direction:rtl">دي كل النتايج</div>');
    }
    /* with a store filter on, the index total belongs to the whole catalogue: counting it
       here said «0 من 2,119» while the grid was empty on purpose */
    /* a counter that vanishes at zero leaves the user without the one line that explains the screen */
    /* drawnCards can lag a page behind the grid: read what is actually on screen, or the counter
       said «معروض 2 من 2,574» next to forty cards */
    try { drawnCards = grid.querySelectorAll('.card:not(.sk)').length || drawnCards; } catch (e) {}
    paintCountEl(gc, activeStore !== 'all'
      ? (list.length ? ('معروض ' + ar(drawnCards) + (morePossible ? '' : ' من ' + ar(list.length)) + ' نتيجة عند ' + storeName(activeStore))
        : (brBusy ? ('بنجيب عروض ' + storeName(activeStore) + '…') : ('معروض 0 نتيجة عند ' + storeName(activeStore))))
      : activeCat !== 'all'
        ? (list.length ? ('معروض ' + ar(drawnCards) + searchCatDenom() + ' نتيجة في ' + (CATNAME[activeCat] || 'القسم'))
          : (brBusy ? 'بنجهّز…' : ('معروض 0 نتيجة في ' + (CATNAME[activeCat] || 'القسم') + catDenom())))
        : (!list.length ? ((!DATA.items.length && !query) ? 'بنجهّز الأسعار…' : 'معروض 0 نتيجة')
          : (engineBusy && vis.length < 40 && engineTotal > vis.length)
            /* the denominator is the index's own row count: a shop listing the same product
               twice is two rows and one card, so the big number says «عرض» and the drawn
               number says what is on the screen. Calling both «نتيجة» claimed cards that
               dedupe had already folded into one. */
            /* a pasted query skips the per-keystroke renders, so this branch could be the last one
               drawn: it has to state both numbers itself, never the total alone next to a
               «عرض المزيد» button */
            ? ('معروض ' + ar(drawnCards) + (function(){ var d = discOnly ? (list.length || engineDenom || engineTotal) : (engineDenom || engineTotal); return d ? ' من ' + money(d) : ''; })() + (discOnly ? ' نتيجة عليها خصم' : ' نتيجة') + (query ? ' عن «' + String(query).trim() + '»' : ''))
            /* the denominator of a query is the index's own count, never the catalogue's: the
               fallback to list.length printed «معروض 40 من 345,922» over a mobile search that has
               492 rows, because the home screen's list is still what is in memory */
            : (function () {
                /* a brand view states what is on the screen and nothing else, at every step:
                   the engine's slot count includes ids whose row never arrived (it promised
                   221 over 218 cards that exist), and a total the walk can never reach is a
                   promise the reader is left holding */
                if (activeBrand) return 'معروض ' + ar(drawnCards) + ' نتيجة · ماركة ' + brandLabel(activeBrand);
                const den = discOnly ? (list.length || engineDenom || engineTotal) : (engineDenom || engineTotal);
                /* the total is the engine's, fixed at the first page: pressing «عرض المزيد»
                   adds cards and must not rewrite the number the reader already read. When the
                   walk has read every slot, the rest of that total are rows the filter drops
                   (covers and cases under a phone search): say so instead of promising a button
                   that is no longer there */
                /* no label explaining what the rest of the number was: the denominator is
                   the grid's own reachable count, so a line that promises more than the grid
                   can draw never gets drawn in the first place */
                /* the denominator must be reachable: when the walk has read every slot and a
                   few ids had no row to draw, the grid's own count is the honest number —
                   promising a page the button can no longer fetch is the counter lying */
                /* the denominator only steps aside when the walk is truly over: reading the
                   loaded slots as «the end» turned «160 من 218» into «160 من 160» halfway
                   through, and the reader was told a different total on every press */
                const denOk = (!morePossible && den && drawnCards < den) ? drawnCards : den;
                return 'معروض ' + ar(drawnCards) + (denOk ? ' من ' + money(denOk) + (discOnly ? ' نتيجة عليها خصم' : ' نتيجة') : ' نتيجة') + (query ? ' عن «' + String(query).trim() + '»' : '');
              })()));
    /* a split result states the devices on the screen and the section's own total, never a
       denominator that adds covers to phones */
    /* the split line's second number is the index's count for the words, not for the section on
       screen: switching section under a search printed «معروض 0 جهاز · القسم فيه 989» over an
       empty grid. With a section chosen the line speaks about that section only. */
    if (query) paintPillsForQuery();
    /* «· القسم فيه ١٠١٣ عرض» beside seventy devices was the promise the reader was left holding:
       the walk had read every slot and the other nine hundred rows are covers and cases, not
       phones. Once the walk is over the line states the devices and names where the rest went;
       while it still has pages to read, the section's size stays as context. */
    if (ACC_SPLIT) paintCountEl(gc, activeCat !== 'all'
      ? (drawnCards
          /* the section's own size is context only while the walk can still reach it: once every
             slot has been read, a number the reader cannot get to is a promise the button already
             denied. The line then says what is drawn and where the rest went (Main 19:16). */
          /* the number is what the reader can reach: «معروض ٦٤ جهاز», never «من ١١٨» — the index
             counts rows, and a row the walk will not read is a promise the button denies (Main 19:26) */
          ? ('معروض ' + ar(drawnCards)
              + ((catTotal() > drawnCards) ? (' من ' + money(catTotal())) : '')
              + ' في ' + (CATNAME[activeCat] || 'القسم')
              + ((ACC_LIST && ACC_LIST.length) ? ' · والباقي إكسسوارات تحت' : ''))
          : ('مفيش نتايج في ' + (CATNAME[activeCat] || 'القسم') + ' · جرّب «الكل»'))
      : morePossible
        ? ('معروض ' + ar(drawnCards) + (engineTotal ? ' من ' + money(engineTotal) : '') + ' نتيجة' + (query ? ' عن «' + String(query).trim() + '»' : ''))
        /* no count for the accessories: it climbs from 683 to 943 while the pages land, and a
           number that moves in the first fifteen seconds reads as a bug. The line says where
           they are; the shelf itself carries the real number. */
        : ('معروض ' + ar(drawnCards) + ' نتيجة' + (query ? ' عن «' + String(query).trim() + '»' : '') + ((ACC_LIST && ACC_LIST.length) ? ' · والباقي إكسسوارات تحت' : '')));
    /* a device word with no device in the range: say that plainly, and let the accessories the
       range does hold stay on the screen under the line instead of vanishing */
    try {
      if (window.LQ && LQ.plan && LQ.plan.typeEmpty && query) {
        const w0 = String(query).trim().split(/\s+/)[0];
        paintCountEl(gc, 'مفيش ' + w0 + ' في الحد ده · فيه إكسسوارات في الحد ده');
      }
    } catch (e) {}
    /* a button that can only do nothing is worse than no button: once the search has no
       pages left, every «عرض المزيد» on the screen goes away */
    if (!morePossible) ['morewrap', 'sttopmorewrap', 'cheapmorewrap'].forEach(id => {
      const w = document.getElementById(id); if (w) w.hidden = true;
    });
    /* one rule decides the section's button, after every other path has had its say: while the
       section still owes cards and the answer still has slots to read, «عرض المزيد» stays and the
       next press walks further (Main 16/12 08:27: the button kept disappearing with 34 cards
       missing). Diagnostics for the same fix: the numbers are on the element itself. */
    if (query && activeCat !== 'all') {
      const owes = catTotal() > drawnCards && engineLoaded < engineAll.length;
      const w = document.getElementById('morewrap');
      if (w) w.hidden = !owes;
      /* the chip has to count what the section can actually give: catCounts walks the index's
         slots and said 118 for المنزل while every slot read yields 93 rows and 84 cards. Once the
         walk is over, the chip takes the reachable number, so the line never promises cards the
         answer does not hold (Main 16/12 08:23: «يا تعرضهم يا الرقم يتظبط»). */
      if (engineLoaded >= engineAll.length) {
        const reach = drawnCards + ((ACC_LIST && ACC_LIST.length) ? ACC_LIST.length : 0);
        const pill = [...catbar.children].find(x => x.getAttribute('data-cat') === activeCat);
        if (pill && reach > 0 && Number(pill.dataset.n || 0) > reach) {
          const was = Number(pill.dataset.n || 0);
          pill.dataset.n = String(reach);
          const num = pill.querySelector('.n');
          if (num) num.textContent = money(reach);
          /* the line above was painted with the old total: restate it with the number the chip
             now carries, or the screen says «من ١١٨» beside a chip that says ٨٤ */
          try {
            const gc2 = document.getElementById('gridcount');
            if (gc2 && was !== reach && drawnCards > 0) {
              const nm = CATNAME[activeCat] || 'القسم';
              const line = 'معروض ' + ar(drawnCards) + (reach > drawnCards ? ' من ' + money(reach) : '')
                + ' في ' + nm + ((ACC_LIST && ACC_LIST.length) ? ' · والباقي إكسسوارات تحت' : '');
              try { paintCountEl(gc2, line); } catch (e) { gc2.textContent = line; }
            }
          } catch (e) {}
        }
      }
    }
  } else if (activeCat !== 'all' || activeStore !== 'all') {
    /* the pills must speak for this answer, not for the whole catalogue: a render that runs
       after the search settled used to leave the catalogue totals in the bar */
    if (query && engineAll.length && CAT_PAINTED !== query) {
      try {
        LQ.catCounts(engineAll, cc => {
          if (query !== engineQ && query === '') return;
          const byCat = {};
          Object.keys(cc || {}).forEach(k => { const c = DATA.cats[Number(k)]; if (c && c.id) byCat[c.id] = (byCat[c.id] || 0) + cc[k]; });
          if (Object.keys(byCat).length) paintCatbarCounts(byCat);
        });
      } catch (e) {}
    }
    const where = activeCat !== 'all' ? 'في القسم' : 'عند المتجر';
    /* a section with 131k rows takes ten seconds to walk: saying «0 نتيجة» in that window is
       the one line that makes the user leave. while it is still walking, say so */
    /* the second number is products, not rows: the grid draws one card per product, so a shop
       that lists the same model twice cannot be counted twice in the line under the grid */
    const denom = (activeStore !== 'all' && activeCat === 'all' && DATA.storeDistinct && DATA.storeDistinct[activeStore])
      ? DATA.storeDistinct[activeStore] : (brTotal || list.length);
    gc.textContent = list.length
      ? ('معروض ' + ar(drawnCards) + ' من ' + money(denom) + ' ' + where)
      : ((brBusy || !brKey) ? ('بنجهّز ' + where + '…') : ('معروض 0 نتيجة ' + where));
  } else {
    /* «40 عرض» on the home page read as a catalogue of forty products while the header
       said 347,330: the drawn number always names what it is out of */
    /* the counter states what the grid can show: with «عليه خصم بس» on, the denominator is the
       filtered count, never the catalogue's 346k over a grid of discounted rows */
    /* catTotal() is 0 unless a section is chosen, so the home screen printed «معروض 40 من 0 عرض»:
       with no section the denominator is the catalogue itself, the same number the header shows */
    var cd = discOnly ? (list.length || 0) : (catTotal() || TOTAL);
    gc.textContent = 'معروض ' + ar(drawnCards) + (cd ? ' من ' + money(cd) : '') + (discOnly ? ' عرض عليه خصم' : ' عرض');
  }
  revealImgs(grid, 4);
  demoteNoImg(grid);
  setTimeout(() => { demoteNoImg(grid); observeStlinks(grid); }, 400);
  setTimeout(() => demoteNoImg(grid), 2500);
  /* a lazy image below the fold is not "loaded" yet when the first pass runs, so settle the
     order again once the pictures have had time to arrive or fail */
  setTimeout(() => demoteNoImg(grid), 6000);
  window.addEventListener('load', () => demoteNoImg(grid), { once: true });
}
/* the shop name on a card is its own control: the card still opens the product, the name opens
   every offer from that shop. one function, so the store tile and the card name cannot drift. */
/* tapping a shop name should not cost a cold load: while the name is on screen, pull the shop's
   head rows so the filter opens from memory instead of fetching under the user's finger */
const stPrefetched = Object.create(null);
let stObs = null;
try {
  if ('IntersectionObserver' in window) {
    stObs = new IntersectionObserver(es => {
      es.forEach(en => {
        if (!en.isIntersecting) return;
        const el = en.target, id = el.getAttribute('data-store');
        stObs.unobserve(el);
        if (!id || stPrefetched[id]) return;
        stPrefetched[id] = 1;
        try {
          if (!window.LQ) return;
          const sl = LQ.store(id, '');
          if (sl && sl.length) LQ.load(sl.slice(0, 24), () => {});
        } catch (e) {}
      });
    }, { rootMargin: '250px' });
  }
} catch (e) { stObs = null; }
function observeStlinks(root){
  if (!stObs || !root) return;
  const els = root.querySelectorAll ? root.querySelectorAll('.stlink[data-store]') : [];
  for (let i = 0; i < els.length && i < 40; i++) {
    const id = els[i].getAttribute('data-store');
    if (id && !stPrefetched[id]) stObs.observe(els[i]);
  }
}
function openStoreFilter(id){
  if (!id) return;
  const q2 = document.getElementById('q');
  if (q2 && q2.value) {
    q2.value = '';
    query = ''; shown = 40;
    engineItems = []; engineTotal = 0; engineQ = ''; engineTries = 0; engineBusy = false;
    engineGaveUp = false; engineExactN = 0; engineExactSet = null; engineThin = false;
  }
  activeStore = id; shown = 40;
  try { localStorage.setItem('laqta.store', id); } catch (err) {}
  try { if (typeof setView === 'function') setView('home', true); } catch (err) {}
  paintStores(); paintStoreChip(); syncUrl(); renderAll();
  const g = document.getElementById('grid');
  if (g && g.scrollIntoView) g.scrollIntoView({behavior: 'smooth', block: 'start'});
}
grid.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const c = e.target.closest && e.target.closest('.card');
  if (c && !e.target.closest('.csave') && !e.target.closest('.cshare')) { e.preventDefault(); openProduct(c.dataset.id); }
});
grid.addEventListener('click', e => {
  const sh = e.target.closest('.cshare');
  if (sh) { const sid = sh.getAttribute('data-share-id'); e.preventDefault(); e.stopPropagation(); shareOffer(itemById(sid) || (window.__LQFIRST40 && window.__LQFIRST40[sid])); return; }
  const sv = e.target.closest('.csave');
  if (sv) {
    e.preventDefault(); e.stopPropagation();
    const sid = sv.getAttribute('data-save-id');
    const it = itemById(sid) || (window.__LQFIRST40 && window.__LQFIRST40[sid]);
    if (it) { const on = savedToggle(it); sv.classList.toggle('on', on); noteLine(on ? 'اتحفظ في محفوظاتي' : 'اتشال من محفوظاتي'); }
    return;
  }
  const bc = e.target.closest('.bchip');
  if (bc) { e.preventDefault(); e.stopPropagation(); setBrand(bc.getAttribute('data-brand') === activeBrand ? null : bc.getAttribute('data-brand')); return; }
  const sl = e.target.closest('.stlink');
  if (sl) { e.preventDefault(); e.stopPropagation(); openStoreFilter(sl.getAttribute('data-store')); return; }
  const b = e.target.closest('.card'); if (!b) return;
  openProduct(b.dataset.id);
});

/* «شوفتها قبل كده»: the last eight products this browser opened, from localStorage only — no
   request, no account, and nothing leaves the phone. The cards are the grid's own card, so a
   heart and a share work exactly as they do in the grid (Main 16:30). */
const SKEY_SEEN = 'lq-seen-v1';
/* every card asks whether it has been opened: reading and parsing the store forty times a render
   was pure overhead, so the list is read once and kept for a moment */
let SEEN_CACHE = null, SEEN_TS = 0;
function seenIds(){
  const now = Date.now();
  if (SEEN_CACHE && now - SEEN_TS < 1000) return SEEN_CACHE;
  try {
    const a = JSON.parse(localStorage.getItem(SKEY_SEEN) || '[]');
    SEEN_CACHE = Array.isArray(a) ? a.filter(x => typeof x === 'string') : [];
  } catch (e) { SEEN_CACHE = []; }
  SEEN_TS = now;
  return SEEN_CACHE;
}
function seenPush(id){
  try {
    if (!id) return;
    const a = seenIds().filter(x => x !== id);
    a.unshift(String(id));
    localStorage.setItem(SKEY_SEEN, JSON.stringify(a.slice(0, 8)));
    SEEN_CACHE = null; SEEN_TS = 0;
  } catch (e) {}
}
/* Main 13:48 18/12 (needs research, «خصم حقيقي؟»): the strongest line we can show a reader is
   what the price did since THEY last looked. The seen list above holds ids only, so the price each
   id carried when it was last drawn lives beside it. A price is written after its line is built,
   never during: the line compares against the stored value, then the store moves on. */
const SKEY_SEENP = 'lq-seenp-v1';
let SEENP = null;
function seenPrices(){
  if (SEENP) return SEENP;
  try {
    const d = JSON.parse(localStorage.getItem(SKEY_SEENP) || '{}');
    SEENP = (d && typeof d === 'object' && !Array.isArray(d)) ? d : {};
  } catch (e) { SEENP = {}; }
  return SEENP;
}
function seenPriceSet(id, p){
  try {
    if (!id || !(p > 0)) return;
    const m = seenPrices();
    if (m[id] === p) return;
    m[id] = p;
    const keys = Object.keys(m);
    if (keys.length > 600) { const drop = keys.slice(0, keys.length - 600); drop.forEach(k => delete m[k]); }
    localStorage.setItem(SKEY_SEENP, JSON.stringify(m));
  } catch (e) {}
}
function moveLine(it){
  try {
    const prev = seenPrices()[it.id];
    if (!(prev > 0) || !(it.p > 0) || prev === it.p) return '';
    const d = Math.round(prev - it.p);
    if (d > 0) return '<div class="moved down">نزل ' + money(d) + ' ج.م من آخر مرة شفته</div>';
    if (d < 0) return '<div class="moved up">زاد ' + money(-d) + ' ج.م عن آخر مرة شفته</div>';
    return '';
  } catch (e) { return ''; }
}
function seenHas(id){
  try { return seenIds().indexOf(String(id)) > -1; } catch (e) { return false; }
}
function renderSeen(){
  const box = document.getElementById('seen'), g = document.getElementById('seengrid');
  if (!box || !g) return;
  try {
    /* the row belongs to the home screen: under a search or a section it would be a second,
       unexplained grid */
    const onHome = !query && activeCat === 'all' && activeStore === 'all' && view === 'home';
    let items = onHome ? seenIds().map(id => { try { return itemById(id); } catch (e) { return null; } }).filter(Boolean) : [];
    /* one card is not a row, and a card whose row has not arrived is not a card */
    if (items.length < 2) { box.hidden = true; if (g.innerHTML) g.innerHTML = ''; return; }
    /* the row is the grid's two columns: an odd number leaves a hole the width of a card under
       the last one, so the row is cut to an even count (three opened products draw two cards) */
    if (items.length % 2) items = items.slice(0, items.length - 1);
    const html = items.map(it => cardHTML(it)).join('');
    if (g.innerHTML !== html) g.innerHTML = html;
    box.hidden = false;
    /* a card picture is invisible until it is marked «rd» on load: the grid does that for its own
       cards, and the row drew its cards without it — every picture loaded (naturalWidth 170) and
       none of them showed (Main 18:14) */
    try { revealImgs(g, items.length); } catch (e) {}
  } catch (e) { box.hidden = true; }
}
document.getElementById('seengrid').addEventListener('click', e => {
  const sh = e.target.closest('.cshare');
  if (sh) { const sid = sh.getAttribute('data-share-id'); e.preventDefault(); e.stopPropagation(); shareOffer(itemById(sid)); return; }
  const sv = e.target.closest('.csave');
  if (sv) {
    e.preventDefault(); e.stopPropagation();
    const it = itemById(sv.getAttribute('data-save-id'));
    if (it) { const on = savedToggle(it); sv.classList.toggle('on', on); noteLine(on ? 'اتحفظ في محفوظاتي' : 'اتشال من محفوظاتي'); }
    return;
  }
  const b = e.target.closest('.card'); if (!b) return;
  openProduct(b.dataset.id);
});
document.getElementById('secshare').addEventListener('click', e => { e.preventDefault(); shareSection(); });
document.getElementById('accmore').addEventListener('click', () => { accShown += 24; paintAccSec(); });
document.getElementById('accgrid').addEventListener('click', e => {
  const sh = e.target.closest('.cshare');
  if (sh) { const sid = sh.getAttribute('data-share-id'); e.preventDefault(); e.stopPropagation(); shareOffer(itemById(sid) || (window.__LQFIRST40 && window.__LQFIRST40[sid])); return; }
  const bc = e.target.closest('.bchip');
  if (bc) { e.preventDefault(); e.stopPropagation(); setBrand(bc.getAttribute('data-brand') === activeBrand ? null : bc.getAttribute('data-brand')); return; }
  const b = e.target.closest('.card'); if (!b) return;
  openProduct(b.dataset.id);
});
/* the lowest-price record is 17 KB and it is what the «أقل سعر» badge is read from: it used to
   load only when a sheet opened, so the grid could not say it. After the first screen has
   landed, never before (Main 13:16). */
try { setTimeout(() => { try { loadLow(); loadStats(); } catch (e) {} }, 2000); } catch (e) {}
/* Main 13:09 18/12: one line for the title and the meta — «معروض 40 من 496,768 · تحديث 11:11 ص» —
   instead of four stacked lines above the cards. The store count is on the footer and in the
   sections page; here it only pushed the first card down. */
/* Main 15:41 18/12: a relative age instead of an absolute clock — «من ٣ دقايق» says the page is
   alive, «تحديث 2:25 م» makes a page that refreshes every ten minutes look stale. */
function relAge(iso){
  const d = new Date(String(iso || ''));
  if (isNaN(d.getTime())) return dateAr(iso);
  const mins = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
  if (mins < 1) return 'دلوقتي';
  if (mins === 1) return 'من دقيقة';
  if (mins === 2) return 'من دقيقتين';
  /* Main 03:33 19/12: «من ٣٢ دقائق» is not Arabic — 11 and up take the singular, 3-10 take
     «دقايق». The same rule was wrong for hours and days below. */
  if (mins < 60) return 'من ' + ar(mins) + (mins <= 10 ? ' دقايق' : ' دقيقة');
  const hrs = Math.round(mins / 60);
  if (hrs === 1) return 'من ساعة';
  if (hrs === 2) return 'من ساعتين';
  if (hrs < 24) return 'من ' + ar(hrs) + (hrs <= 10 ? ' ساعات' : ' ساعة');
  const days = Math.round(hrs / 24);
  if (days === 1) return 'من يوم';
  return 'من ' + ar(days) + (days <= 10 ? ' أيام' : ' يوم');
}
document.getElementById('meta').innerHTML = '· آخر تحديث ' + relAge(DATA.updated);
document.getElementById('footupd').textContent = freshLine(DATA.updated);

/* «جديد في لقطة»: لستة مرقّمة للتحسينات اللي نزلت فعلًا، مع عدّاد فوقها وتاريخ لكل بند.
   الملف صغير وبيتحمّل مرة واحدة بعد ما الصفحة تخلص، فمش بيأخّر أول رسم */
const nview = document.getElementById('nview');
let NW = null;
function nvPaint(){
  const body = document.getElementById('nbody');
  const items = ((NW && NW.items) || []).slice().sort((a, b) => b.n - a.n);
  const txt = document.getElementById('newtxt');
  if (txt) txt.innerHTML = 'جديد في لقطة · <b>' + money(items.length) + '</b> تحسين';
  const line = document.getElementById('newline');
  if (line) line.hidden = !items.length || !!query;   /* home-only, like the chip above */
  if (!body) return;
  const head = '<div class="nhead">' + money(items.length) + ' تحسين · آخر تحديث ' + (NW && NW.updated ? dateAr(NW.updated) : '—') + '</div>';
  body.innerHTML = head + items.map(it =>
    '<div class="nitem"><div class="num">' + it.n + '</div><div class="tx"><b>' + it.t + '</b>' +
    (it.s ? '<span>' + it.s + '</span>' : '') + '</div><div class="dt">' + (it.d || '') + '</div></div>'
  ).join('');
}
function nvLoad(){
  fetch('whatsnew.json?v=' + (window.LQ_BUILD || '1'), { cache: 'no-store' })
    .then(r => r.json())
    .then(d => { NW = d; nvPaint(); })
    .catch(() => { NW = { items: [] }; nvPaint(); });
}
function nvOpen(){
  if (!nview) return;
  if (!NW) nvLoad();
  nview.classList.add('open'); nview.setAttribute('aria-hidden', 'false');
}
function nvClose(){
  if (!nview) return;
  nview.classList.remove('open'); nview.setAttribute('aria-hidden', 'true');
}
try {
  const nOpen = document.getElementById('newopen');
  /* Main 22:32 17/12: the strip opens a short static page «إيه اللي اتحسن» (whatsnew.html, built
     from the same file at publish time), so the number always has something behind it. */
  if (nOpen) nOpen.addEventListener('click', e => { e.preventDefault(); location.href = 'whatsnew.html'; });
  const nBack = document.getElementById('nback');
  if (nBack) nBack.addEventListener('click', e => { e.preventDefault(); nvClose(); });
  if (window.requestIdleCallback) requestIdleCallback(nvLoad, { timeout: 3000 }); else setTimeout(nvLoad, 1200);
} catch (e) { console.error('laqta: whatsnew', e); }

const pv = document.getElementById('pview');
let curItem = null, curId = '';
/* «جرّب اللبس عليك»: the widget loads once, on the first product open — never on the home
   page and never in search results — and a failed load leaves the page exactly as it was */
let tryonLoading = false, tryonFailed = false;
function slotFor(cat, title){
  const s = ((cat || '') + ' ' + (title || '')).toLowerCase();
  if (/شورت|بنطلون|جينز|تروزر|pants|trousers|jeans|shorts|skirt|جيبة/.test(s)) return 'bottom';
  if (/حذاء|كوتشي|جزم|صندل|shoe|sneaker|sandal|boot/.test(s)) return 'shoe';
  if (/جاكيت|معطف|بلازر|jacket|coat|blazer|blouson/.test(s)) return 'jacket';
  return 'top';
}
function loadTryOn(){
  const slotEl = document.getElementById('lqtry-slot');
  if (!slotEl || tryonFailed || !curItem) return;
  /* the widget dresses a person: offering it on toothpaste is worse than not offering it */
  if (curItem.c !== 'fashion') { slotEl.innerHTML = ''; return; }
  const mount = () => {
    try {
      LaqtaTryOn.mount({garment: curItem.img, slot: slotFor(curItem.c, curItem.t), title: curItem.t, price: curItem.p, cat: curItem.c, el: 'lqtry-slot'});
    } catch (e) { slotEl.innerHTML = ''; }
  };
  if (window.LaqtaTryOn) { mount(); return; }
  if (tryonLoading) return;
  tryonLoading = true;
  const s = document.createElement('script');
  s.src = 'https://laqta-push.mostafaheshameg.workers.dev/tryon-widget.js?v=15';
  s.async = true;
  s.onerror = () => { tryonLoading = false; tryonFailed = true; slotEl.innerHTML = ''; };
  s.onload = () => {
    tryonLoading = false;
    if (!window.LaqtaTryOn) { tryonFailed = true; slotEl.innerHTML = ''; return; }
    mount();
  };
  document.head.appendChild(s);
}
const cta = document.getElementById('pcta');
/* never show a row with no value: an empty line reads as a missing feature */
function hideEmptyRows(){
  document.querySelectorAll('#pview .prow-i').forEach(r => {
    /* a row that carries a control instead of a value is never empty: the «نبّهني» row holds a
       button, and hiding it on a missing <b> made the button invisible 60ms after the sheet drew
       while every probe taken before that moment still saw it */
    if (r.classList.contains('nudge') || r.querySelector('button')) { r.hidden = false; return; }
    const b = r.querySelector('b');
    const t = b ? b.textContent.trim() : '';
    if (!t || t === '—') r.hidden = true;
  });
}
var LQ_PD = Object.create(null);   /* a row resolved by the id-map, keyed by product id */
/* ---- twins: the same product in other stores -------------------------------
   the twin list ships as one small file per id prefix (twins/p/<first 3 chars>.json, ~1 KB
   on average): the sheet asks for its own file only and never waits on it. A missing file,
   a slow one or a product with no twins leaves the sheet exactly as it was. */
let twinsSeq = 0;
function loadTwins(it){
  const rowEl = document.getElementById('ptwinsrow');
  const valEl = document.getElementById('ptwins');
  const listEl = document.getElementById('ptwinslist');
  if (!rowEl || !valEl) return;
  rowEl.hidden = true; rowEl.onclick = null;
  valEl.textContent = '';
  if (listEl) { listEl.hidden = true; listEl.innerHTML = ''; }
  const id = String((it && it.id) || '');
  if (id.length < 3) return;
  const seq = ++twinsSeq;
  const v = PAGEV ? ('?v=' + PAGEV) : '';
  /* one gzip file per two-character prefix (~3 KB, 250 files). A crowded prefix ships in
     parts and the id's last two hex digits pick the single part it needs, so a sheet still
     fetches one small file. No DecompressionStream = no line, never an error. */
  const unzip = r => {
    if (!r || !r.ok || !r.body || typeof DecompressionStream === 'undefined') return null;
    try {
      return new Response(r.body.pipeThrough(new DecompressionStream('gzip')))
        .text().then(t => JSON.parse(t)).catch(() => null);
    } catch (e) { return null; }
  };
  const get = p => fetch('twins/p/' + p + '.jz' + v).then(unzip).catch(() => null);
  const pre = id.slice(0, 2);
  const partOf = n => { let x = 0; try { x = parseInt(id.slice(-2), 16) || 0; } catch (e) { x = 0; } return x % n; };
  get(pre)
    .then(m => {
      if (seq !== twinsSeq || !m) return null;
      return m._parts ? get(pre + '-' + partOf(m._parts)) : m;
    })
    .then(map => {
      if (seq !== twinsSeq || !map) return;
      const g = map[id];
      if (!g || !g.length) return;
      const mine = Number(it.p) || 0;
      const others = [];
      for (const t of g) {
        const p = Number(t[1]) || 0;
        if (!(p > 0)) continue;
        /* the shop the sheet is already on is not another shop: it never counts and never
           shows in the list */
        if (t[2] && it.s && t[2] === it.s) continue;
        others.push({p: p, s: t[2], u: t[3] || ''});
      }
      if (!others.length) return;
      const ns = new Set(others.map(o => o.s)).size;
      const cheapestOther = Math.min.apply(null, others.map(o => o.p));
      const cheapest = mine > 0 && mine <= cheapestOther;
      /* three cases, said plainly: he is cheapest, someone matches him, someone beats him */
      valEl.textContent = (mine > 0 && mine < cheapestOther)
        ? 'ده أرخص سعر ليه'
        : (mine > 0 && mine === cheapestOther)
          ? (ns === 1 ? 'نفس السعر في متجر تاني' : 'نفس السعر في ' + ar(ns) + ' متاجر')
          : ('فيه أرخص منه في متجر تاني · أرخصهم ' + money(cheapestOther) + ' ج.م');
      rowEl.hidden = false;
      if (listEl) {
        listEl.innerHTML = others.sort((a, b) => a.p - b.p).map(o =>
          '<a class="twrow" href="' + o.u + '" target="_blank" rel="noopener"><span>' +
          (storeName(o.s) || '') + '</span><b>' + money(o.p) + ' ج.م</b></a>').join('');
        rowEl.onclick = function () { listEl.hidden = !listEl.hidden; };
      }
    })
    .catch(() => {});
}

/* «نبّهني لما السعر ينزل»: the watch lives on the phone, not on a server — the row and the
   price it was watched at are kept in localStorage, and every open of the app compares them
   against the catalogue it already loaded. A price that went down fires a system notification
   through the service worker the app already has; nothing leaves the device. */
const NUDGE_KEY = 'lq_nudge';
/* Main 21:09 18/12: «نبّهني» was local-only - it wrote localStorage and fired nothing, and the
   server subscription code lived in search.js where nobody called it. A price alert that needs
   the app open is not an alert. This talks to the push worker directly: permission, a real
   subscription, and a POST /subscribe that carries the product being watched. */
const PUSH_G = 'https://laqta-push.mostafaheshameg.workers.dev';
const PUSH_KEY_FALLBACK = 'BINJGBWLYqz745j55f2c-hw_VNQ-oZYKitBjczDD2guhwCRaFv3veO45Ta173eodIxzmbA1IihQQ4B6nsCGfAtE';
let PUSH_KEY = null;
function pushB64(s){
  s = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const raw = atob(s), out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
function pushSay(t){
  try {
    const el = document.getElementById('toast');
    if (el && el.firstChild) {
      el.firstChild.textContent = t;
      el.classList.add('on');
      setTimeout(() => el.classList.remove('on'), 2400);
    }
  } catch (e) {}
}
function pushSupported(){
  return ('serviceWorker' in navigator) && ('PushManager' in window) && (typeof Notification !== 'undefined');
}
function pushKey(){
  if (PUSH_KEY) return Promise.resolve(PUSH_KEY);
  /* Main 21:28 18/12: sw.js answers every external GET cache-first, keyed by the full URL, so a
     phone that asked /vapid while it returned an empty key would keep the empty answer for ever.
     cache:'no-store' does not help - caches.match ignores the cache mode. */
  return fetch(PUSH_G + '/vapid?t=' + Date.now(), { cache: 'no-store' })
    .then(r => r.ok ? r.json() : null)
    .then(j => {
      const k = j && (j.key || j.publicKey || j.public_key || (typeof j === 'string' ? j : ''));
      PUSH_KEY = (k && String(k).length > 40) ? String(k) : PUSH_KEY_FALLBACK;
      return PUSH_KEY;
    })
    .catch(() => { PUSH_KEY = PUSH_KEY_FALLBACK; return PUSH_KEY; });
}
function pushSub(){
  return navigator.serviceWorker.ready.then(reg =>
    reg.pushManager.getSubscription().then(sub => sub ||
      pushKey().then(k => reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushB64(k) })))
  );
}
function pushPost(sub, extra){
  const body = Object.assign({
    subscription: sub && sub.toJSON ? sub.toJSON() : sub,
    alerts: nudgeAll(),
    ua: (navigator.userAgent || '').slice(0, 120)
  }, extra || {});
  return fetch(PUSH_G + '/subscribe', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
  }).then(r => r.ok ? r.json().catch(() => ({ ok: true })) : { ok: false, status: r.status })
    .catch(() => ({ ok: false, offline: true }));
}
/* Main 13:20 19/12: the resync path was dead — search.js defines it and nothing calls it, so a
   subscription deleted on the server (410) left the browser believing it was still registered:
   the reader thinks they are subscribed and nothing ever arrives. This asks the server whether
   the endpoint it holds is still the one this browser has, and registers again when it is not. */
function pushResync(){
  if (!pushSupported() || Notification.permission !== 'granted') return Promise.resolve(false);
  return navigator.serviceWorker.ready.then(reg => reg.pushManager.getSubscription()).then(sub => {
    if (!sub) return pushSub().then(s => pushPost(s, {})).then(r => !!(r && r.ok)).catch(() => false);
    const body = {
      subscription: sub.toJSON ? sub.toJSON() : sub,
      alerts: nudgeAll(),
      ua: (navigator.userAgent || '').slice(0, 120)
    };
    return fetch(PUSH_G + '/sync', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    }).then(r => {
      if (r.status === 404) return pushSub().then(s => pushPost(s, {})).then(x => !!(x && x.ok));
      return r.ok;
    }).catch(() => false);
  }).catch(() => false);
}
/* one watch on the server, keyed by the product: the reader taps «نبّهني» and this is what makes
   the notification arrive while the app is closed */
/* resolves with {ok, why}: ok only when the server took the subscription for this product.
   why is 'perm' (the reader never allowed notifications) or 'net' (the POST did not land). */
function pushFollow(it){
  if (!pushSupported()) return Promise.resolve({ ok: false, why: 'net' });
  if (Notification.permission === 'denied') return Promise.resolve({ ok: false, why: 'perm' });
  const ask = Notification.permission === 'granted' ? Promise.resolve('granted') : Notification.requestPermission();
  return ask.then(perm => {
    if (perm !== 'granted') return { ok: false, why: 'perm' };
    return pushSub()
      .then(sub => pushPost(sub, { target: String(it.id), price: Number(it.p) || 0, title: it.t || '' }))
      .then(r => ({ ok: !!(r && r.ok), why: 'net' }))
      .catch(() => ({ ok: false, why: 'net' }));
  }).catch(() => ({ ok: false, why: 'net' }));
}
function pushWatch(it){ pushFollow(it).catch(() => {}); }
/* the server keeps the alerts list from the last POST: a watch the reader removed must leave it
   too, or the phone keeps buzzing about a product they stopped following */
function pushSyncAlerts(){
  if (!pushSupported() || Notification.permission !== 'granted') return;
  pushSub().then(sub => pushPost(sub, {})).catch(() => {});
}
function pushOn(){
  try {
    if (!pushSupported() || Notification.permission !== 'granted') return false;
    return localStorage.getItem('lq_push_v1') === 'on';
  } catch (e) { return false; }
}
function pushStateLine(){
  if (!pushSupported()) return 'الإشعارات: مش مدعومة في المتصفح ده';
  if (Notification.permission === 'denied') return 'الإشعارات: مقفولة من إعدادات المتصفح — لازم تسمح بها من هناك';
  if (Notification.permission !== 'granted') return 'الإشعارات: مقفولة — دوس «فعّل الإشعارات»';
  return pushOn() ? 'الإشعارات: مفعّلة — هتوصلك حتى والتطبيق مقفول'
                  : 'الإشعارات: مسموح بها بس مش مسجّلة — دوس «فعّل الإشعارات»';
}
function pushNotify(){
  if (!pushSupported()) { pushSay('المتصفح ده مش بيدعم الإشعارات'); return Promise.resolve(false); }
  if (Notification.permission === 'denied') { pushSay('الإشعارات مرفوضة من إعدادات المتصفح'); return Promise.resolve(false); }
  const ask = Notification.permission === 'granted' ? Promise.resolve('granted') : Notification.requestPermission();
  /* Main 13:20 19/12: the moment the reader allows notifications, tell the server the whole
     picture (subscription + the alerts already saved) instead of leaving an empty record */
  ask.then(p => { if (p === 'granted') setTimeout(() => { try { pushResync().catch(() => {}); } catch (e) {} }, 800); }).catch(() => {});
  return ask.then(perm => {
    if (perm !== 'granted') { pushSay('لازم توافق على الإشعارات'); return false; }
    return pushSub().then(sub => pushPost(sub, {})).then(r => {
      const ok = !!(r && r.ok);
      try { localStorage.setItem('lq_push_v1', ok ? 'on' : 'fail'); } catch (e) {}
      pushSay(ok ? 'الإشعارات اتفعّلت — هتوصلك حتى والتطبيق مقفول' : 'السيرفر رفض الاشتراك، جرّب تاني');
      return ok;
    });
  }).catch(() => { pushSay('مش عرفنا نفعّل الإشعارات'); return false; });
}
try { window.LQ = window.LQ || {}; window.LQ.notify = pushNotify; window.LQ.pushWatch = pushWatch; } catch (e) {}
try { window.LQ = window.LQ || {}; window.LQ.pushResync = pushResync; } catch (e) {}
/* once per load, after the service worker is ready, and only for a reader who already allowed
   notifications — never a prompt, never a request on a browser without the push API */
try {
  if (pushSupported() && Notification.permission === 'granted') {
    setTimeout(() => { try { pushResync().catch(() => {}); } catch (e) {} }, 2500);
  }
} catch (e) {}
/* the last search the reader ran, offered back on the next open: the app is used to answer one
   question, and the question is usually the same one as yesterday */
function paintLastQ(){
  const b = document.getElementById('lastq');
  if (!b) return;
  let q = '';
  try { const o = JSON.parse(localStorage.getItem('lq_lastq') || 'null'); q = (o && o.q) ? String(o.q) : ''; } catch (e) { q = ''; }
  let typing = false;
  try { typing = !!document.getElementById('q').value.trim(); } catch (e) { typing = false; }
  if (!q || typing) { b.hidden = true; b.textContent = ''; return; }
  b.textContent = 'آخر بحث: ' + (q.length > 22 ? q.slice(0, 22) + '…' : q);
  b.hidden = false;
  b.onclick = function () {
    try {
      const inp = document.getElementById('q');
      inp.value = q;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      b.hidden = true;
      inp.focus();
    } catch (e) {}
  };
}
try { window.__lqPaintLastQ = paintLastQ; } catch (e) {}
function nudgeAll(){ try { return JSON.parse(localStorage.getItem(NUDGE_KEY) || '{}') || {}; } catch (e) { return {}; } }
function nudgeSave(m){ try { localStorage.setItem(NUDGE_KEY, JSON.stringify(m)); } catch (e) {} }
function nudgeHas(id){ return !!nudgeAll()[String(id)]; }
function nudgeAsk(){
  try {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  } catch (e) {}
}
/* Main 21:58 18/12: silence reads as «التطبيق بايظ». Whatever stopped the watch is written in a
   small line under the button, and it stays there until something changes it. */
function nudgeMsg(txt){
  let el = document.getElementById('pnudgemsg');
  if (!el) {
    const b = document.getElementById('pnudge');
    if (!b || !b.parentNode) return;
    el = document.createElement('div');
    el.id = 'pnudgemsg';
    el.style.cssText = 'margin-top:6px;font-size:11px;line-height:1.5;color:#ff6b6b';
    b.parentNode.insertBefore(el, b.nextSibling);
  }
  el.textContent = txt || '';
  el.hidden = !txt;
}
function paintNudge(it){
  const b = document.getElementById('pnudge');
  if (!b || !it) return;
  const on = nudgeHas(it.id);
  b.classList.toggle('on', on);
  /* Main 22:28 18/12: the reader should never have to wonder which price the alert compares
     against. The number we watch is the one stored with the watch. */
  const watched = on ? Number((nudgeAll()[String(it.id)] || {}).p) || 0 : 0;
  b.textContent = on
    ? (watched > 0 ? 'متابع · هنقولك لو نزل عن ' + money(watched) + ' ج.م — إلغاء' : 'متابع · هنقولك لو نزل — إلغاء')
    : 'نبّهني لما السعر ينزل';
  /* Main 21:47 18/12: the button used to say «متابع» the moment it was tapped, whatever happened
     next - a refused permission, a subscription the server never took. A watch that does not
     exist must never look like one that does. «متابع» is painted only after the server answers
     OK; anything else says so and leaves the button where it was. */
  b.onclick = function () {
    const m = nudgeAll();
    const id = String(it.id);
    if (m[id]) {
      delete m[id];
      nudgeSave(m);
      paintNudge(it);
      try { pushSyncAlerts(); } catch (e) {}
      return;
    }
    b.textContent = 'بنسجّلك…';
    pushFollow(it).then(function (res) {
      if (res && res.ok) {
        const mm = nudgeAll();
        mm[id] = { p: Number(it.p) || 0, t: it.t || '', s: it.sn || '', u: it.u || '', d: (DATA && DATA.updated) || '' };
        nudgeSave(mm);
        paintNudge(it);
        nudgeMsg('');
        return;
      }
      paintNudge(it);
      nudgeMsg(res && res.why === 'perm'
        ? 'التنبيه مش متفعّل — لازم تسمح بالإشعارات من إعدادات المتصفح'
        : 'مقدرناش نسجّلك، جرّب تاني');
    }).catch(function () { paintNudge(it); nudgeMsg('مقدرناش نسجّلك، جرّب تاني'); });
  };
}
function nudgeCheck(){
  try { window.__lqNudgeRuns = (window.__lqNudgeRuns || 0) + 1; } catch (e) {}
  const m = nudgeAll();
  const ids = Object.keys(m);
  if (!ids.length) return;
  const hits = [];
  const compare = (id, it) => {
    const now = Number(it.p) || 0, was = Number(m[id].p) || 0;
    if (now > 0 && was > 0 && now < was) {
      hits.push({ id: id, t: it.t || m[id].t || '', now: now, was: was });
      m[id].p = now; m[id].d = (DATA && DATA.updated) || m[id].d || '';
    }
  };
  const tell = () => {
    if (!hits.length) return;
    nudgeSave(m);
    const body = hits.length === 1
      ? (String(hits[0].t).slice(0, 55) + ' نزل من ' + money(hits[0].was) + ' لـ ' + money(hits[0].now) + ' ج.م')
      : (hits.length + ' منتج من اللي بتتابعهم نزل سعره — أقلهم ' + money(Math.min.apply(null, hits.map(h => h.now))) + ' ج.م');
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready.then(function (r) {
          return r.showNotification('لقطة — السعر نزل', {
            body: body, icon: './icon.svg', badge: './icon.svg', dir: 'rtl', lang: 'ar',
            tag: 'lq-nudge', renotify: true, data: { url: './?p=' + hits[0].id }
          });
        }).catch(function () {});
      }
    } catch (e) {}
  };
  /* a watched row is usually not in the first page of the feed: the home screen holds a slice,
     so an id the page cannot resolve yet goes through the same one-file cold card the ?p= link
     uses — otherwise the comparison only ever covered products that happened to be on screen */
  const cold = [];
  for (const id of ids) {
    let it = null;
    try { it = itemById(id); } catch (e) { it = null; }
    if (it) compare(id, it);
    else cold.push(id);
  }
  if (!cold.length) { tell(); return; }
  let left = cold.length;
  const step = () => { if (--left <= 0) tell(); };
  for (const id of cold) {
    let pr = null;
    try { pr = (typeof lqColdCard === 'function') ? lqColdCard(id) : null; } catch (e) { pr = null; }
    Promise.resolve(pr).then(function (card) { if (card) compare(id, card); }).catch(function () {}).then(step, step);
  }
}
try { window.__lqNudgeCheck = nudgeCheck; } catch (e) {}

/* one place that answers «which row is this id»: the product view and the card's own heart both
   need it, and a heart that saves a different object than the sheet opens is worse than no heart */
/* «كان بكام آخر ٣٠ يوم»: one small gzip per id prefix (hist/<xx>.jz), the same shape as the
   twins shard — the sheet asks for its own file and never waits on it. A price with no history
   (a row that arrived today) leaves the two rows hidden rather than printing a zero. */
let histSeq = 0;
function loadHist(it){
  const rowA = document.getElementById('phistrow'), rowB = document.getElementById('phistrrow');
  const minEl = document.getElementById('phistmin'), rangeEl = document.getElementById('phistrange');
  if (rowA) rowA.hidden = true;
  if (rowB) rowB.hidden = true;
  if (minEl) minEl.textContent = '';
  if (rangeEl) rangeEl.textContent = '';
  const id = String((it && it.id) || '');
  if (id.length < 3) return;
  const seq = ++histSeq;
  const v = PAGEV ? ('?v=' + PAGEV) : '';
  const unzip = r => {
    if (!r || !r.ok || !r.body || typeof DecompressionStream === 'undefined') return null;
    try { return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text().then(t => JSON.parse(t)).catch(() => null); }
    catch (e) { return null; }
  };
  const get = p => fetch('hist/' + p + '.jz' + v).then(unzip).catch(() => null);
  const pre = id.slice(0, 2);
  const partOf = n => { let x = 0; try { x = parseInt(id.slice(-2), 16) || 0; } catch (e) { x = 0; } return x % n; };
  get(pre)
    .then(m => {
      if (seq !== histSeq || !m) return null;
      return m._parts ? get(pre + '-' + partOf(m._parts)) : m;
    })
    .then(map => {
      if (seq !== histSeq || !map) return;
      const pts = map[id];
      if (!pts || !pts.length) return;
      const today = Math.floor(Date.now() / 864e5);
      const win = pts.filter(p => p && p[0] >= today - 30 && Number(p[1]) > 0);
      const use = win.length ? win : pts.filter(p => p && Number(p[1]) > 0);
      if (!use.length) return;
      let lo = use[0], hi = use[0];
      for (const p of use) { if (Number(p[1]) < Number(lo[1])) lo = p; if (Number(p[1]) > Number(hi[1])) hi = p; }
      const dayOf = d => { try { const dt = new Date(Number(d) * 864e5); return dt.getDate() + ' ' + ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'][dt.getMonth()]; } catch (e) { return ''; } };
      if (minEl && rowA) { minEl.textContent = money(Number(lo[1])) + ' ج.م · ' + dayOf(lo[0]); rowA.hidden = false; }
      if (rangeEl && rowB) {
        const same = Number(lo[1]) === Number(hi[1]);
        rangeEl.textContent = same ? (money(Number(lo[1])) + ' ج.م · سعر ثابت')
                                   : ('من ' + money(Number(lo[1])) + ' لـ ' + money(Number(hi[1])) + ' ج.م · ' + use.length + ' قراءة');
        rowB.hidden = false;
      }
    })
    .catch(() => {});
}

function itemById(id){
  /* the browse grid draws from brItems: leaving it out of this chain made every section
     and store card a dead tap with no error anywhere */
  const stHit = (function () {   /* stores-top.json is the only place these cards carry their buy link */
    try { const st = (typeof STTOP !== 'undefined' ? STTOP : []).find(x => x.id === id); return st ? sttopCard(st) : null; }
    catch (e) { return null; }
  })();
  const it = stHit || LQ_PD[id] || DATA.items.find(x => x.id === id) || (CHEAP.items || []).find(x => x.id === id)
    || engineItems.find(x => x.id === id) || brItems.find(x => x.id === id)
    || (function () {   /* a store-offers card carries its buy link in stores-top.json:
                           without this the 918 cards opened a sheet with no way to buy */
         const st = (typeof STTOP !== 'undefined' ? STTOP : []).find(x => x.id === id);
         return st ? sttopCard(st) : null;
       })()
    || (window.LQ && LQ.deal ? (function () {
         /* LQ.deal() takes a row number, not a product id: asking it for an id always
            came back empty, which is why every browse-only card was a dead tap */
         let sl = -1;
         try { if (LQ.slotOf) sl = LQ.slotOf(id); } catch (e) { sl = -1; }
         if (sl < 0) return null;
         const d = LQ.deal(sl); return d ? toCard(d) : null;
       })() : null);
  return it || null;
}
/* Main 13:52 18/12 («اعرف قبل ما تدفع»): the shop's own policy, quoted, never guessed. Every
   field comes from policies.json, which was built from the shops' official pages on 2026-12-18.
   A field the research could not confirm says «مش متأكدين» and is shown like any other: hiding it
   would read as «no problem here». The card never says «مضمون» — that word is a promise we cannot
   keep — and it never replaces the buy button. */
let POLICIES = null, polAsked = 0;
const POL_ROWS = [
  ['return_days', 'مدة الإرجاع'],
  ['refund_type', 'الاسترداد'],
  ['return_shipping_payer', 'شحن الإرجاع'],
  ['shipping_fee', 'رسوم الشحن'],
  ['delivery_time', 'مدة التوصيل'],
  ['cod', 'الدفع عند الاستلام'],
  ['tax_invoice', 'فاتورة ضريبية'],
  ['warranty', 'الضمان']
];
function loadPolicies(cb){
  if (POLICIES) { try { cb && cb(); } catch (e) {} return; }
  if (polAsked) return;
  polAsked = 1;
  fetch('policies.json', {cache: 'default'}).then(r => r.ok ? r.json() : null).then(d => {
    POLICIES = (d && typeof d === 'object') ? d : {};
    try { cb && cb(); } catch (e) {}
  }).catch(() => { POLICIES = {}; });
}
function payCardHTML(it){
  if (!POLICIES) return '';
  const shop = String((it && it.s) || '');
  const p = POLICIES[shop];
  if (!p) return '';
  const rows = POL_ROWS.map(([k, label]) => {
    const v = p[k] == null ? '' : String(p[k]).trim();
    if (!v) return '';
    return '<div class="payrow"><b>' + label + '</b><span>' + escH(v) + '</span></div>';
  }).join('');
  if (!rows) return '';
  const url = p.policy_url ? String(p.policy_url) : '';
  const link = /^https?:\/\//.test(url)
    ? '<a class="paylink" href="' + escH(url) + '" target="_blank" rel="noopener nofollow">صفحة السياسة عند المتجر</a>'
    : '';
  return '<div class="payhead">اعرف قبل ما تدفع</div>' + rows + link +
    '<div class="payfoot">السياسة دي بتاريخ ١٨ ديسمبر ٢٠٢٦ وبتتغير — راجع صفحة المتجر</div>';
}
function paintPayCard(it){
  const box = document.getElementById('paycard');
  if (!box) return;
  const paint = () => {
    const html = payCardHTML(it);
    box.innerHTML = html;
    box.hidden = !html;
  };
  if (POLICIES) { paint(); return; }
  loadPolicies(paint);
}
/* Main 14:32 19/12: a product sheet has one source. Every open — home, shelf, search, «الأرخص», a
   cold `?p=` link — resolves the card record by id and draws it through the same toCard and the
   same updDate. Three builders meant three answers: the sheet showed a date from the home grid,
   nothing from a search result, nothing from a cold link. LQ.deal stays for the search grid (the
   short card, which shows no date anyway) and never opens a sheet. The cost is one request when
   the record is not already in hand, which is cheaper than a price with no date on it. */
function openProduct(id){
  const it0 = itemById(id);
  if (it0 && (it0.lv || it0.upd || it0.v)) { openProductWith(id, it0); return; }
  lqColdCard(id).then(function (card) {
    if (card) openProductWith(id, card);
    else if (it0) openProductWith(id, it0);
    else noteLine('المنتج ده مش متاح دلوقتي — جرّب تحدّث الصفحة');
  }).catch(function () {
    if (it0) openProductWith(id, it0);
    else noteLine('المنتج ده مش متاح دلوقتي — جرّب تحدّث الصفحة');
  });
}
function openProductWith(id, it){
  if (!it) { noteLine('المنتج ده مش متاح دلوقتي — جرّب تحدّث الصفحة'); return; }
  /* Main 01:05 18/12: the sheet is drawn inside the page and the URL never moved, so the phone's
     back button left the app instead of closing the product — a reader who opened a product from
     «إلكترونيات» pressed back and lost the section. Opening the sheet pushes one history entry, so
     back closes it; a second product opened on top of an open sheet replaces that entry instead of
     stacking one per tap. */
  const wasOpen = pv.classList.contains('open');
  try { seenPush(it.id); } catch (e) {}
  curItem = it; curId = it.id;
  loadTryOn();
  document.querySelectorAll('.js-save').forEach(x => x.classList.toggle('on', savedHas(id)));
  const off = dealOff(it);
  const pi = document.getElementById('pimg');
  pi.parentElement.classList.remove('noimg');
  pi.onerror = () => { pi.parentElement.classList.add('noimg'); pi.removeAttribute('src'); };
  pi.referrerPolicy = 'no-referrer';
  /* the sheet opened in 20ms and then waited 0.8-1.1s for a wider picture on a 384 kbps phone:
     the card's own 400px file is already in the cache, so it goes up first and the 800px one
     replaces it when it lands. Measured on live: 3 of 6 opens were over a second because of it. */
  (function () {
    const small = imgURL(it.img, 400), big = imgURL(it.img, 800);
    pi.src = small;
    if (big && big !== small) {
      const pre = new Image();
      pre.onload = () => { if (curId === it.id) pi.src = big; };
      pre.src = big;
    }
  })();
  document.getElementById('ptitle').textContent = it.t;
  document.getElementById('pchips').innerHTML =
    (off ? '<span class="chip deal">خصم ' + ar(off) + '٪</span>' : '') +
    '<span class="chip ok">متوفر دلوقتي</span>' +
    '<span class="chip">السعر من المتجر نفسه</span>';
  const logo = document.getElementById('plogo');
  logo.textContent = it.sn.slice(0,2);
  logo.style.background = it.sc;
  const hx = (it.sc || '#334155').replace('#','');
  const rr = parseInt(hx.slice(0,2),16)||0, gg = parseInt(hx.slice(2,4),16)||0, bb = parseInt(hx.slice(4,6),16)||0;
  logo.style.color = (0.299*rr + 0.587*gg + 0.114*bb) > 165 ? '#0E1726' : '#fff';
  try {
    const mv = document.getElementById('pmoved');
    if (mv) mv.innerHTML = moveLine(it);
    seenPriceSet(it.id, it.p);
  } catch (e) {}
  document.getElementById('pstore').textContent = it.sn;
  document.getElementById('pprice').innerHTML = money(it.p) + '<small>ج.م</small>';
  const oldOk = dealOff(it) > 0, sv = oldOk ? dealSave(it) : 0;
  document.getElementById('pold').textContent = oldOk ? money(it.o) : '';
  document.getElementById('pwas').textContent = oldOk ? money(it.o) + ' ج.م' : '—';
  document.querySelector('#psaveamt span').textContent = sv > 0 ? 'توفير ' + money(sv) + ' ج.م' : '';
  document.getElementById('psaveamt').style.display = sv > 0 ? '' : 'none';
  document.getElementById('pcat').textContent = CATNAME[it.c] || it.c;
  const cm = ((CHEAP.items || []).find(x => x.id === it.id) || {}).m || [];
  const cmpB = document.getElementById('pcmp');
  const cmpR = document.getElementById('pcmprow');
  if (cmpB && cmpR) {
    if (cm.length > 1) {
      cmpB.textContent = cm.map(x => x.sn + ' ' + money(x.p) + ' ج.م').join(' · ');
      cmpR.hidden = false;
    } else { cmpB.textContent = ''; cmpR.hidden = true; }
  }
  /* the twins line loads after the sheet is already on screen: it never blocks the open */
  try { loadTwins(it); } catch (e) {}
  try { paintNudge(it); } catch (e) {}
  try { loadHist(it); } catch (e) {}
  try { paintPayCard(it); } catch (e) {}
  try { nudgeCheck(); } catch (e) {}
  document.getElementById('pupd').textContent = dateAr(DATA.updated);
  /* Main 17:24 18/12: the first product opened after a load showed an empty line, because the
     sheet is painted before the card's own data is in hand. The same paint runs again on the next
     frame and once more when the feed lands, so the line fills in without the reader doing
     anything. */
  paintVerified(it);
  paintSeller(it);
  try { requestAnimationFrame(() => paintVerified(it)); setTimeout(() => paintVerified(it), 600); } catch (e) {}
  /* Main 00:54 19/12: the seller line is the answer to «اللي وصلني مش اللي طلبت». It shows only
     when the seller was read off the product page (`sls === "page"`); a list-read seller is not
     printed, and nothing is printed in its place. */
  /* Main 15:14 19/12: a line that repeats the line above it is worse than no line. «بيبيعه: جوميا»
     under «جوميا · السعر من المتجر نفسه» tells the reader nothing, costs a row, and teaches them
     to skip the block — so when the seller is the shop itself the line goes away. It shows only
     when the seller is somebody else, which is the fact the reader needs: is this a third party
     or the shop? Same colour as the date line, same importance. */
  function paintSeller(it){
    const sl = (it && it.sls === 'page' && it.sl) ? String(it.sl).trim() : '';
    const same = sl && String(it.sn || '').trim() && sl.toLowerCase() === String(it.sn || '').trim().toLowerCase();
    const txt = (sl && !same) ? ('بيبيعه: ' + sl) : '';
    let el = document.getElementById('pseller');
    if (!txt) { if (el) el.hidden = true; return; }
    if (!el) {
      const n = document.getElementById('pupdnote');
      if (!n || !n.parentNode) return;
      el = document.createElement('div');
      el.id = 'pseller';
      el.style.cssText = 'margin-top:5px;font-size:11.5px;color:var(--ink-3)';
      n.parentNode.insertBefore(el, n.nextSibling);
    }
    el.textContent = txt;
    el.hidden = false;
  }
  function paintVerified(it){
    const el = document.getElementById('pupdnote'); if (!el) return;
    /* Main 17:11 18/12: the row's own stamp, never the file's. A row with no stamp gets no
       line: silence is honest, «آخر تحقق النهاردة» over a December row is a lie. */
    const raw = updDate(it);
    if (!raw) { el.hidden = true; return; }
    el.hidden = false;
    let when = raw, ageH = 0, dated = false;
    try {
      const dt = new Date(raw.length <= 10 ? raw + 'T00:00:00+02:00' : raw);
      if (!isNaN(dt.getTime())) {
        ageH = (Date.now() - dt.getTime()) / 36e5;
        when = dateAr(raw.slice(0, 10));
        dated = true;
      }
    } catch (e) {}
    /* a stamp the page cannot read is not a fresh price: a row stamped «13:60» used to look
       like it was verified a moment ago. An unreadable date counts as old. */
    /* Main 16:57 18/12: the catalogue carries 186,699 rows last checked on 12 December and the
       pipeline reads about eighty products every forty-five minutes, so full coverage is not a
       promise anyone can keep. What we CAN keep is telling the reader how old the number is: a
       day-old price is a fact, a week-old price is a claim that needs checking. */
    const days = dated ? Math.floor(ageH / 24) : 0;
    const old = !dated || days >= 3;
    el.textContent = (it && it.nv)
      ? 'السعر معلن من المتجر، راجع الصفحة قبل الشراء'
      : (!dated ? 'تاريخ آخر تأكيد للسعر مش واضح — راجع الصفحة قبل الشراء'
        : (days < 1 ? 'السعر ده آخر تحقق النهاردة'
          : (old ? 'السعر ده آخر تحقق ' + relAge(raw) + ' — راجع المتجر قبل ما تشتري'
                 : 'السعر ده آخر تحقق ' + relAge(raw))));
    el.className = 'pupdnote' + ((old || (it && it.nv)) ? ' warn' : '');
  }
  /* the button only ever points at the product itself; a store home page is not a buy link */
  /* every post should land on a page in the app: the share sheet carries the product's own
     /p/<id>/ page, which is the one URL that has its title, price and picture in the preview */
  if (!document.getElementById('pshare')) {
    const sb = document.createElement('button');
    sb.id = 'pshare'; sb.type = 'button'; sb.className = 'btn alt';
    sb.textContent = 'شارك العرض';
    sb.onclick = function () {
      const id = curId || (curItem && curItem.id) || '';
      /* ?p= is the one shape that works for every id in the catalogue: the static
         /p/<id>/ pages exist for a few thousand products only, so sharing one of those
         hands the user a 404 for every product that was never generated */
      const u = 'https://mostafaheshameg.github.io/apps/laqta/?p=' + encodeURIComponent(id);
      const t = curItem ? (curItem.t || 'عرض') : 'عرض';
      const txt = curItem ? (money(curItem.p) + ' ج.م' + (dealOff(curItem) ? ' بدل ' + money(curItem.o) + ' ج.م' : '')) : '';
      shareLink(u, t + ' — لقطة', txt);
    };
    const host0 = document.querySelector('#pview .js-buy') || document.querySelector('.js-buy');
    if (host0 && host0.parentElement) host0.parentElement.appendChild(sb);
  }
  /* «مشاركة الكارت كصورة»: a 1080×1350 PNG a shop can post, and WhatsApp and the story sheet
     take the file itself. Pinterest and the WhatsApp groups
     want a picture, not a link, and a screenshot of the app carries the chrome of a phone.
     The card is drawn from the same fields the sheet shows, so the number on the picture is
     the number the user saw. */
  /* the share button lives in the sheet's own markup: appending it to .cta-inline put it inside
     a block that is display:none on a phone, so the button existed, answered a click and was
     0×0 on every screen a shopper actually holds */
  const ib = document.getElementById('pimgdl');
  if (ib) ib.onclick = function () { try { drawOfferCard(); } catch (e) { noteLine('مش عارف أجهّز الصورة دلوقتي'); } };
  if (!document.getElementById('pimgbox')) {
    const bx = document.createElement('div');
    bx.id = 'pimgbox';
    bx.setAttribute('style', 'position:fixed;inset:0;background:#0b0f14ee;z-index:80;display:none;align-items:center;justify-content:center;padding:16px');
    bx.innerHTML = '<div style="max-width:min(92vw,420px);text-align:center">'
      + '<img id="pimgprev" alt="صورة العرض" style="width:100%;border-radius:14px;display:block">'
      + '<div style="display:flex;gap:8px;margin-top:10px">'
      + '<a id="pimgget" download="laqta-offer.png" style="flex:1;background:#16233f;color:#fff;border-radius:12px;padding:12px;font:800 14px system-ui;text-decoration:none">حمّل الصورة</a>'
      + '<button type="button" id="pimgclose" style="flex:0 0 auto;background:#1b2027;color:#f2efe6;border:1px solid #2a3038;border-radius:12px;padding:12px 16px;font:700 14px system-ui">إغلاق</button>'
      + '</div><div style="color:#9fb0c3;font:600 12px/1.7 system-ui;margin-top:8px;direction:rtl">على الموبايل: اضغط مطوّلاً على الصورة ← «حفظ في الصور» لو التحميل ما اشتغلش.</div></div>';
    document.body.appendChild(bx);
    bx.querySelector('#pimgclose').onclick = () => { bx.style.display = 'none'; };
    bx.addEventListener('click', (e) => { if (e.target === bx) bx.style.display = 'none'; });
  }
  const drawOfferCard = () => {
    const it = curItem || {};
    const W = 1080, H = 1350;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const RTL = 'system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif';
    const price = +it.p || 0, old = +it.o || 0;
    const pct = (old > price && old > 0) ? Math.round((old - price) / old * 100) : 0;
    const store = (it.sn && /[\u0600-\u06FF]/.test(it.sn)) ? it.sn : (storeName(it.s) || it.sn || it.s || 'المتجر');
    const url = 'https://mostafaheshameg.github.io/apps/laqta/?p=' + encodeURIComponent(it.id || '');
    /* a shop prefixes its titles with shelf words, not brand names: «OUTDATED polo shirt»
       is a polo shirt, and the word on the picture has to be the product */
    const cleanTitle = (t) => {
      let out = String(t || 'عرض').replace(/\s+/g, ' ').trim();
      const junk = /^(outdated|sale|new|hot|offer|deal|promo|bestseller|best seller|limited|free shipping|clearance)\b[\s:·\-–—]*/i;
      for (let i = 0; i < 4 && junk.test(out); i++) out = out.replace(junk, '');
      return out.trim() || String(t || 'عرض');
    };
    c.fillStyle = '#f5f3ef'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#16233f'; c.fillRect(0, 0, W, 170);
    c.textAlign = 'right';
    c.fillStyle = '#ffffff'; c.font = '800 62px ' + RTL;
    c.fillText('لقطة', W - 56, 106);
    c.font = '600 26px ' + RTL; c.fillStyle = '#c8d3e6';
    c.fillText('عروض وتخفيضات مصر', W - 56, 146);
    const finish = () => {
      /* the badge is the thing that stops a thumb: a filled circle with the percentage, not a
         line of small red text under the price */
      if (pct > 0) {
        const cx = W - 150, cy = 250, r = 92;
        c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2);
        c.fillStyle = '#b42318'; c.fill();
        c.textAlign = 'center'; c.fillStyle = '#ffffff'; c.font = '800 54px ' + RTL;
        c.fillText(pct + '%', cx, cy + 18);
        c.textAlign = 'right';
      }
      const title = cleanTitle(it.t).slice(0, 90);
      c.fillStyle = '#121615'; c.font = '800 42px ' + RTL;
      /* the title's height is measured before anything is drawn under it: two lines fit the
         space between the picture and the price, and the price moves down instead of the
         second line being clipped at the bottom */
      const maxW2 = W - 112;
      const words = title.split(' ');
      const rows = []; let line = '';
      for (const w of words) {
        const test = line ? line + ' ' + w : w;
        if (c.measureText(test).width > maxW2 && line) { rows.push(line); line = w; if (rows.length === 2) break; }
        else line = test;
      }
      if (line && rows.length < 2) rows.push(line);
      const lineH = 56, top2 = 948;
      rows.forEach((r, i) => c.fillText(r, W - 56, top2 + i * lineH));
      const titleEnd = top2 + Math.max(1, rows.length) * lineH;
      /* the price sits in a fixed band at the bottom: a two-line title used to push it to 1250,
         and the store name then landed 20px under an 84px price — «جوميا» printed on top of
         «ج.م». The band is capped so the store line always has its own room. */
      const py = Math.min(Math.max(titleEnd + 170, 1140), 1200);
      c.fillStyle = '#067647'; c.font = '800 84px ' + RTL;
      c.fillText(money(price) + ' ج.م', W - 56, py);
      if (old > price) {
        /* the old price gets its own line above the new one: beside it the two numbers
           overlapped on a real render, and a picture with a smudged price is worse than a
           picture with one price */
        c.fillStyle = '#8a8f98'; c.font = '600 40px ' + RTL;
        const oy = py - 92;
        const otext = money(old) + ' ج.م';
        c.fillText(otext, W - 56, oy);
        const ow = c.measureText(otext).width;
        c.strokeStyle = '#8a8f98'; c.lineWidth = 3;
        c.beginPath(); c.moveTo(W - 56 - ow, oy - 13); c.lineTo(W - 56, oy - 13); c.stroke();
      }
      c.fillStyle = '#6b7280'; c.font = '700 32px ' + RTL;
      c.fillText(store, W - 56, Math.min(py + 72, 1300));
      const qr = new Image(); qr.crossOrigin = 'anonymous';
      const showCard = (blob) => {
        const u = URL.createObjectURL(blob);
        const box = document.getElementById('pimgbox');
        const prev = document.getElementById('pimgprev');
        const get = document.getElementById('pimgget');
        if (prev) prev.src = u;
        if (get) get.href = u;
        if (box) box.style.display = 'flex';
      };
      const done = () => {
        try {
          cv.toBlob(function (blob) {
            if (!blob) { noteLine('مش عارف أجهّز الصورة'); return; }
            let file = null;
            try { file = new File([blob], 'laqta-' + String(it.id || 'offer') + '.png', { type: 'image/png' }); } catch (e) { file = null; }
            const txt = (it.t ? String(it.t).slice(0, 80) + ' — ' : '') + money(price) + ' ج.م' +
                        (pct > 0 ? ' (خصم ' + pct + '٪)' : '') + ' · لقطة';
            /* the picture is the message: WhatsApp and the story sheet take the file itself, and
               the link still travels inside the QR and in the text. Where the browser cannot share
               files, the preview box with its download link is the answer. */
            if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
              try {
                navigator.share({ files: [file], title: 'لقطة — ' + money(price) + ' ج.م', text: txt + ' ' + url })
                  .catch(function (err) { if (!(err && err.name === 'AbortError')) showCard(blob); });
                return;
              } catch (e) {}
            }
            showCard(blob);
          }, 'image/png');
        } catch (e) { noteLine('مش عارف أجهّز الصورة'); }
      };
      qr.onload = () => { try { c.drawImage(qr, 56, Math.min(py + 20, 1140), 190, 190); } catch (e) {} done(); };
      qr.onerror = () => {
        c.fillStyle = '#6b7280'; c.font = '600 22px ' + RTL; c.textAlign = 'left';
        c.fillText('laqta', 56, 1250); c.textAlign = 'right';
        done();
      };
      qr.src = 'https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=' + encodeURIComponent(url);
      setTimeout(() => { if (!qr.complete) { try { qr.onerror(); } catch (e) {} } }, 4000);
    };
    /* the frame hugs the picture: a 4:5 box filled edge to edge beats a wide box with white
       bars on both sides, because the product is the only thing on the card worth looking at */
    const im = new Image(); im.crossOrigin = 'anonymous';
    /* 32px at least between the picture and the title, which is why the frame stops short */
    const maxW = W - 112, maxH = 700, top = 200;
    im.onload = () => {
      const r = Math.min(maxW / im.width, maxH / im.height);
      const w = Math.round(im.width * r), h = Math.round(im.height * r);
      const x = Math.round((W - w) / 2), y = top + Math.round((maxH - h) / 2);
      c.fillStyle = '#ffffff'; c.fillRect(x, y, w, h);
      c.drawImage(im, x, y, w, h);
      finish();
    };
    const direct = it.img || '';
    im.onerror = () => {
      /* Main 19:18: when the worker refused, this fell back to the shop's own URL — for 2b that
         is a 403 to every address but its own, so the card went back to a broken picture. The
         second chance is wsrv.nl, which fetches with its own address; the shop URL is never asked
         from the browser again. */
      if (im.src && im.src.indexOf('/img?u=') >= 0 && direct) {
        im.onerror = null;
        im.src = 'https://wsrv.nl/?url=' + encodeURIComponent(String(direct).replace(/^https?:\/\//, '')) + '&w=340&output=webp';
        return;
      }
      c.fillStyle = '#e7e3dc'; c.fillRect(56, top, maxW, maxH); finish();
    };
    im.src = direct ? ('https://laqta-push.mostafaheshameg.workers.dev/img?u=' + encodeURIComponent(direct)) : '';
  };
  if (!document.getElementById('pbuynote')) {
    const nb = document.createElement('div'); nb.id = 'pbuynote'; nb.className = 'buynote'; nb.hidden = true;
    const host = document.querySelector('#pview .js-buy') || document.querySelector('.js-buy');
    if (host && host.parentElement) host.parentElement.appendChild(nb);
  }
  const buyEls = document.querySelectorAll('.js-buy');
  const setBuy = (u0, pending) => {
    /* the affiliate link when this product has one, the shop's own link otherwise */
    const u = affUrl(it, u0);
    /* a bare domain is the shop's front page, not a product: it counts as no link */
    const isProduct = (x) => /^https?:\/\/[^\/?#]+\/.+/.test(String(x || ''));
    const ok = !!(u && u !== '#' && isProduct(u));
    buyEls.forEach(a => { a.href = ok ? u : '#'; a.style.display = (ok || pending) ? '' : 'none'; });
    /* one store, one name: the raw store field can be the latin id, so prefer the Arabic label */
    const snLabel = (it.sn && /[\u0600-\u06FF]/.test(it.sn)) ? it.sn : (storeName(it.s) || it.sn || 'المتجر');
    document.querySelectorAll('.js-buytx').forEach(x => { x.textContent = ok ? ('اشتري من ' + snLabel) : (pending ? 'بنجيب لينك الشراء…' : 'اشتري من ' + snLabel); });
    const nb = document.getElementById('pbuynote');
    if (nb) { nb.hidden = ok || !!pending; nb.textContent = (ok || pending) ? '' : 'مفيش لينك مباشر للعرض ده عند المتجر'; }
  };
  setBuy(it.u || '', !it.u);
  /* a row read from the search record table carries no link at all, so the browse grid drew a
     dead buy button: the card page has the row's own link, and it is only accepted when it
     answers the same id, so a mismatch leaves the button off instead of pointing elsewhere */
  if (!it.u && typeof lqColdCard === 'function') {
    const wantId = it.id;
    lqColdCard(wantId).then(function (c) {
      if (!c || !c.u || curId !== wantId) return;
      setBuy(c.u, false);
    }).catch(function () {});
  }
  /* Main 07:31 18/12: links/bNNN.json does not exist in the tree at all (there is no links/
     directory, on the site or on the pin), so every product without its own link spent a request
     that could only 404. The card page above already tries the row's own link; a row that has none
     gets no buy button instead of a request that cannot succeed. */
  if (!it.u) setBuy('', false);
  hideEmptyRows(); setTimeout(hideEmptyRows, 60); setTimeout(hideEmptyRows, 400);
  pv.classList.add('open'); pv.setAttribute('aria-hidden','false');
  requestAnimationFrame(() => cta.classList.add('show'));
  pv.scrollTop = 0;
  document.body.style.overflow = 'hidden';
  try {
    if (wasOpen) history.replaceState({ lqProduct: it.id }, '');
    else { history.pushState({ lqProduct: it.id }, ''); lqPushed = 1; }
  } catch (e) {}
}
let lqPushed = 0;
function closeProduct(fromPop){
  const wasOpen = pv.classList.contains('open');
  pv.classList.remove('open'); pv.setAttribute('aria-hidden','true');
  cta.classList.remove('show');
  document.body.style.overflow = '';
  /* the row of recently opened products is behind this button: the reader came back to the home
     screen and the product they just looked at belongs at the front of it, with the «شوفته» mark
     on its own card (Main 18:38, 18:50) */
  try { renderSeen(); render(); } catch (e) {}
  /* the pushed entry goes with the sheet: closing it with «‹» or Escape must leave the history the
     way it was, or a second back would step over the page the reader came from */
  if (wasOpen && !fromPop && lqPushed) { lqPushed = 0; try { history.back(); } catch (e) {} }
}
document.getElementById('pback').addEventListener('click', closeProduct);
/* the phone's own back button lands here, not on a new page: the sheet closes and the section,
   the query and the scroll position behind it stay exactly as they were */
window.addEventListener('popstate', function () {
  try {
    if (!pv.classList.contains('open')) { lqPushed = 0; return; }
    lqPushed = 0;
    closeProduct(true);
  } catch (e) {}
});
/* a deploy can land while the tab is open. say it once per version, never mid-scroll and
   never on top of an open product page */
let lastScrollT = 0;
window.addEventListener('scroll', () => { lastScrollT = Date.now(); }, { passive: true });
function showNewVer(v){
  try { if (localStorage.getItem('laqta.newver') === v) return; localStorage.setItem('laqta.newver', v); } catch (e) {}
  const b = document.createElement('button');
  b.id = 'newver'; b.type = 'button';
  b.textContent = 'فيه نسخة جديدة من لقطة، دوس للتحديث';
  b.addEventListener('click', () => { try { b.remove(); } catch (e) {} location.reload(); });
  document.body.appendChild(b);
  setTimeout(() => { try { b.remove(); } catch (e) {} }, 15000);
}
function checkNewVer(){
  if (document.visibilityState !== 'visible') return;
  if (Date.now() - lastScrollT < 3000) return;
  const pv = document.getElementById('pview');
  if (pv && pv.classList.contains('open')) return;
  if (document.getElementById('newver')) return;
  fetch('./?vv=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => {
    const m = /const APPV\s*=\s*'([^']+)'/.exec(t || '');
    if (m && m[1] && m[1] !== APPV) showNewVer(m[1]);
  }).catch(() => {});
}
document.addEventListener('visibilitychange', checkNewVer);
document.getElementById('brandchipclear').addEventListener('click', () => setBrand(null));
document.getElementById('storechip').addEventListener('click', e => {
  if (e.target.closest('#storechipclear')) clearStoreFilter();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeProduct(); });
/* «السعر غلط؟»: one WhatsApp message with the product, the shop, the price and the link, so a
   correction costs the reader one tap and reaches the person who runs the app. No server, no
   form, nothing stored (Main 17:43). */
const WA_NUMBER = '201125852365';
/* the same test the page applies before it prints an old price: a discount of 85% or more, or an
   old price more than five times the price, is a broken number from the shop, not a saving. A
   message that quoted it said «قبل الخصم 141111» on a 12,700 phone (Main 18:14). */
function plausibleOld(it){
  try {
    const p = Number(it.p) || 0, o = Number(it.o) || 0;
    if (!(o > p) || p <= 0) return false;
    if (o > p * 5) return false;
    return ((1 - p / o) * 100) < 85;
  } catch (e) { return false; }
}
function wrongPriceHref(){
  const it = curItem;
  if (!it) return '';
  const url = location.origin + location.pathname + '?p=' + encodeURIComponent(it.id);
  const lines = [
    'السعر غلط في لقطة:',
    'المنتج: ' + (it.t || ''),
    'المتجر: ' + (it.sn || it.s || ''),
    'السعر عندنا: ' + it.p + ' ج.م' + (plausibleOld(it) ? ' (قبل الخصم ' + it.o + ' ج.م)' : ''),
    'الرابط: ' + url
  ];
  return 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(lines.join('\n'));
}
(function bindWrong(){
  const b = document.getElementById('pwrong');
  if (!b) return;
  const go = () => { const h = wrongPriceHref(); if (h) window.open(h, '_blank', 'noopener'); };
  b.addEventListener('click', go);
})();
document.querySelectorAll('.js-save').forEach(b => b.addEventListener('click', () => {
  const it = curItem; if (!it) return;
  savedToggle(it);
}));

document.getElementById('loadmore').addEventListener('click', () => {
  /* a section or a store is not 60 products: keep pulling the next batch of slots */
  /* the browse cursor counts the slots that have been READ, not the cards that were drawn. It
     used to be brItems.length, so every slot that resolved to no card (a cold row table, a row
     that is gone) left the cursor behind the list, and the walk ended as soon as the drawn cards
     caught up with the slot count: the tail of the section was never read, the number it stopped
     on moved with every load, and the last products never arrived at all */
  if (!query && (brCursor < brSlots.length || brMissed.length)) {
    const from = brCursor, next = brSlots.slice(from, from + 60);
    if (!next.length && !brMissed.length) { shown += 40; renderAll(); return; }
    /* the ids a previous click could not read come first: they are products the section holds
       and the screen does not, and they resolve as soon as their record arrives */
    const carried = brMissed; brMissed = [];
    let settled = false, tries = 0, todo = carried.concat(next), picked = [];
    const finish = () => {
      const missed = [];
      for (let i = 0; i < todo.length; i++) { const d = LQ.deal(todo[i]); if (d) picked.push(toCard(d)); else missed.push(todo[i]); }
      brBusy = false;
      /* a batch that comes back short is a cold row table, not the end of the section: read the
         ids that still have no row again instead of stepping past sixty products. After three
         tries these slots really carry no row, and the cursor steps past them so the button
         cannot spin for ever */
      if (missed.length && tries < 3) { tries++; todo = missed; brBusy = true; renderAll(); setTimeout(run, 400); return; }
      brCursor = from + next.length;
      if (missed.length) brMissed = brMissed.concat(missed);
      if (picked.length) brItems = brItems.concat(picked);
      shown = Math.min(brItems.length, shown + 40);
      renderAll();
    };
    const run = () => {
      settled = false;
      const guard = setTimeout(() => { if (!settled) { settled = true; finish(); } }, 2500);
      LQ.load(todo, () => { if (settled) return; settled = true; clearTimeout(guard); finish(); });
    };
    brBusy = true; run();
    return;
  }
  if (query && activeCat !== 'all' && engineLoaded >= engineAll.length
      && catTotal() > drawnCards && ACC_LIST && ACC_LIST.length) {
    /* every slot is read and the section still owes cards: the rest are the accessories on their
       own shelf under the grid. The button takes the reader there and says so, instead of doing
       nothing under a chip that promises more (Main 16/12 07:44). */
    try {
      const a = document.getElementById('accsec');
      if (a && !a.hidden) { a.scrollIntoView({ behavior: 'smooth', block: 'start' }); noteLine('الباقي ' + ar(ACC_LIST.length) + ' في شيل «إكسسوارات وأغطية» تحت'); return; }
    } catch (e) {}
  }
  if (query && engineAll.length > engineLoaded) {
    /* a type filter can eat a whole chunk, so "more" keeps pulling slots until 40 new
       cards survive, up to the 2000-slot ceiling the first page uses */
    /* a section walks the whole answer: «عرض المزيد» stops only when the slots run out */
    if (activeCat !== 'all' && catTotal() > drawnCards && engineLoaded >= secWalkCap)
      secWalkCap = Math.min(engineAll.length, secWalkCap + SECWALK_MAX);
    const want = engineItems.length + 40, cap = (activeCat !== 'all')
      ? Math.min(engineAll.length, secWalkCap) : Math.min(engineAll.length, 2000);
    const done = () => {
      shown = Math.min(engineItems.length, shown + 40);
      /* «معروض 70 من 982» was a lie the button then denied: the index counts every row that
         carries the word, cases and covers included, and only the products that survive the
         filter are drawn. The walk has just read the last slot, so the drawn cards are the
         answer — state that, and let the end of the list say it is the end */
      if (engineLoaded >= Math.min(engineAll.length, (activeCat !== 'all') ? secWalkCap : 2000)) {
        /* the last slot has been read. The total stays the engine's: rewriting it to the drawn
           count turned «معروض 70 من 982» into «معروض 70 من 70» the moment the reader pressed
           «عرض المزيد», and the number they had just read was suddenly wrong */
        engineWalked = true;
      }
      syncPlan(engineItems); render();
      /* the rows just read change what each section can draw: the bar is recounted, not left at
         the number the first page produced */
        try { paintPillsForQuery(true); } catch (e) {}
      /* the line must be able to change the moment the answer is here: a queued «بنجهّز البحث…»
         kept the counter on that sentence while thirty-six cards sat under it */
      try { const gc0 = document.getElementById('gridcount'); if (gc0) { cntState.delete(gc0); } } catch (e) {}
      prefetchSlots(engineLoaded, engineLoaded + 60);
    };
    const step = () => {
      const next = engineAll.slice(engineLoaded, Math.min(engineLoaded + 60, cap));
      if (!next.length) { done(); return; }
      engineLoaded += next.length;
      LQ.load(next, () => {
        if (!query) return;
        /* the section the reader is in is a view filter, not a different answer: the rows pulled
           here are filtered the same way the first page was, or «عرض المزيد» would pour another
           section's cards under the section's name (Main 16:55) */
        engineItems = secRows(accFilter(engineCollect(engineAll.slice(0, engineLoaded)), query));
        if (engineItems.length < want && engineLoaded < cap) { step(); return; }
        done();
      });
    };
    step();
    return;
  }
  shown += 40; renderAll();
});
/* a checkout price the store itself publishes: kenzz gives promo_price + a code,
   jumia and rayashop give an extra-percent label. Never a number we compute. */
let PROMO = Object.create(null), promoAsked = 0;
/* the products sitting at the lowest price we have ever recorded, and how long that record is:
   the badge prints the window it was given, so a four-day record says four days and the same
   code says «30 يوم» the day the record is thirty days old */
let LOW = Object.create(null), LOWDAYS = 0, LOWTEXT = '', lowAsked = 0;
function lowText(days){
  if (days >= 30) return 'أقل سعر 30 يوم';
  if (days === 2) return 'أقل سعر يومين';
  if (days >= 2) return 'أقل سعر ' + ar(days) + ' أيام';
  return 'أقل سعر';
}
/* Main 14:40 18/12: «أعلى X% من متوسطه» — our own record, so it works on a first visit. mk_low
   writes hist/stats.json.gz as {id: percent under the product's own average}, only for rows at
   least 5% under it (2,659 rows, 18 KB gzipped). It loads after the cards, never before them. */
let STATS = null, statsAsked = 0;
function loadStats(){
  if (statsAsked) return; statsAsked = 1;
  fetch(catV('hist/stats.json.gz'), {cache: 'default'}).then(r => {
    if (!r || !r.ok || !r.body || typeof DecompressionStream === 'undefined') return null;
    try { return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json(); } catch (e) { return null; }
  }).then(d => {
    if (!d || typeof d !== 'object') return;
    STATS = d;
    try { render(); } catch (e) {}
  }).catch(() => {});
}
function statsBadge(id){
  if (!STATS) return '';
  const pct = STATS[id];
  if (!(pct >= 5)) return '';
  return '<span class="badge4" title="أقل من متوسط سعره">تحت المتوسط ' + ar(pct) + '٪</span>';
}
function loadLow(){
  if (lowAsked) return; lowAsked = 1;
  fetch(catV('hist/low.json'), {cache: 'default'}).then(r => r.ok ? r.json() : null).then(d => {
    if (!d || !d.ids || !d.ids.length) return;
    for (const id of d.ids) LOW[id] = 1;
    LOWDAYS = +d.days || 0;
    LOWTEXT = lowText(LOWDAYS);
    window.__low = { n: Object.keys(LOW).length, text: LOWTEXT, sample: Object.keys(LOW).slice(0,3) };
    try { render(); renderCheap(); } catch (e) {}
  }).catch(() => {});
}
function loadPromo(){
  if (promoAsked) return; promoAsked = 1;
  fetch('promo.json', {cache: 'default'}).then(r => r.ok ? r.json() : null).then(d => {
    if (!d) return; PROMO = d; render(); renderStoreTop();
  }).catch(() => {});
}
function promoLine(it){
  const p = PROMO[it.id]; if (!p) return '';
  if (p[0]) return '<div class="promo">خصم إضافي عند الدفع: ' + money(p[0]) + ' ج.م بدل ' + money(it.p) +
    (p[1] ? ' · كود ' + p[1] : '') + '</div>';
  return p[1] ? '<div class="promo">' + p[1] + ' عند الدفع</div>' : '';
}
/* ---- «أقوى عرض في كل متجر»: one strongest offer per store, from stores-top.json ---- */
/* two rows of tiles, then «عرض المزيد»: the strip sits above the grid, so every extra row it
   grows by after the first paint moves the grid down under the reader (that was the 0.27 CLS) */
let STTOP = [], sttopShown = 4, sttopCat = 'all', sttopQ = '';
const STORE_BY_ID = Object.create(null);
(DATA.stores || []).forEach(st => { STORE_BY_ID[st.id] = {sn: st.sn || st.n || st.id, c: st.c || '#334155', srch: st.srch || st.sn || st.n || st.id, u: st.u || ''}; });
/* every store in the catalogue, not only the ones with a best-offer card: a store with no card
   in the strip is still searchable, and its result is a tile that opens its products */
let STORES_ALL = [];
function buildStoresAll(){
  /* STORE_BY_ID was filled once at parse time, when DATA.stores was still empty, so it stayed
     empty for the whole session: cards then showed the store id while the strip above them
     showed «Cairo Shoes». fill it here, at runtime, and re-point every card list at it. */
  Object.keys(STORE_BY_ID).forEach(k => { delete STORE_BY_ID[k]; });
  (DATA.stores || []).forEach(st => { STORE_BY_ID[st.id] = {sn: st.sn || st.n || st.id, c: st.c || '#334155', srch: st.srch || st.sn || st.n || st.id, u: st.u || ''}; });
  STORES_ALL = (DATA.stores || []).map(st => {
    const nm = st.sn || st.n || st.id, srch = st.srch || nm;
    return {id: st.id, sn: nm, n: st.count || 0, c: st.c || '#334155', snN: snNorm(srch + ' ' + nm), snW: snNormW(srch + ' ' + nm)};
  });
}
/* one source for every shop name on every card: the registry, by store id */
function fixStoreNames(arr){
  (arr || []).forEach(it => {
    if (!it || !it.s) return;
    const st = STORE_BY_ID[it.s];
    if (st && st.sn) { it.sn = st.sn; if (st.c) it.sc = st.c; }
  });
}
function storeTile(s){
  return '<button class="card stile" data-store="' + s.id + '" data-sname="' + (s.sn || '').replace(/"/g, '&quot;') + '">' +
    '<span class="stic" style="background:' + s.c + '">' + (s.sn || '?').trim().charAt(0) + '</span>' +
    '<span class="stnm">' + s.sn + '</span>' +
    '<span class="stct">' + ar(s.n) + ' عرض</span></button>';
}
/* store names are matched the way people type them: same letters whatever the diacritics,
   alef/yeh/teh-marbuta spelling or spacing and punctuation. normalised once at load, so
   typing stays instant and nothing goes to the network. */
function snNorm(v){
  return String(v == null ? '' : v).toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}
function snNormW(v){
  return String(v == null ? '' : v).toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
function sttopCard(it){
  const st = STORE_BY_ID[it.s] || {};
  return {id: it.id, t: it.t || '', p: it.p, o: it.o || null, img: it.img || '',
          s: it.s, sn: st.sn || it.s, sc: st.c || '#334155', c: it.c || '', u: it.u || ''};
}
function renderStoreTop(){
  const sec = document.getElementById('sttop'); if (!sec || !STTOP.length) return;
  if (query) { sec.hidden = false; sec.classList.add('ghost'); } else { sec.classList.remove('ghost'); sec.hidden = !STTOP.length; }
  const cats = [];
  STTOP.forEach(x => { if (x.c && cats.indexOf(x.c) < 0) cats.push(x.c); });
  /* the strip is a block inside a section, so it stays inside it: a grocery page may not
     recommend a shop's strongest offer when that offer is underwear. The section wins over the
     strip's own chips; with no section chosen the chips still work. It is read first, before
     anything below uses it. */
  const secCat = activeCat && activeCat !== 'all' ? activeCat : '';
  const cat = secCat || sttopCat;
  const catsEl = document.getElementById('sttopcats');
  if (catsEl) catsEl.hidden = !!secCat;
  document.getElementById('sttopcats').innerHTML = ['all'].concat(cats).map(c =>
    '<button class="srt' + (c === sttopCat ? ' on' : '') + '" data-stcat="' + c + '">' +
    (c === 'all' ? 'كل المتاجر' : (CATNAME[c] || c)) + '</button>').join('');
  const q = snNorm(sttopQ);
  /* from the first letter of the name or of any word in it, never from the middle: «zara»
     must not answer «Desi Bazar Agro» */
  const hit = (x) => !q || String(x.snN || '').indexOf(q) === 0 || (' ' + String(x.snW || '')).indexOf(' ' + q) >= 0;
  const pick = STTOP.filter(x => (cat === 'all' || x.c === cat) && hit(x));
  /* the strip promises one offer per store, so it must show one: two shop ids can share a
     display name, and the same product can sit in two shops' best offers. keep the first
     (stores-top.json already sorts by the strongest saving) and drop the rest */
  const list = (function () {
    const seenShop = Object.create(null), seenProd = Object.create(null), out = [];
    for (const x of pick) {
      if (!x.img) continue;
      const c = sttopCard(x);
      const shop = (c.sn || c.s || '').trim();
      const prod = (c.t || '').trim().replace(/\s+/g, ' ').toLowerCase() + '|' + Math.floor(Number(c.p) || 0);
      if (seenShop[shop] || seenProd[prod]) continue;
      seenShop[shop] = 1; seenProd[prod] = 1; out.push(x);
    }
    return out;
  })();
  /* one card per store is applied above, before this counter, so «N متجر» is exactly the
     number of cards the strip would show with everything expanded */
  /* stores the strip has no offer card for: tiles only while searching, so the search reaches
     all 1,208 stores instead of the 905 that hold a best offer */
  let tiles = [];
  if (q) {
    const seen = Object.create(null);
    list.forEach(x => { seen[x.s] = 1; });
    tiles = STORES_ALL.filter(t => !seen[t.id] && (cat === 'all' || t.c === cat) && hit(t));
  }
  const total = list.length + tiles.length;
  paintCountEl(document.getElementById('sttopcount'), ar(total) + ' متجر');
  const sg = document.getElementById('sttopgrid');
  /* someone typing a shop name is looking for the shop, not for its offers: the tiles come
     first, and the offer cards fill what is left of the page */
  const tilesShown = Math.max(0, Math.min(tiles.length, sttopShown));
  const offersShown = Math.max(0, Math.min(list.length, sttopShown - tilesShown));
  sg.innerHTML = tiles.slice(0, tilesShown).map(storeTile).join('') +
                 list.slice(0, offersShown).map(x => cardHTML(sttopCard(x))).join('');
  revealImgs(sg, 4);
  const empty = !total;
  const emp = document.getElementById('sttopempty');
  if (emp) {
    emp.hidden = !empty;
    if (empty) emp.innerHTML = (secCat ? 'مفيش عروض في ' + (CATNAME[secCat] || secCat) + ' دلوقتي' : 'مفيش متجر بالاسم ده') +
      (q ? '<button type="button" id="sttopemptyclear">امسح البحث</button>' : '');
  }
  sg.hidden = empty;
  document.getElementById('sttopmorewrap').hidden = empty || total <= sttopShown;
  const qx = document.getElementById('sttopqx'); if (qx) qx.classList.toggle('on', !!sttopQ);
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-stcat]'); if (!b) return;
  sttopCat = b.getAttribute('data-stcat'); sttopShown = 4; renderStoreTop();
});
document.getElementById('sttopmore').addEventListener('click', () => { sttopShown += 8; renderStoreTop(); });
/* store search inside the strip: in-memory, 120ms debounce, no request and no URL change,
   and it never touches the main product search box */
function clearSttopQ(){
  const inp = document.getElementById('sttopq');
  if (inp) { inp.value = ''; inp.focus(); }
  sttopQ = ''; sttopShown = 12; renderStoreTop();
}
(function () {
  const inp = document.getElementById('sttopq'); if (!inp) return;
  let t = 0;
  const apply = () => { sttopShown = 12; renderStoreTop(); };
  inp.addEventListener('input', () => {
    sttopQ = inp.value || '';
    const qx = document.getElementById('sttopqx'); if (qx) qx.classList.toggle('on', !!sttopQ);
    clearTimeout(t); t = setTimeout(apply, 120);
  });
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); clearTimeout(t); apply(); }
    else if (e.key === 'Escape') { e.preventDefault(); clearTimeout(t); clearSttopQ(); }
  });
  const qx = document.getElementById('sttopqx'); if (qx) qx.addEventListener('click', clearSttopQ);
  const ec = document.getElementById('sttopemptyclear'); if (ec) ec.addEventListener('click', clearSttopQ);
})();
document.getElementById('sttopgrid').addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('.stile');
  if (t) {
    /* a store card promises that store's own offers, so it filters by the store id. Typing the
       name into the product search was wrong: the index holds product titles, not store names,
       so «Furvive» searched to «0 نتيجة» while its card claimed 2,016 عرض. */
    openStoreFilter(t.getAttribute('data-store'));
    return;
  }
  const sl = e.target.closest('.stlink');
  if (sl) { e.preventDefault(); e.stopPropagation(); openStoreFilter(sl.getAttribute('data-store')); return; }
  const b = e.target.closest('.card'); if (!b) return;
  openProduct(b.dataset.id);
});
function storeTopFailed(){
  const sec = document.getElementById('sttop'); if (!sec) return;
  if (query) { sec.hidden = false; sec.classList.add('ghost'); } else { sec.classList.remove('ghost'); sec.hidden = false; }
  /* the 880px on a phone is held for the tiles that are coming: if they never come the
     reader gets a big empty block and the grid a screen further down, so the reserve goes */
  /* the reserve is the same in both states: zeroing it moved the page under the reader */
  const note = sec.querySelector('.cheapnote'); if (note) note.hidden = true;
  ['sttopcats', 'sttopgrid', 'sttopmorewrap'].forEach(id => { const e = document.getElementById(id); if (e) e.hidden = true; });
  const c = document.getElementById('sttopcount');
  if (c) c.textContent = 'مش قادرين نحمّل عروض المتاجر';
}
function loadStoreTop(){
  if (storeTopAsked) return; storeTopAsked = 1;
  /* the CDN caches this for ten minutes, so it needs the same build stamp as the chunks:
     without it every publish showed yesterday's store strip */
  let stUrl = 'stores-top.json';
  try { stUrl = catV(stUrl); } catch (e) { /* catV is initialised after this runs */ }
  /* a request that never settles would hold the reserved height for good */
  const guard = setTimeout(() => { if (!STTOP.length) storeTopFailed(); }, 10000);
  fetch(stUrl, {cache: 'default'}).then(r => r.ok ? r.json() : null).then(d => {
    clearTimeout(guard);
    if (!d || !d.items || !d.items.length) { storeTopFailed(); return; }
    buildStoresAll();
    fixStoreNames(DATA.items); fixStoreNames(CHEAP.items || []);
    STTOP = d.items;
    fixStoreNames(STTOP);
    /* the grid was already drawn with the feed's own names by the time the strip lands: draw it
       again, or the ids stay on screen next to a strip that knows the real names */
    try { render(); } catch (e) {}
/* the first screen: two hundred finished cards ship in first.json, so the grid is filled from a
   single small file instead of waiting for the manifest, the row table and the first store pages */
try {
  fetch(catV('chunks/first.json'), {cache: 'default'}).then(r => r.ok ? r.json() : null).then(list => {
    if (!list || !list.length || BOOT_CARDS.length) return;
    if (query || activeCat !== 'all') return;
    BOOT_CARDS = list.slice(0, 20).map(toCard); BOOT_CARDS_CAT = 'all';
    try { renderAll(); } catch (e) { try { render(); } catch (e2) {} }
  }).catch(() => {});
} catch (e) {}
    /* snN is the normalised store name, computed once here so the filter is a plain substring */
    /* match the registry search string AND the name shown on the card: a store whose registry
       search is only its id (furviv) must still answer the name a person reads (Furvive) */
    STTOP.forEach(it => { const st = STORE_BY_ID[it.s] || {}; const nm = ((st.srch || '') + ' ' + (st.sn || '') + ' ' + (it.s || '')).trim(); it.snN = snNorm(nm); it.snW = snNormW(nm); });
    renderStoreTop();
  }).catch(() => { clearTimeout(guard); storeTopFailed(); });
}
let storeTopAsked = 0;
/* ---- first-paint priority: the search index goes first, the home extras queue behind ---- */
let searchFirstDone = false, homeExtrasStarted = false;
/* Main 11:06 19/12: the commission sits on 142 Jumia SKUs and only 29 of them are discounted, so
   none of them reached the first screen: the default order rewards a big discount and these run
   16-69%. This shelf shows those 29 under their own name. It is a labelled shelf, not a claim
   about the biggest saving, and it never shows an undiscounted row — the name says «عروض». */
function loadJumiaDeals(){
  if (window.__lqJumiaBusy) return;
  window.__lqJumiaBusy = 1;
  fetch(catV('jumia-deals.json'), {cache: 'default'})
    .then(r => r.ok ? r.json() : null)
    .then(d => {
      const items = (d && d.items) || [];
      const sec = document.getElementById('jumiashelf');
      const grid = document.getElementById('jumiagrid');
      if (!sec || !grid) return;
      if (!items.length) { sec.hidden = true; return; }
      grid.innerHTML = items.map(x => cardHTML(x, { shelf: true })).join('');
      const note = document.getElementById('jumianote');
      if (note) note.textContent = ar(items.length) + ' عرض · مرتبة بالمبلغ الموفَّر';
      sec.dataset.ready = '1';
      sec.hidden = !!query;
    })
    .catch(() => {});
}
function startHomeExtras(){
  if (homeExtrasStarted) return; homeExtrasStarted = true;
  loadPromo(); loadStoreTop(); loadLow(); loadJumiaDeals();
}
function deferHomeExtras(){
  let n = 0;
  const tick = () => {
    if (searchFirstDone || n >= 100) return startHomeExtras();
    n++; setTimeout(tick, 400);
  };
  setTimeout(tick, 1200);
}
function startSearchEarly(){
  const go = () => { try { engineBoot(); } catch (e) {} };
  if ('requestIdleCallback' in window) requestIdleCallback(go, {timeout: 900});
  else setTimeout(go, 120);
}

/* ---- sheets: saved, account, every store ---- */
const gv = document.getElementById('gview'), gbody = document.getElementById('gbody'), gtitle = document.getElementById('gtitle');
function openSheet(title, html){
  gtitle.textContent = title; gbody.innerHTML = html;
  gv.classList.add('open'); gv.setAttribute('aria-hidden','false'); document.body.style.overflow = 'hidden';
}
function closeSheet(){ gv.classList.remove('open'); gv.setAttribute('aria-hidden','true'); document.body.style.overflow = ''; try { renderSeen(); } catch (e) {} }
document.getElementById('gback').addEventListener('click', closeSheet);
document.getElementById('gclose').addEventListener('click', closeSheet);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

const SKEY = 'lq-saved-v1';
/* the nav said «المفضلة» and pointed at «#»: a link that looks like a way in and does nothing */
(function () {
  const ns = document.getElementById('navsaved');
  if (ns) ns.addEventListener('click', (e) => { e.preventDefault(); openSaved(); });
})();
function savedList(){ try { const v = JSON.parse(localStorage.getItem(SKEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function savedHas(id){ return savedList().some(x => x.id === id); }
/* the grid asks «is this one saved» for every card it draws: parsing the list forty times per
   render is what made the heart expensive, so the ids are read once and dropped on any change */
let _savedSet = null;
function savedIds(){ if (!_savedSet) { _savedSet = new Set(savedList().map(x => x.id)); } return _savedSet; }
/* the first screen can save an offer before this script runs: it writes the same key, and this
   hook drops the id cache so the real cards read the list the reader already has */
try { window.__lqClearSavedCache = function () { _savedSet = null; }; } catch (e) {}
/* the tab bar says how many offers are saved: a count that only appeared inside the sheet made
   the reader open it to find out whether anything was in there */
function paintSavedBadge(){
  const b = document.getElementById('savedbadge');
  if (!b) return;
  const n = savedIds().size;
  b.hidden = !n;
  b.textContent = n > 99 ? '99+' : ar(n);
}
/* after the declaration, not before it: calling this from above `let _savedSet` threw a TDZ error
   that the try/catch swallowed, so a page opened with saved offers showed no badge until the
   reader saved something in that session (Main 07:54) */
try { paintSavedBadge(); } catch (e) { console.error('laqta: saved badge', e); }
function savedToggle(it){
  const list = savedList();
  const i = list.findIndex(x => x.id === it.id);
  if (i >= 0) list.splice(i, 1); else list.unshift(it);
  try { localStorage.setItem(SKEY, JSON.stringify(list.slice(0, 200))); } catch (e) {}
  _savedSet = null;
  try { paintSavedBadge(); } catch (e) {}
  document.querySelectorAll('.js-save').forEach(x => x.classList.toggle('on', savedHas(curId)));
  return i < 0;
}
function openSaved(){
  const list = savedList();
  if (!list.length) return openSheet('محفوظاتي', '<div class="gempty">لسه مفيش حاجة محفوظة.<br>دوس على القلب في أي عرض وهتلاقيه هنا.</div>');
  openSheet('محفوظاتي', list.map(x =>
    '<div class="grow"><div><b>' + (x.t || '') + '</b><div class="sm">' + money(x.p) + ' ج.م' +
    (dealOff(x) ? ' بدل ' + money(x.o) : '') + (x.sn ? ' · ' + x.sn : '') + '</div></div>' +
    '<button class="gbtn" style="width:auto;margin:0" data-share="' + x.id + '">شارك</button>' +
    '<button class="gbtn" style="width:auto;margin:0" data-unsave="' + x.id + '">شيل</button></div>').join(''));
}
function openAccount(){
  const n = savedList().length;
  let user = null; try { user = JSON.parse(localStorage.getItem('lq-user') || 'null'); } catch (e) {}
  openSheet('حسابي',
    '<div class="grow"><div><b>' + ((user && user.name) || 'مستخدم لقطة') + '</b>' +
    '<div class="sm">' + ((user && user.email) || 'من غير حساب مسجّل') + '</div></div></div>' +
    '<button class="gbtn" id="acc-saved">محفوظاتي (' + ar(n) + ')</button>' +
    '<div class="grow" id="acc-notifstate"><div class="sm">' + pushStateLine() + '</div></div>' +
    '<button class="gbtn" id="acc-notif">' + (pushOn() ? 'الإشعارات مفعّلة' : 'فعّل الإشعارات') + '</button>' +
    '<button class="gbtn" id="acc-about">عن التطبيق · الإصدار ' + (window.LQ_BUILD || '2026.12') + '</button>' +
    '<button class="gbtn" id="acc-clear">مسح البيانات المحفوظة</button>');
}
function storeOfferCount(id){
  const c = (DATA.storeCounts && DATA.storeCounts[id]) || 0;
  return c;
}
let allShown = 40, allQ = '', allBand = 'all', allDisc = false;
const SBANDS = [['all','كل الأسعار',0,1e9],['s1','حتى 250',0,250],['s2','250–500',250,500],
                ['s3','500–1000',500,1000],['s4','1000–2000',1000,2000],['s5','2000+',2000,1e9]];
function openStores(){
  allShown = 40; allQ = ''; allDisc = false;
  renderStoresSheet();
}
/* the store sheet printed the pct the data carried, and that number drifts from the two prices
   the card shows: a shop's «أعلى خصم» read 49% while its own product was further off. Always
   compute it from o and p, the same pair every badge on the page uses */
function offOf(it){
  const o = +it.o, p = +it.p;
  if (!(o > 0) || !(p > 0) || o <= p) return 0;
  return Math.min(99, Math.round((1 - p / o) * 100));
}
function renderStoresSheet(){
  const band = (SBANDS.find(b => b[0] === allBand) || SBANDS[0]);
  const list = STTOP.filter(x => (!allQ || (STORE_BY_ID[x.s] ? STORE_BY_ID[x.s].sn : x.s).toLowerCase().indexOf(allQ) > -1)
    && x.p >= band[2] && x.p < band[3] && (!allDisc || offOf(x) >= 20));
  const rows = list.slice(0, allShown).map(x => {
    const nm = STORE_BY_ID[x.s] ? STORE_BY_ID[x.s].sn : x.s;
    const cnt = storeOfferCount(x.s);
    return '<div class="grow"><div><b>' + nm + '</b><div class="sm">أعلى خصم ' + ar(offOf(x)) + '٪ · ' +
      (cnt ? money(cnt) + ' عرض' : x.t || '') + '</div></div>' +
      '<button class="gbtn" style="width:auto;margin:0" data-store="' + x.s + '">شوف</button></div>';
  }).join('');
  const bandChips = SBANDS.map(b => '<button class="srt' + (b[0] === allBand ? ' on' : '') + '" data-band2="' + b[0] + '"><bdi dir="ltr">' + b[1] + '</bdi></button>').join('') +
    '<button class="srt' + (allDisc ? ' on' : '') + '" data-disc="20">خصم 20٪ أو أكتر</button>';
  openSheet('كل المتاجر (' + ar(list.length) + ')',
    '<input class="gsearch" id="allq" placeholder="دوّر على متجر بالاسم" value="' + allQ + '">' +
    '<div class="sortrow" style="margin-bottom:10px">' + bandChips + '</div>' + rows +
    (list.length > allShown ? '<button class="gbtn" id="allmore">عرض المزيد</button>' : ''));
}
gbody.addEventListener('click', e => {
  const u = e.target.closest('[data-unsave]');
  const sh = e.target.closest('[data-share]');
  if (sh) {
    const it = savedList().find(x => x.id === sh.dataset.share);
    if (it) {
      const u = location.origin + location.pathname + '?p=' + encodeURIComponent(it.id);
      const txt = (it.t || '') + ' — ' + money(it.p) + ' ج.م' + (it.sn ? ' عند ' + it.sn : '');
      if (navigator.share) { try { navigator.share({ title: 'لقطة', text: txt, url: u }).catch(() => {}); } catch (err) {} }
      else { try { navigator.clipboard.writeText(txt + ' ' + u); noteLine('اتنسخ اللينك'); } catch (err) { noteLine(u); } }
    }
    return;
  }
  if (u) { const id = u.dataset.unsave; const list = savedList().filter(x => x.id !== id); try { localStorage.setItem(SKEY, JSON.stringify(list)); } catch (err) {} openSaved(); return; }
  const st = e.target.closest('[data-store]');
  if (st) { closeSheet(); activeStore = st.dataset.store; activeCat = 'all'; setView('home', true); renderAll(); return; }
  const bd = e.target.closest('[data-band2]');
  if (bd) { allBand = bd.dataset.band2; allShown = 40; renderStoresSheet(); return; }
  const dc = e.target.closest('[data-disc]');
  if (dc) { allDisc = !allDisc; allShown = 40; renderStoresSheet(); return; }
  if (e.target.id === 'allmore') { allShown += 40; renderStoresSheet(); return; }
  if (e.target.id === 'acc-saved') { openSaved(); return; }
  if (e.target.id === 'acc-notif') {
    /* Main 21:47 18/12: the reader sees one sentence that is true right now, in the same place
       as the button that changes it - never a «متابع» they cannot see the basis of. */
    const run = (window.LQ && LQ.notify) ? LQ.notify() : Promise.resolve(false);
    Promise.resolve(run).then(function () {
      const st = document.getElementById('acc-notifstate');
      if (st) st.innerHTML = '<div class="sm">' + pushStateLine() + '</div>';
      const b = document.getElementById('acc-notif');
      if (b) b.textContent = pushOn() ? 'الإشعارات مفعّلة' : 'فعّل الإشعارات';
    }).catch(function () {});
    return;
  }
  if (e.target.id === 'acc-about') { gbody.insertAdjacentHTML('afterbegin', '<div class="grow"><div class="sm">لقطة — عروض وتخفيضات مصر · الإصدار ' + (window.LQ_BUILD || '2026.12') + '</div></div>'); return; }
  if (e.target.id === 'acc-clear') { try { localStorage.removeItem(SKEY); localStorage.removeItem('lq-user'); } catch (err) {} openAccount(); return; }
});
gbody.addEventListener('input', e => {
  if (e.target.id === 'allq') { allQ = e.target.value.trim().toLowerCase(); allShown = 40; renderStoresSheet(); const i = document.getElementById('allq'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
});
document.getElementById('sttopall').addEventListener('click', e => { e.preventDefault(); openStores(); });
const homeAll = document.getElementById('homeall');
if (homeAll) homeAll.addEventListener('click', e => { e.preventDefault(); openStores(); });

document.querySelectorAll('.tabbar .tab').forEach(t => {
  t.addEventListener('click', e => {
    e.preventDefault();
    const v = t.dataset.view;
    if (v === 'cheap') setView('cheap');
    else if (v === 'home') setView('home');
    else if (v === 'cats') { setView('home', true); const c = document.getElementById('cats'); if (c) c.scrollIntoView({behavior:'smooth', block:'start'}); }
    else if (v === 'search') { const q = document.getElementById('q'); if (q) q.focus(); }
    else if (t.dataset.tab === 'saved') openSaved();
    else if (t.dataset.tab === 'account') openAccount();
  });
});

paintSort();
setView(view, true);
render();
/* a direct product link has to survive a cold load: the record for that id can arrive
   seconds after the page, so one 60 ms shot left every shared product link dead */
if (URLP.get('p')) {
  const pid = URLP.get('p'); let ptries = 0; const info = { tried: 0 };
  /* a link that opens nothing and says nothing is worse than an error: after the index
     has had its chance, say on the page that this product is not there */
  /* a shared link to a product that left the catalogue is the one screen where «مفيش» is the
     whole answer: the row is gone, so its store and its neighbours are gone with it. tombs.jz
     keeps the id → store of every row a sold-out round pulled, so the page can offer three
     products that are still on sale from the same shop instead of a dead end. */
  const showAlternatives = (id) => {
    const v = PAGEV ? ('?v=' + PAGEV) : '';
    const unzip = r => {
      if (!r || !r.ok || !r.body || typeof DecompressionStream === 'undefined') return null;
      try { return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text().then(t => JSON.parse(t)).catch(() => null); }
      catch (e) { return null; }
    };
    fetch('tombs.jz' + v).then(unzip).then(map => {
      const sid = map && map[id];
      if (!sid) return;
      window.__lqLastStore = sid;
      const btn0 = document.querySelector('#pnotfound button');
      if (btn0 && storeName(sid)) btn0.textContent = 'شوف المتوفر من ' + storeName(sid);
      if (typeof LQ === 'undefined' || !LQ.store) return;
      let slots = [];
      try { slots = LQ.store(sid) || []; } catch (e) { slots = []; }
      if (!slots.length) return;
      const pick = slots.slice(0, 90);
      let settledAlt = false;
      const paint = () => {
        if (settledAlt) return;
        settledAlt = true;
        try {
        const out = [];
        for (const sl of pick) {
          let d = null; try { d = LQ.deal(sl); } catch (e) { d = null; }
          if (!d || !(+d.p > 0)) continue;
          if (d.av === false || d.av === 0) continue;
          out.push(toCard(d));
          if (out.length >= 3) break;
        }
        if (!out.length) return;
        const host = document.getElementById('pnotfound');
        if (!host) return;
        const box = document.createElement('div');
        box.setAttribute('style', 'margin-top:12px;text-align:right');
        box.innerHTML = '<div style="font:800 13px system-ui;margin-bottom:8px">بدائل متوفرة من ' + (storeName(sid) || 'نفس المتجر') + '</div>'
          + '<div class="altgrid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' + cardsHTML(out) + '</div>';
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'btn alt'; btn.textContent = 'شوف المتوفر';
        btn.style.marginTop = '10px';
        btn.onclick = () => { try { openStoreFilter(sid); } catch (e) {} };
        box.appendChild(btn);
        host.appendChild(box);
        } catch (e) {}
      };
      /* the row loader has no failure path: without this guard a batch it never answers leaves
         the «بدائل متوفرة» strip blank on the one page that needs it */
      setTimeout(paint, 2500);
      try { LQ.load(pick, paint); } catch (e) { paint(); }
    }).catch(() => {});
  };
  const sayMissing = () => {
    if (curId === pid || document.getElementById('pnotfound')) return;
    noteLine('المنتج ده مش موجود دلوقتي');
    const g = document.getElementById('grid');
    if (!g) return;
    const b = document.createElement('div');
    b.id = 'pnotfound';
    b.setAttribute('style', 'grid-column:1/-1;background:#1b2027;border:1px solid #2a3038;border-radius:12px;padding:12px 14px;font:600 13px/1.6 system-ui,-apple-system,sans-serif;color:#f2efe6;direction:rtl;text-align:center');
    /* the block used to promise «دي باقي النتايج» and then hold no cards at all, while the grid
       under it was the home feed: a promise the screen does not keep is worse than a plain
       sentence, so the text says only what is true and the button does something that works */
    b.textContent = 'المنتج اللي في اللينك ده مش موجود دلوقتي — ممكن يكون خلص من المتجر.';
    const st = document.createElement('button');
    st.type = 'button';
    st.setAttribute('style', 'display:block;margin:10px auto 0;background:#16233f;color:#fff;border:0;border-radius:10px;padding:10px 16px;font:800 13px system-ui');
    st.textContent = 'شوف المنتجات المتوفرة من نفس المتجر';
    st.onclick = function () {
      try {
        const sid = window.__lqLastStore;
        if (sid) openStoreFilter(sid);
      } catch (e) {}
    };
    b.appendChild(st);
    g.prepend(b);
    try { showAlternatives(pid); } catch (e) {}
  };
  const openWhenReady = () => {
    if (curId === pid) return;
    /* a product link lands on a page where nothing has been searched yet: without booting the
       engine the row table is empty and every row lookup answers null */
    try { engineBoot(); } catch (e) {}
    let sl = -1;
    try { if (window.LQ && LQ.slotOf) sl = LQ.slotOf(pid); } catch (e) { sl = -1; }
    if (sl >= 0) {
      /* the row is in the index but may not be loaded: fetch that one record, then open it */
      if (window.LQ && LQ.load) {
        try { LQ.load([sl], () => { if (curId !== pid) openProduct(pid); }); return; } catch (e) {}
      }
      openProduct(pid);
      return;
    }
    /* a cold link: the row was never loaded, so ask the id-map for it (one small file) */
    /* the row map needs the engine awake, and the record itself needs its page loaded */
    var st = (window.LQ && LQ.state) ? LQ.state() : { ready: false };
    if (!st.ready) { if (ptries++ < 60) { setTimeout(openWhenReady, 250); return; } }
    if (!info.tried) {
      info.tried = 1;
      lqColdCard(pid).then(function (card) {
        if (curId === pid) return;
        if (!card) { sayMissing(); return; }
        LQ_PD[pid] = card;
        openProduct(pid);
        if (curId !== pid) sayMissing();
      }).catch(function () { sayMissing(); });
      return;
    }
    if (ptries++ < 60) { setTimeout(openWhenReady, 250); return; }
    sayMissing();
  };
  setTimeout(openWhenReady, 60);
}
/* the index is what a visitor waits for: start it on the first paint instead of waiting
   for a keystroke, and hold the home extras (promo, stores-top) until it has answered */
/* Main 09:15 18/12: measured on the live page, the first paint was also asking for the search
   index (idx.bin, 299 KB) and the store strip (stores-top.json, 196 KB) — half a megabyte the
   first card does not need. Both wait for the first cards now, or for the reader's first touch,
   or 2.5 s at the outside; on a 400 kbps line that is most of the first three seconds. */
function afterFirstScreen(fn){
  let done = false;
  const run = () => { if (done) return; done = true; try { fn(); } catch (e) {} };
  ['pointerdown','keydown','touchstart','focusin'].forEach(e => document.addEventListener(e, run, {once:true, passive:true}));
  const tick = setInterval(() => {
    try { if (document.querySelector('#grid .card[data-id]')) { clearInterval(tick); setTimeout(run, 250); } } catch (e) {}
  }, 150);
  setTimeout(() => { try { clearInterval(tick); } catch (e) {} run(); }, 2500);
}
/* Main 10:51 18/12: the section's first ten cards are painted by the page itself now (index.html,
   before this file arrives), so there is nothing to fetch here at boot. A chip tapped inside a
   running app still paints them, in the click handler above. */
afterFirstScreen(() => { startSearchEarly(); });
afterFirstScreen(() => { deferHomeExtras(); });
/* the store offers sit in the first screen: fetch them at first paint instead of waiting for
   the search index to finish (203 KB is not a reason to leave the home page without them) */
afterFirstScreen(() => { loadStoreTop(); });
/* the commission shelf is 11 KB and belongs to the first screen, not to the extras that wait for a
   search to finish: loaded with the store strip, so a reader sees it without typing anything */
afterFirstScreen(() => { loadJumiaDeals(); });
}

/* ---- real catalogue: manifest + feed ---- */
/* the catalogue is 388 MB of slices, cards and history: it lives on the `data` branch of this
   repository and jsDelivr serves it, so the site branch stays small enough to publish. The ref
   is the commit, not the branch name: jsDelivr caches a branch for hours and would serve the
   previous round's slices under the new index. */
const DATA_CDN = 'https://raw.githubusercontent.com/mostafaheshameg/mostafaheshameg.github.io/1fd001c1d4ccc24a12d8b0d54a2c758508b02151/apps/laqta/chunks/';

/* the engine falls back to this pin when the site answers 200 with an empty body (Pages did
   exactly that on 2026-12-13 and the whole search died with it) */
try { window.LQ_CDN = DATA_CDN; } catch (e) {}
const CATBASE = (window.LQTA_DATA_LOCAL ? 'chunks/' : DATA_CDN);
/* the catalogue files are cached for ten minutes by the CDN, so their URL has to change with
   the build: the page reads its own build stamp off the search.js tag it loaded */
const PAGEV = (() => { try { const t = document.currentScript || document.querySelector('script[src*="app.js?v="]'); const m = t && /[?&]v=([^&]+)/.exec(t.src); return m ? m[1] : ''; } catch (e) { return ''; } })();
const catV = u => u + (PAGEV ? ((u.indexOf('?') < 0 ? '?' : '&') + 'v=' + encodeURIComponent(PAGEV)) : '');
function loadCatalogue(){
  /* the first screen needs the categories, the store names and forty cards. It was paying for
     every bookkeeping map the pipeline keeps: 2.3 MB decoded across the manifest and the feed,
     of which the page reads two keys. The lite files carry those two and fall back to the full
     ones if they are ever missing. */
  /* a failed CDN request used to leave a blank screen (2 of 8 fresh loads on the first CDN
     round). Each file now gets: the CDN with one retry after a short wait and a 9 s cap, then
     the same file from this site's own chunks/ (same data commit: the pin is the commit the
     site tree was built from), and only then the retry button. */
  const getJ = (u, withTimeout) => {
    const c = window.AbortController ? new AbortController() : null;
    const t = c ? setTimeout(() => { try { c.abort(); } catch (e) {} }, 9000) : 0;
    return fetch(catV(u), {cache: 'default', signal: c ? c.signal : undefined})
      .then(r => { clearTimeout(t); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); })
      .catch(err => { clearTimeout(t); throw err; });
  };
  const viaCdn = u => getJ(u).catch(err => { console.error('catalogue CDN try 1', err); return new Promise(ok => setTimeout(ok, 700)).then(() => getJ(u)); });
  const fromOrigin = u => { const rel = u.indexOf(DATA_CDN) === 0 ? 'chunks/' + u.slice(DATA_CDN.length) : u; return getJ(rel); };
  /* the site's own copy is the primary source of the catalogue and the CDN is an optional
     speed-up: jsDelivr refuses a package it considers too large (403 «Package size exceeded»),
     so it can never be the thing the page waits on. Every catalogue file is asked from this
     site first; the CDN is tried only when the own copy fails. */
  const get = u => {
    if (u.indexOf(DATA_CDN) !== 0) return getJ(u);
    window.__lqFellBack = true;
    return fromOrigin(u).catch(err => { console.error('catalogue origin failed, trying the CDN', err); return viaCdn(u); });
  };
  const pick = (lite, full) => get(lite).catch(() => get(full));
  /* the first frame must not wait out a CDN refusal: jsDelivr answers 403 for a package it
     considers too large, and the reader sat on an empty grid for 45 seconds while the CDN was
     asked, retried and only then fell back. The two files that gate the first frame are asked
     from the CDN and from this site's own copy at the same time, and the first answer wins.
     Everything else stays CDN-first, so the origin is never asked for the whole catalogue. */
  /* the two files that gate the first frame are no longer raced: asking the CDN as well bought
     forty kilobytes of duplicate download on every first load, and the own copy answers first
     anyway. They are fetched once, from the site, like every other catalogue file. */
  return Promise.all([
    pick(CATBASE + 'manifest-lite.json', CATBASE + 'manifest.json'),
    pick('feed-lite.json', 'feed.json'),
    Promise.resolve(null),   /* cheap.json (56 KB) is read after the first paint: see below */
    Promise.resolve(null),   /* dupes.json is read after the first paint: see below */
    /* the jumia SKU -> JForce link map (Main 10:25): it was shipped and never read */
    fetch('aff.json?v=' + (window.LQ_BUILD || '1'), {cache: 'default'}).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch(catV('store_alias.json'), {cache: 'default'}).then(r => r.ok ? r.json() : null).catch(() => null),
    /* 3.6 KB, and it decides whether the «جديد النهاردة» chip exists at all */
    fetch(catV('chunks/new.json'), {cache: 'default'}).then(r => r.ok ? r.json() : null).catch(() => null)
  ]).then(([man, feed, cheap, dupes, aff, aliasMap, nd]) => {
    try { window.__LQND = (nd && nd.n) ? { n: nd.n, d: nd.d, ids: nd.ids || [] } : null; } catch (e) {}
    STORE_ALIAS = aliasMap || Object.create(null);
    try { window.STORE_ALIAS = STORE_ALIAS; } catch (e) {}
    /* Main 08:39 19/12: the map is here now, so resolve the store in the URL again. The state
       lives in the app's own block, so the work happens there through this hook. */
    try { if (window.__lqReapplyStoreAlias) window.__lqReapplyStoreAlias(); } catch (e) { console.error('laqta: store alias after catalogue', e); }
    /* the catalogue is here: the waiting strips may take their place */
    try { document.documentElement.classList.remove('lq-boot'); document.body.classList.remove('lq-boot'); } catch (e) {}
    try { window.__LQAPPREADY = 1; } catch (e) {}
    try { _savedSet = null; } catch (e) {}
    if (!man || !feed) throw new Error('catalogue unavailable');
    DUPES = Object.create(null);
    /* Main 19:09: dupes.json is 27 KB the first screen never reads — it only folds a repeated
       offer, and the home cards come from first40.json. It is asked at the first idle moment and
       the grid is redrawn once it lands. */
    try {
      whenIdle(() => {
        fetch(catV('dupes.json'), {cache: 'default'}).then(r => r.ok ? r.json() : null)
          .then(d => { if (d && typeof d === 'object') { DUPES = d; try { render(); } catch (e) {} } })
          .catch(() => {});
      });
    } catch (e) {}
    AFF = (aff && typeof aff === 'object') ? aff : Object.create(null);
    /* the sheet may have been painted before this file landed: put the affiliate link on the
       button the reader is looking at, without waiting for the next product */
    try {
      document.querySelectorAll('.js-buy').forEach(a => {
        const better = affUrl(null, a.getAttribute('href'));
        if (better && better !== a.getAttribute('href')) a.setAttribute('href', better);
      });
    } catch (e) {}
    DATA.cats = man.cats || [];
    DATA.stores = man.stores || [];
    DATA.total = man.total || 0;
    DATA.catCounts = (man.counts && man.counts.cat) || man.counts || {};
    try {
      window.__LQBANDS = man.bands || Object.create(null); BANDSINFO = window.__LQBANDS;
      /* the chips may have been drawn from the first frame's prices before this file landed:
         drop the memo key so the next render rebuilds them from the published edges */
      window.__bandKey = null;
    } catch (e) {}
    /* Main 09:10 18/12: manifest-lite no longer carries counts.store — it was the same number as
       stores[].count for all 1,173 stores (measured), so the page rebuilds it here instead of
       downloading it twice. */
    DATA.storeCounts = (man.counts && man.counts.store) || Object.fromEntries((DATA.stores || []).map(st => [st.id, st.count || 0]));
    DATA.storeDistinct = (man.counts && man.counts.storeDistinct) || {};
    DATA.storeCount = Object.keys((man.counts && man.counts.store) || {}).length || (DATA.stores || []).length;
    DATA.updated = man.updated;
    DATA.items = feed.items || [];
    /* Main 19:34: cheap.json is 56 KB and the first screen never reads it — it answers the
       «الأرخص» view only. It is asked at the first idle moment and the view is redrawn if the
       reader is already on it. */
    try {
      whenIdle(() => {
        fetch(catV('cheap.json'), {cache: 'default'}).then(r => r.ok ? r.json() : null)
          .then(c => { if (c && c.items) { CHEAP = c; try { if (typeof view !== 'undefined' && view === 'cheap') render(); } catch (e) {} } })
          .catch(() => {});
      });
    } catch (e) {}
    try { newDayPaint(); } catch (e) {}
    boot();
    /* «نبّهني»: the watch is compared every time the app opens — this is the first moment the
       catalogue is in memory and the comparison can mean anything */
    try { if (window.__lqNudgeCheck) window.__lqNudgeCheck(); } catch (e) {}
    /* Main 03:21 19/12: no automatic fetch of twins/idx.bin — 319 KB for a filter most visitors
       never press. The chip starts it on the first press. */
    try { if (window.__lqPaintTwinChip) window.__lqPaintTwinChip(); } catch (e) {}
    try { if (window.__lqPaintLastQ) window.__lqPaintLastQ(); } catch (e) {}
    /* and the worker that shows the notification was never registered: sw.js shipped with the
       push listener, the click handler and the offline cache, and the browser had no worker at
       all, so a price drop could never reach the phone */
    try {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
      }
    } catch (e) {}
  });
}
/* the grid is empty until the catalogue lands, and an empty grid on a slow connection reads as
   a broken app: draw the loading state now, not when the data arrives */
try { render(); } catch (e) {}

/* a download that is not needed to answer the first search waits for an idle moment: the
   search and the ads are already using the connection */
function whenIdle(fn){
  try {
    if (window.requestIdleCallback) return requestIdleCallback(fn, {timeout: 2500});
  } catch (e) {}
  return setTimeout(fn, 1500);
}
/* the engine reads its own index files, never the manifest: start it before the shell so a
   typed query does not wait behind a download it does not use */
try { engineBoot(); } catch (e) {}
function catalogueFailed(err){
  const g = document.getElementById('grid');
  if (g) g.innerHTML = '';
  const e = document.getElementById('empty');
  if (e) {
    e.hidden = false;
    e.innerHTML = '<div id="catfail">مش قادر أحمّل الكتالوج دلوقتي. اتأكد من النت وجرّب تاني.<br><button type="button" id="catretry" style="margin-top:10px;padding:10px 22px;border-radius:12px;border:0;background:#111;color:#fff;font:inherit;cursor:pointer">حاول تاني</button></div>';
    const bt = document.getElementById('catretry');
    if (bt) bt.addEventListener('click', () => {
      bt.disabled = true; bt.textContent = 'بحمّل…';
      loadCatalogue().then(() => { try { e.hidden = true; e.textContent = ''; } catch (x) {} }).catch(catalogueFailed);
    });
  }
  console.error(err);
}
loadCatalogue().catch(catalogueFailed);

/* ---- «نسّق لي طقم» screen ---- */
const fitEl = document.getElementById('fit');
function openFit(){
  fitEl.classList.add('open'); fitEl.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  /* the frame loads when the panel opens, not on every visit to the home page */
  const ff = document.getElementById('fitframe');
  /* the rebuilt fit tool runs on the push worker; its pieces open ?p=<id>, which now resolves
     a cold link, so the sheet can link straight into the catalogue */
  if (ff && !ff.getAttribute('src')) ff.setAttribute('src', 'https://laqta-push.mostafaheshameg.workers.dev/tryon-ui');
}
function closeFit(){
  fitEl.classList.remove('open'); fitEl.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}
document.getElementById('fitopen').addEventListener('click', openFit);
document.getElementById('fitback').addEventListener('click', closeFit);
window.addEventListener('message', e => { if (e.data && e.data.fit === 'close') closeFit(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeFit(); });

;

/* Main 21:26 17/12: a new worker taking control must not reload the page under the reader. The
   app ships several times a day, and the reload landed in the middle of someone's work. The new
   worker still claims the page, so the next visit and every file fetched from here on come from
   the current build; the page that is already open finishes on the engine it started with. */

;

/* Main 21:30 17/12: the 20px placeholder is worth a request only where the reader can see it. The
   first twelve cards of a render carry it inline; every card after that carries the address in
   data-lqip and gets its background when it comes within 300px of the screen. */
(function () {
  var lq = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    for (var i = 0; i < es.length; i++) { var e = es[i]; if (!e.isIntersecting) continue; paint(e.target); try { lq.unobserve(e.target); } catch (x) {} }
  }, { rootMargin: '300px' }) : null;
  function paint(el) {
    var u = el.getAttribute && el.getAttribute('data-lqip'); if (!u) return;
    try { el.style.backgroundImage = 'url("' + u + '")'; el.style.backgroundSize = 'cover'; el.style.backgroundPosition = 'center'; } catch (x) {}
    el.removeAttribute('data-lqip');
  }
  function scan(n) {
    if (!n || n.nodeType !== 1) return;
    if (n.matches && n.matches('img[data-lqip]')) (lq ? lq.observe(n) : paint(n));
    if (!n.querySelectorAll) return;
    var list = n.querySelectorAll('img[data-lqip]');
    for (var i = 0; i < list.length; i++) (lq ? lq.observe(list[i]) : paint(list[i]));
  }
  try { new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) { var add = ms[i].addedNodes; for (var j = 0; j < add.length; j++) scan(add[j]); } }).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
})();

;

/* Main 22:00 17/12: a search that never answers must not leave «بنجهّز البحث…» on the screen for
   ever. Eight seconds after the first keystroke, if nothing has been drawn, the page says so in
   one line and offers a retry instead of pretending to be busy. */
(function () {
  var t = null, started = 0, reqBase = 0;
  /* Main 23:30 17/12: «حاول تاني» used to reload the page, and the URL after a search is still
     ?cb=… with no q in it, so the reload threw the search away and put the catalogue back. It
     retries the same question in the same page now: the engine forgets the words that died and the
     input handler runs the query again. A reload is left for the one case that has nothing to
     retry — no query on the screen — and it never happens while a request is still open. */
  function retrySearch() {
    try {
      var inp = document.getElementById('q');
      var g = document.getElementById('gridcount');
      var v = inp ? String(inp.value || '').trim() : '';
      if (!v || !(window.LQ && window.LQ.search)) { location.reload(); return; }
      if ((window.__lqInFlight || 0) > 0) return;
      if (window.LQ.resetPending) window.LQ.resetPending(v);
      if (g) g.textContent = 'بنجهّز البحث…';
      inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true }));
      started = Date.now();
      try { window.__lqLastData = started; } catch (e) {}
      reqBase = window.__lqReqCount || 0;
      if (t) clearTimeout(t);
      t = setTimeout(stuck, 8000);
    } catch (e) { location.reload(); }
  }
  function stuck() {
    try {
      var g = document.getElementById('gridcount'), grid = document.getElementById('grid');
      var txt = (g && g.textContent) || '';
      var cards = grid ? grid.querySelectorAll('.card:not(.sk)').length : 0;
      if (cards > 0) return;
      if (!/بنجهّز|بنجهز|…/.test(txt)) return;
      /* Main 23:07 17/12: a search that is still moving must never be called a failure. The clock
         runs from the last data that arrived, not from the keystroke, and nothing is said while a
         request is still open. */
      var last = window.__lqLastData || started || Date.now();
      /* Main 23:30 17/12: the real state of the engine is the loading flag it keeps itself, so the
         watchdog asks that first and the open-request count only as a second guard. */
      var st = null; try { st = (window.LQ && window.LQ.state) ? window.LQ.state() : null; } catch (e) { st = null; }
      if (st && st.loading) { t = setTimeout(stuck, 2000); return; }
      /* Main 02:04 18/12: a cold open of a ?q= link printed the failure line before the results
         arrived. The search had not started yet — the engine was still initialising — and the
         clock the watchdog reads had no stamp from this search at all. Nothing is said until the
         search has opened a request of its own; the clock starts at the keystroke (see the input
         handler), so eight quiet seconds mean eight quiet seconds of this search. */
      if ((window.__lqReqCount || 0) <= reqBase && Date.now() - (started || Date.now()) < 30000) { t = setTimeout(stuck, 2000); return; }
      if (Date.now() - last < 8000 || (window.__lqInFlight || 0) > 0) { t = setTimeout(stuck, 2000); return; }
      if (g) g.innerHTML = 'مش قادر أحمّل العروض دلوقتي — اتأكد من النت وجرّب تاني. <button type="button" id="qretry" class="pill">حاول تاني</button>';
      var b = document.getElementById('qretry');
      if (b) b.addEventListener('click', retrySearch);
    } catch (e) {}
  }
  document.addEventListener('input', function (ev) {
    var el = ev.target;
    if (!el || el.id !== 'q') return;
    if (t) clearTimeout(t);
    if (!String(el.value || '').trim()) return;
    started = Date.now();
    /* the progress clock belongs to this search from its first keystroke: without a stamp of its
       own the watchdog measured the gap since the last home-screen fetch and called a search that
       had not begun a failure */
    try { window.__lqLastData = started; } catch (e) {}
    reqBase = window.__lqReqCount || 0;
    t = setTimeout(stuck, 8000);
  }, true);
})();

// usage: node build_search.js [--write]   builds match/rows from up/dsc in manifest storeDiscShards order
const fs=require('fs'),zlib=require('zlib'),path=require('path');
/* the host each shop answers on most often; set before the card pages and pmap are written */
var HOSTOF = Object.create(null);
const {norm}=require('./search_core.js');
const UP=process.env.LAQTA_UP||'/downloads/deals/up';
const DSD=process.env.LAQTA_DSC||(UP+'/dsc');
const man=JSON.parse(fs.readFileSync(UP+'/manifest.json','utf8'));
/* a publish round used to rebuild this index from the same shards every 30 minutes: 70 of the
   80 seconds are spent reading and re-tokenising inputs that did not change. The build now
   stamps a fingerprint of its inputs; when the inputs are the same as the last build, there is
   nothing to rebuild and the round finishes in a second. */
function inputsPrint(){
  const parts = [];
  /* the build's own code is an input too: a rule change must rebuild even when the feeds did
     not move, or the round ships yesterday's index with today's rules in it. */
  try { parts.push('code:' + require('crypto').createHash('sha1').update(fs.readFileSync(__filename)).digest('hex').slice(0, 12)); } catch (e) {}
  /* the rule file is an input too: a new cat_fix rule must rebuild even when no feed moved, or a
     rule written at 20:10 ships nothing until something else changes */
  try { parts.push('rules:' + require('crypto').createHash('sha1').update(fs.readFileSync(path.join(__dirname,'cat_fix.json'))).digest('hex').slice(0, 12)); } catch (e) {}
  /* the id file is an input too, for the same reason */
  try { parts.push('idcat:' + require('crypto').createHash('sha1').update(fs.readFileSync(path.join(__dirname,'id_cat.json'))).digest('hex').slice(0, 12)); } catch (e) {}
  for (const f of fs.readdirSync(UP).sort()) {
    if (!/^(c-[a-z0-9-]+\.json|.*\.json\.br)$/.test(f)) continue;
    try { const st = fs.statSync(UP + '/' + f); parts.push(f + ':' + st.size + ':' + Math.round(st.mtimeMs)); } catch (e) {}
  }
  /* Main 16:17 19/12: the discount shards are an input too, and they were not in this fingerprint.
     A patch that rewrote 4,884 rows in apps/laqta/dsc changed nothing the build could see, so the
     round said «inputs unchanged» and shipped the old prices with a green gate. An input the
     fingerprint cannot see is an input that silently does not ship. */
  try {
    for (const f of fs.readdirSync(DSD).sort()) {
      if (!/\.json(\.br|\.gz)?$/.test(f)) continue;
      const st = fs.statSync(DSD + '/' + f); parts.push('dsc/' + f + ':' + st.size + ':' + Math.round(st.mtimeMs));
    }
  } catch (e) {}
  return require('crypto').createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 16);
}
const INPUTS = inputsPrint();
if (process.argv.includes('--write') && !process.argv.includes('--force') && man.buildInputs === INPUTS) {
  console.log('inputs unchanged since the last build (' + INPUTS + ') — nothing to rebuild');
  process.exit(0);
}
// catalogue chunks and dsc shards ship brotli-packed (build input only: the app fetches
// sb-* slices, rows.bin, pmap.json and manifest.json, never these)
function readJsonAny(p){
  if(fs.existsSync(p+'.br'))return JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(p+'.br')).toString('utf8'));
  if(fs.existsSync(p+'.gz'))return JSON.parse(zlib.gunzipSync(fs.readFileSync(p+'.gz')).toString('utf8'));
  return JSON.parse(fs.readFileSync(p,'utf8'));
}
// dsc shards ship brotli-packed (build input only, nothing on the site fetches them)
function readShard(n){
  const b=DSD+'/'+n;
  if(fs.existsSync(b+'.json.br'))return JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(b+'.json.br')).toString('utf8'));
  if(fs.existsSync(b+'.json.gz'))return JSON.parse(zlib.gunzipSync(fs.readFileSync(b+'.json.gz')).toString('utf8'));
  return JSON.parse(fs.readFileSync(b+'.json','utf8'));
}
const catName={};man.cats.forEach(c=>catName[c.id]=c.n);
/* the store registry (id -> name_ar / name_lat / domain / search) is the only source of the name
   a store shows. without it the manifest carried ids and host slugs on screen. */
const storeReg={};
try{
  const raw=JSON.parse(fs.readFileSync(path.join(__dirname,'..','apps','laqta','store_names.json'),'utf8'));
  (Array.isArray(raw)?raw:(raw.stores||raw.rows||[])).forEach(r=>{if(r&&r.id)storeReg[String(r.id)]=r;});
}catch(e){}
/* store pages: the manifest's u was empty for 912 shops. the data agent resolved their sites
   and every one of a random 40 answered 200, so an empty u is filled from that list, never
   invented here. */
const storeLinks={};
try{
  const raw=JSON.parse(fs.readFileSync(path.join(__dirname,'..','apps','laqta','store_links.json'),'utf8'));
  (Array.isArray(raw)?raw:(raw.rows||raw.stores||[])).forEach(r=>{if(r&&r.id&&r.u)storeLinks[String(r.id)]=String(r.u).trim();});
}catch(e){}
/* a store the registry only knows by its domain still needs something readable on screen:
   strip the TLD, turn separators into spaces, capitalise the words. this is not an invented
   brand name, it is the domain written out. a real name always wins over it. */
function prettyDomain(d){
  let h=String(d||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/^www\./,'').split('/')[0];
  if(!h)return '';
  h=h.replace(/\.(com|net|org|eg|store|shop|co|io|me|info|online|tech|site|app)(\.[a-z]{2})?$/,'');
  return h.replace(/[-_.]+/g,' ').replace(/\s+/g,' ').trim()
    .split(' ').map(w=>w?w.charAt(0).toUpperCase()+w.slice(1):w).join(' ');
}
function regName(id){
  const r=storeReg[String(id)];if(!r)return '';
  return String(r.name_ar||'').trim()||String(r.name_lat||'').trim();
}
function regSearch(id){
  const r=storeReg[String(id)];if(!r)return '';
  return String(r.search||'').trim()||regName(id);
}
/* one canonical store id per shop: the shards and the chunks disagree on dream2000 (dream2),
   and the manifest's count merges them, so the page asked for card pages that lived under the
   other id. Applied in both row readers so slots, card pages and counts speak one id. */
const CANON={'dream2':'dream2000'};
/* shops that may not be in the catalogue at all. elclan is a vape shop: its products are banned
   under 18 and have no place in an offers app used by every age, and the word list alone missed
   rows whose titles never say «vape». canvae is a byte-for-byte copy of ecadra's 7,042 handles —
   a mirror, not a second shop. */
const STORE_BLOCK = new Set(['elclan', 'canvae']);
/* listings held out until their link and price are confirmed (hayati: data 185, link opens another book at 150) */
const ITEM_BLOCK = new Set(['sh41a945ee','sh017504bc','b3123a97f','sh09a062c4','sh697b6c81','shfe4e2632','sh4a69cb58']);
/* reviewed from the source page and confirmed normal products (books, perfumes, earbuds, mouse pad, RC toy): the adult filter must not take them again */
const ADULT_OK_IDS = new Set(['sh0fe467d7','sh9777c959','sh0535b3f9','she7f35e08','shcebbfaec','sh542b8b5e','be984a8e0','r3fafcd79','sh8eb9a1dd']);
let STORE_BLOCKED = 0;
let PRICE_CRAZY = 0;   /* 4,294,967,295 piastres is a uint32 overflow, not a price */
/* name-level category corrections, applied to every row that enters the build: a shop that
   files its bras under «صحة وجمال» should not put underwear in beauty. First match wins. */
let CATFIX=[];
try{ CATFIX=(JSON.parse(fs.readFileSync(path.join(__dirname,'cat_fix.json'),'utf8')).rules||[])
  .map(r=>({c:r.c,re:new RegExp(r.re,'i'),s:(r.s?(Array.isArray(r.s)?r.s:[r.s]):null),from:(r.from||null)})); }catch(e){ CATFIX=[]; }
/* a rule can name the shops it holds for (s) and the sections it is allowed to move a row out of
   (from): a bookshop's books sit in auto because the source reads «العربية» as a car, while the
   same shop's real accessories must keep their own section */
/* a row the pipeline has looked at beats every title rule: the rule file guesses from a name,
   the id file is a decision about that product. It is read here so a rebuild cannot undo it
   (the 2026-12-14 reclass of 4,099 rows was thrown away by the title rules until it was). */
let IDCAT=new Map();
try{ const j=JSON.parse(fs.readFileSync(path.join(__dirname,'id_cat.json'),'utf8')); for(const r of (Array.isArray(j)?j:(j.rows||[]))){ if(r&&r.id&&r.c) IDCAT.set(r.id,r.c); } }catch(e){ IDCAT=new Map(); }
function catFix(r){ if(!r)return r; const forced=IDCAT.get(r.id); if(forced){ r.c=forced; return r; }
  if(!r.t)return r; const t=String(r.t), st=String(r.s||''), cur=String(r.c||'');
  for(const x of CATFIX){ if(x.s&&x.s.indexOf(st)<0)continue; if(x.from&&x.from.indexOf(cur)<0)continue;
    if(x.re.test(t)){ r.c=x.c; return r; } } return r; }
/* no adult products in this catalogue at all, in any section. This is an offers app that
   opens in a home in Egypt: «Black Leather Bondage Adult Sexy Toys BDSM» was filed under
   أطفال, and that is not a category mistake, it is the thing that gets an app pulled. The
   row is dropped from the index, the cards, the store pages and the strip — not moved. */
/* tightened 2026-12-12: the bare «فيب» matched فيبر/فيبا/ميكروفيبر, e-liquid matched CORELIQUID, nikotin matched niacinamide-nicotinic hair care, cock ring matched Peacock Ring, strap-on matched Strap One, whip matched whip foam/lipstick */
const ADULT = /(vape|vaping|(?<![\u0621-\u064A])فيب(?:ات|س)?(?![\u0621-\u064A])|سيجاره الكترونيه|سيجارة إلكترونية|\bبود\b|لايته|لايتة|nikotin|نيكوتين(?![اي])|(?<![a-z])e-?liquid|سحبه|سحبة|bondage|bdsm|sexy ?toys?|sex ?games?|flirt feather|(?<!uni[- ])\bsex\b|\bsex ?toys?\b|\bsextoy|sex ?aids?\b|adult ?toys?\b(?! and small)|adult ?sexy|\bvibrator|\bdildo\b|\berotic|\bfetish\b|\bkink\b|strap[- ]?on\b|\bhandcuffs?\b|\bwhips?\b(?! ?(?:foam|lipstick|mousse|curling|marshmallow|cream|blush|lip|collagen))|\banal\b|\bpenis\b|\bvagina\b|masturbat|(?<![a-z])cock ?ring|عطر جنسي|عطور جنسيه|العاب جنسيه|لعبه جنسيه|منشط جنسي|مثير جنسي|ملابس جنسيه|شهوان|كلبشه جنسيه)/i;
let ADULT_BLOCKED = 0;
const ADULT_IDS = new Set();
const ADULT_CAT = [];
function isAdult(r){
  if (!r || !r.t) return false;
  if (r.id && ADULT_OK_IDS.has(String(r.id))) return false;
  if (!ADULT.test(String(r.t))) return false;
  ADULT_BLOCKED++;
  /* one blocked product, one row out of the total: the same id is read from a shard and from a
     chunk, and counting it twice took 449 off a total that only lost 227 */
  const id = String(r.id || '');
  if (id && ADULT_IDS.has(id)) return true;
  if (id) ADULT_IDS.add(id);
  if (r.c) ADULT_CAT.push(String(r.c));
  return true;
}
const catIds=man.cats.map(c=>c.id);
const stores=Object.keys(man.counts.storeDiscShards);
const deals=[];
/* Main 12:53 19/12: the store-profile votes below used to count the section THIS build had
   already changed, so each round voted on the previous round's answer and ~600 rows moved
   between sections every build with no data change (fashion 183,989 <-> 184,585). The vote now
   reads the section the shards carried, taken once, before any pass touches a row. */
const SHARD_C=new Map();
/* the flattened title: diacritics, punctuation, dash shapes, Arabic digits and spacing are what
   a shop varies by accident. Computed here once per row so the browser never has to. */
function normKeyJs(v){
  return String(v == null ? '' : v)
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[\u0660-\u0669]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\u06F0-\u06F9]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[\u2013\u2014\u2212\u2010\u2011]/g, '-')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();
}
stores.forEach(s=>(man.counts.storeDiscShards[s]||[]).forEach(n=>{
  /* every row a card can show must have a slot: a row kept out of the index here was still
     browsable from the chunk files, and its product page opened on a slot that did not
     exist. nv stays on the row, so the price is still marked as unverified. */
  /* the discount shards carry dream2000's rows under two ids (dream2 for 3,626 of them), and
     the manifest's store count merges them: the store page asked for card pages that only
     existed under the other id. The row's own store id is the one that must be canonical, so
     the alias is applied here and slots, card pages and counts all speak the same id. */
  /* a row under five pounds is a broken price, not a product: «تحت 1500» filled its first page
     with 0 and 1 pound rows. They never reach the index. */
  readShard(n).forEach(r=>{ if(r&&(r.av===0||r.av===false)) return; if(!(Number(r&&r.p)>=5)) return; if(Number(r&&r.p)>5000000){ PRICE_CRAZY++; return; } if(r&&STORE_BLOCK.has(String(r.s||''))){ STORE_BLOCKED++; return; } if(r&&ITEM_BLOCK.has(r.id)) return; if(isAdult(r)) return; if(r&&CANON[r.s]) r.s=CANON[r.s]; deals.push(catFix(r)); });
}));
// every product the catalogue shows has to be findable: the discount shards hold only rows
// with a real discount (o > p), so a store page could list a product that search answered
// with zero for. The catalogue chunks carry every row, so the rows the shards left out are
// added here: priced, not a bank offer, not stale past STALE_DAYS.
const STALE_DAYS=Number(process.env.LAQTA_STALE_DAYS||14);
const have=new Set(deals.map(d=>d.id));
const nowMs=Date.now();
let plainAdded=0;
/* a store the manifest has never named still has to be readable on screen: «6901ca» is a shop
   id, not a name. the rows carry the product url, so the host is the best name the data itself
   can give, and a real name from an older manifest always wins over it. */
const hostByStore=new Map();
function storeNameFromHost(h){
  return h ? String(h).replace(/^www\./,'').replace(/\.(com|net|org|eg|store|shop|co|io|me|info|online)(\.[a-z]{2})?$/i,'') : '';
}
let priceUnverified = 0;
(man.chunks||[]).forEach(c=>{
  readJsonAny(path.join(UP,c.f)).forEach(r=>{
    if(r&&CANON[r.s]) r.s=CANON[r.s];
    if(r&&(r.av===0||r.av===false)) return;
    if(r&&r.s&&r.u&&!hostByStore.has(String(r.s))){ try{ hostByStore.set(String(r.s),new URL(String(r.u)).hostname) }catch(e){} }
    if(!r||!r.id||have.has(r.id))return;
    if(String(r.ty||'')==='bank')return;
    if(!r.p)return;
    if(!(Number(r.p)>=5))return;   /* a broken price, not a product */
    const v=Date.parse(r.v||'');
    if(isFinite(v)&&(nowMs-v)/86400000>STALE_DAYS)return;
    /* Main 15:28 19/12: a row whose old price was thrown away as junk (>70% off, a broken
       read of the previous price) carries `price_unverified`. It is counted here so the manifest
       says how many rows ship without a discount rather than inheriting a stale number. */
    if(r.price_unverified) priceUnverified++;
    if(isAdult(r)) return; have.add(r.id);deals.push(catFix(r));plainAdded++;
  });
});
console.log('plain rows added',plainAdded,'· price unverified',priceUnverified);
// a store can have no discount shard and still have rows. kenzz (10,457) and mazaya (118) are
// like that, and every one of their rows was written with store index 0 - "1010sh" - so the page
// asked for card pages cp-1010sh-147... that never existed and search fell back to the home cards.
// The stores the catalogue actually uses are appended after the existing ones, so no store that
// already has an index moves and the next rebuild rewrites only the rows that were wrong.
(function(){
  const known=new Set(stores), extra=new Set();
  deals.forEach(d=>{const s=String(d.s||'');if(s&&!known.has(s))extra.add(s);});
  try{fs.readFileSync(path.join(UP,'mp','slots.txt'),'utf8').split('\n').forEach(l=>{
    const t=l.indexOf('\t');if(t<0)return;const s=l.slice(t+1);if(s&&!known.has(s))extra.add(s);});}catch(e){}
  const add=Array.from(extra).sort();
  add.forEach(s=>stores.push(s));
  if(add.length)console.log('stores appended',add.join(','));
  /* a store id that no row carries any more (merged away, or a crawl that used a fragment of
     the domain) must not reach the index: pmap.stores, the store filter and the directory all
     read this array, and a dead id in it put the same shop in the strip twice. */
  /* the row store set comes from the rows this build actually holds, never from the previous
     manifest's card count: a shop whose rows never got a card page was dropped from the
     directory and its products became unreachable (dockland: 139 rows, no entry at all). */
  const rowStores=new Set(deals.map(d=>String(d.s||'')).filter(Boolean));
  if(rowStores.size){
    const gone=stores.filter(s=>!rowStores.has(String(s)));
    if(gone.length){
      console.log('stores dropped (no rows this round):', gone.join(','));
      const kept=stores.filter(s=>rowStores.has(String(s)));
      stores.length=0; kept.forEach(s=>stores.push(s));
    }
  }
})();
const sIdx={};stores.forEach((s,i)=>sIdx[s]=i);

const AUD_CODE={men:0,women:1,kids:2};
// bumped whenever the row shape changes, so the pipeline rebuilds an index built the old way
const INDEX_REV='nv1';
const match=Object.create(null);
// ---- stable row slots -----------------------------------------------------
// Row numbers used to be positions in the deal list, so one added product shifted every later row
// and every shard file changed (22 MB) on a rebuild that added a handful of rows. Slots are now
// append-only: a row keeps its number for good and a removed row leaves a tombstone, so a rebuild
// only rewrites the shards and card pages of the rows that actually changed.
/* one offer, one card — decided here, once, at build time. The browser used to collapse these
   while rendering, so the card count could change between two renders of the same screen and
   the page never settled. A row that repeats an offer (same shop, same price, same flattened
   title) is marked in dupes.json and never gets a slot. */
/* every row the index answers with must exist in a chunk file, or the engine promises a card
   the grid can never draw: 2,226 rows came in from the discount shards and were indexed while
   the chunk files never carried them, so «من 218» stood over 202 cards and sixteen ids opened
   nothing. The index is a view of the catalogue files, not a superset of them. */
(function(){
  const inChunks=new Set();
  (man.chunks||[]).forEach(c=>{ try{ readJsonAny(path.join(UP,c.f)).forEach(r=>{ if(r&&r.id) inChunks.add(String(r.id)); }); }catch(e){} });
  let cut=0;
  for(let i=deals.length-1;i>=0;i--){ if(!inChunks.has(String(deals[i].id))){ deals.splice(i,1); cut++; } }
  console.log('rows dropped (not in any chunk file): '+cut+' · chunk ids '+inChunks.size);
})();
const DUPES_OUT = Object.create(null);
/* the one number the round reports and the gate checks: rows in, rows removed, rows left */
const DEDUPE_STATS = {};
(function(){
  /* the key is hashed, not kept: 350k title strings in a map is another 100 MB on a box that
     already killed this build twice. Two 26-bit halves make a 52-bit key, so a collision is not
     a thing that happens. */
  const h32 = (str, seed) => {
    let h = seed >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h & 0x3ffffff;
  };
  const seen = new Set();
  const before = deals.length;
  let cut = 0, shortKept = 0;
  for (let i = deals.length - 1; i >= 0; i--) {
    const d = deals[i];
    const nt = normKeyJs(d.t);
    /* a brand name is not a product title. «Guess» at 1920 sat twice in one shop with two
       different product links, and folding them deleted a real offer: under three words a row
       is never a dedupe candidate and stays exactly as the shop listed it. */
    if (nt.split(' ').filter(Boolean).length < 3) { shortKept++; continue; }
    /* a row is only a repeat of another when the shop, the product link and the price all
       match: rgb-merch lists fourteen different designs under the same generic title and the
       design lives in the link, so a title-and-price key folded fourteen real offers into one
       card. the link keeps whatever tells a size or a SKU apart (its path, its query); only a
       trailing slash and the letter case are ignored. no link, no fold. */
    const raw = String(d.u || '').trim();
    const lm = /^(https?:\/\/)([^\/?#]+)([\s\S]*)$/i.exec(raw);
    /* only the host is case-folded: the path and the query are left exactly as the shop wrote
       them, because their case can point somewhere else. an empty link or a «#» placeholder is
       not a product link at all, and such a row is never folded. */
    const link = (!raw || raw === '#' || !lm) ? ''
      : lm[1].toLowerCase() + lm[2].toLowerCase() + lm[3].replace(/\/+$/, '');
    if (!link) { shortKept++; continue; }
    const k = String(d.s || '') + '|' + Math.round(Number(d.p) || 0) + '|' + link + '|' + nt;
    const hk = h32(k, 2166136261) * 67108864 + h32(k, 7);
    if (seen.has(hk)) { DUPES_OUT[d.id] = 1; deals.splice(i, 1); cut++; continue; }
    seen.add(hk);
  }
  DEDUPE_STATS.before = before; DEDUPE_STATS.removed = cut; DEDUPE_STATS.after = deals.length; DEDUPE_STATS.shortKept = shortKept;
  /* one number, one place: this line is what the gate checks against before - after */
  console.log('dedupe: before ' + before + ' · removed ' + cut + ' · after ' + deals.length + ' · titles under 3 words kept ' + shortKept);
  /* written from this build only. The old file used to be merged forward, so a row restored by
     a rule change stayed flagged as a duplicate and the page skipped it (index.html does
     `if (DUPES[it.id]) continue`): the file must describe the build that ships it. */
  fs.writeFileSync(path.join(UP, 'dupes.json'), JSON.stringify(DUPES_OUT));
})();
/* content first, shop second: a strong word in the title decides the section and the shop's own
   category is only the fallback. «Front Wing Primed Seat Toledo» and «Condenser For Jetour X95»
   sat in أزياء, a Samsung 43" TV in أجهزة منزلية, an Apple AirTag in أزياء, and Polo jeans in
   أجهزة منزلية — every one of them because the shop's category was inherited by the row. */
const STRONG=[
  /* furniture named after the television is furniture, not a screen: the bare «tv» word put
     every «Tv Unit» and every «ترابيزة تلفزيون» into electronics. «tv stand» is NOT in this rule:
     in this catalogue it is the wall bracket (NB P5 32-65 Inch Full Motion TV Stand), an
     accessory, and 63 rows would have gone to the home section as furniture. */
  ['home', /(tv\s*(unit|table|console|rack|bench)|media\s*unit|wall\s*unit|(وحدة|وحدات|ترابيزة|ترابيزه|طاولة|طاوله|رف|رفوف|مكتب|دولاب|كونسول)\s*(تلفزيون|تليفزيون|تلفزيونه|شاشة|شاشه|لابتوب|لاب\s*توب))/i],
  /* «Bumper Colouring» and «Bumper Dough Playdough Set» are not car parts: the bare word needs a
     car part next to it, or a front/rear in front of it */
  ['auto', /(seat\s+toledo|spoiler|\b(front|rear)\s+bumper\b|bumper\s+(cover|bracket|mount|support|reinforcement|grille|lip|fog)|brake|clutch\s*(master|slave|disc|cylinder|cover|oil|seal|plate|fork|bearing|pump|hose|cable)|condenser\s*(fan|radiator|unit|coil|core|drier)|فلتر\s*(زيت|هوا|هواء)|طقم\s*دبرياج|اكصدام|إكصدام|بستم|سلندر|مجنتك|pneumatic\s*(cylinder|valve|tool|pump|actuator|press)|hydraulic\s*(pump|cylinder|jack|hose|brake|steering|suspension|lift|motor)|كمبروسر|خرطوم\s*(مياه|ميه|بنزين|تكييف|فرامل|زيت|هوا|هواء))/i],
  ['phones', /(\btv\b|تلفزيون|تليفزيون|شاشه|شاشة|لابتوب|لاب\s*توب|\bموبايل\b|هاتف|airtag|سماعه|سماعة|راوتر|\brouter\b|ايفون|iphone)/i],
  ['fashion', /(\bjeans?\b|\bshirts?\b|\bdress(es)?\b|\bjackets?\b|بنطلون|قميص|فستان|جاكيت)/i],
];
/* a bookshop sells books whatever its titles say: «سلوكي على الهاتف» and «قصة القميص الأحمر» are
   books, and the phone/shirt words in them moved 18 of them out of كتب. A row a bookshop files
   under كتب stays there; the shop's other rows are still classified by content. */
const APPL=/(\u063a\u0633\u0627\u0644\u0629|\u063a\u0633\u0627\u0644\u0647|\u062b\u0644\u0627\u062c\u0629|\u062b\u0644\u0627\u062c\u0647|\u062f\u064a\u0628 \u0641\u0631\u064a\u0632\u0631|\u0628\u0648\u062a\u0627\u062c\u0627\u0632|\u062a\u0643\u064a\u064a\u0641|\u0633\u062e\u0627\u0646|\u0645\u064a\u0643\u0631\u0648\u0648\u064a\u0641|\u0645\u064a\u0643\u0631\u0648\u064a\u0641|\u0641\u0631\u0646 \u0643\u0647\u0631\u0628\u0627\u0626\u064a|\u0634\u0641\u0627\u0637|washing machine|refrigerator|dishwasher|air conditioner|microwave|water heater|freezer|air\s*fryer|\u0642\u0644\u0627\u064a[\u0629\u0647]\s*\u0647\u0648\u0627\u0626\u064a|\u0642\u0644\u0627\u064a\u0647\s*\u0647\u0648\u0627\u0626\u064a\u0647)/i;
const BOOKSHOPS=new Set(['albals','egyboo','bookbu','egbook','bookha','biblio','shorouk','booksp']);
/* Main 14:30 19/12: every rule below starts from the row's section as the SOURCE said it, never
   from the answer this build wrote last round. `c0` is that frozen source answer: unify_cats
   records it the first time it overwrites `c`, and from then on every round starts from the same
   place, so the numbers are a fixed point instead of a two-cycle. A row with no `c0` yet (first
   round after this change) starts from its current `c`, which freezes at that value. */
for(const d of deals){ if(d.c0) d.c = String(d.c0); }
for(const d of deals) SHARD_C.set(String(d.id), String(d.c||''));
/* Main 13:12 19/12: the store-profile votes must be a pure function of the titles. A section
   read from the row is the previous build's answer, so the vote counted its own output and the
   numbers had no fixed point: 183,989 -> 184,585 -> 183,989 on the same tree. This decides a
   section from the title alone and never looks at c. */
function titleSection(d){
  const t=String(d.t||'');
  if(APPL.test(t)) return 'home';
  for(const pair of STRONG){ if(pair[1].test(t)) return pair[0]; }
  return null;
}
(function contentFirst(){
  let moved=0; const byCat={};
  for(const d of deals){
    if(String(d.c||'')==='books' && BOOKSHOPS.has(String(d.s||''))) continue;
    const t=String(d.t||'');
    /* a dishwasher with a digital screen is still a dishwasher: the appliance word decides before
       the word شاشة can pull the row back into electronics */
    if(APPL.test(t)){ const cur0=String(d.c||'');
      /* only a row the source files as electronics or as an appliance is settled here: a toy
         washing machine in أطفال and a غسالة in أزيار keep their section */
      if(cur0==='phones'||cur0==='home'){ if(cur0!=='home'){ d.c='home'; moved++; byCat[cur0+'->home']=(byCat[cur0+'->home']||0)+1; } continue; } }
    let win=null;
    for(const pair of STRONG){ if(pair[1].test(t)){ win=pair[0]; break; } }
    if(!win) continue;
    const cur=String(d.c||'');
    if(cur===win) continue;
    /* a section already right by content is not second-guessed: kids keeps its own rule */
    if(cur==='kids') continue;
    d.c=win; moved++; byCat[cur+'->'+win]=(byCat[cur+'->'+win]||0)+1;
  }
  console.log('content first: moved '+moved+' · '+Object.keys(byCat).slice(0,6).map(k=>k+':'+byCat[k]).join(' '));
})();
/* «أطفال» is a section for children's products, not a copy of a shop's own filing. A shop
   that files its whole catalogue under kids put a 34-inch Xiaomi gaming monitor, a Lenovo
   Legion keyboard and a men's jacket in there. High precision, not coverage: a row stays in
   kids only when its own title says child (طفل · بيبي · baby · kids · junior · مدرسة · رضاعة ·
   عربة أطفال) and says nothing adult (رجالي · نسائي · حريمي · men's · women's), or when the
   shop itself is a children's shop (four rows in five are kids). Everything else goes back to
   the section the shop files most of its other rows under. */
/* a bookshop labels its children's shelf by age («Age 5+», «Young Adults»), not by the word
   «child»: 8,098 rows from مكتبة البلسام would have left the section for that reason alone */
const KIDS_SIG=/(طفل|اطفال|أطفال|بيبي|بيبى|رضاع|عربيه اطفال|عربة أطفال|مدرسه|مدرسة|حضانه|حضانة|baby|kids?|junior|children|toddler|infant|newborn|young\s+adult|age[sd]?\s*\d|\b\d{1,2}\s*\+|سن\s*\d|من\s*سن)/i;
/* an explicit adult marker beats even «the whole shop is a children's shop»: «LEGO Ages 18+»
   and a scooter «for adults» were still landing in أطفال because the shop was a toy shop */
const ADULT_SIG=/(رجالي|رجالى|نسائي|نسائى|حريمي|حريمى|men'?s|women'?s|ladies|lady|gentlemen|\badults?\b|for\s+adults?|ages?\s*1[89]\s*\+|18\s*\+|للبالغين|للبالغ|للكبار)/i;
(function kidsStrict(){
  /* Main 13:25 19/12: the vote counts only rows whose own title decided a section, and a row
     whose title decides nothing is not voted at all. Such a row then takes the store's dominant
     section when that store is single-section (70% of its signalled rows in one section), and
     «أخرى» otherwise. Nothing in this branch reads `c`: a section read from the row is the
     previous build's answer, and a vote over its own output has no fixed point. */
  const prof=new Map();
  for(const d of deals){ const s=String(d.s||''); const sig=titleSection(d);
    let o=prof.get(s); if(!o){o={n:0,cat:Object.create(null)};prof.set(s,o);}
    if(!sig) continue; o.n++; o.cat[sig]=(o.cat[sig]||0)+1; }
  const dom=o=>{ let best='other',bn=0; for(const k in o.cat){ if(o.cat[k]>bn){bn=o.cat[k];best=k;} }
    return {best:best, share:(o.n?bn/o.n:0)}; };
  let kept=0,moved=0,allKidsStores=0;
  for(const d of deals){
    if(String(d.c||'')!=='kids')continue;
    const st=prof.get(String(d.s||''));
    const shopIsKids = !!(st && st.n && (st.cat.kids||0)/st.n>=0.8);
    if(shopIsKids && !allKidsStores)allKidsStores=1;
    const t=String(d.t||'');
    const sig=KIDS_SIG.test(t), adult=ADULT_SIG.test(t);
    if((sig&&!adult)||(shopIsKids&&!adult)){kept++;continue;}
    /* a toy that cannot be in أطفال because its title says «for adults» is still a toy: sending
       it to the shop's biggest section put «LEGO for Adults» in أزياء, which reads worse than
       leaving it in kids. Toys go to «أخرى». */
    const TOY=/(lego|\btoys?\b|لعبه|لعبة|العاب|ألعاب|puzzle|بازل|مكعبات|\bgame\b)/i;
    const dm=st?dom(st):{best:'other',share:0};
    let best='other';
    if(!TOY.test(t) && dm.share>=0.7) best=dm.best;
    d.c=best; moved++;
  }
  console.log('kids strict: kept '+kept+' · moved out '+moved);
})();
/* رياضة كانت بتاخد كل حاجة من متجر رياضي: ميزان حرارة وأجهزة استنشاق من متجر أدوات صحية،
   عوامة مسبح، سكوتر. الصف بيفضل في رياضة لو عنوانه بيقول رياضة فعلاً، أو لو متجره متجر رياضي
   (٦٠٪ من صفوفه رياضة)؛ غير كده بيرجع للقسم اللي متجره بيحط فيه معظم صفوفه. */
const SPORT_SIG=/(رياض|جيم|مكمل|كرياتين|creatine|بروتين|protein|\bwhey\b|أحماض|amino|قبل التمرين|pre[\s-]?workout|\bbcaa\b|دمبل|dumbbell|بنش|\bbench\b|كيس ملاكمة|punching|شريط تمرين|مطاط|resistance|\brope\b|حبل|أثقال|اثقال|\bweight|لياقة|fitness|تمرين|تايكوندو|taekwondo|كاراتيه|karate|ملاكمة|boxing|واقي|protective|تزلج|skate|سباح|swim|عوامة|\bfloat\b|صفارة|whistle|سدادات|earplug|دراج|cycling|bicycle|\bbike\b|\badidas\b|\bnike\b|\bpuma\b|\breebok\b|under\s*armour|\bvenum\b|\bspeedo\b|\bsneaker|\bshoes?\b|\btrainers?\b|\bgym\b|كرة|كوره|\bball\b|football|soccer|basket|ركض|جري|running|\brun\b|دراج|cycling|bicycle|\bbike\b|سيكل|يوجا|\byoga\b|ملاكمة|boxing|سباح|\bswim|كاياك|kayak|قارب|\bboat\b|تجديف|paddle|تنس|tennis|بليارد|\bfitness\b|فيتنس|تمارين|دامبل|dumbbell|barbell|كيتل|kettle|jump\s*rope|سكيت|skate|تزلج|مضرب|racket|\bgoal\b|مرمى|أثقال|اثقال|\bweight|تردميل|treadmill|مشاية|elliptical|كارديو|cardio|بروتين|protein|\bwhey\b|مسبح|\bpool\b|عوامة|\bfloat\b|تمارين)/i;
(function sportsStrict(){
  /* Main 13:25 19/12: same vote as أطفال — only a row whose title decided a section votes, and
     a row whose title decides nothing takes the store's dominant section when the store is
     single-section (70%), «أخرى» otherwise. Never `c`. */
  const prof=new Map();
  for(const d of deals){const s=String(d.s||'');const sig=titleSection(d);
    let o=prof.get(s); if(!o){o={n:0,cat:Object.create(null)};prof.set(s,o);}
    if(!sig) continue; o.n++; o.cat[sig]=(o.cat[sig]||0)+1; }
  const dom=o=>{ let best='other',bn=0; for(const k in o.cat){ if(o.cat[k]>bn){bn=o.cat[k];best=k;} }
    return {best:best, share:(o.n?bn/o.n:0)}; };
  let kept=0,moved=0;
  for(const d of deals){
    if(String(d.c||'')!=='sports')continue;
    const t=String(d.t||'');
    if(SPORT_SIG.test(t)){kept++;continue;}
    const st=prof.get(String(d.s||''));
    if(st&&st.n&&(st.cat.sports||0)/st.n>=0.6){kept++;continue;}
    /* what leaves رياضة goes somewhere it makes sense: a garment or a shoe is clothing, a pool
       float or a nebulizer is not — «أخرى» is the honest answer for those, not the shop's shelf */
    const CLOTH=/(shirt|tee\b|t-shirt|pants|trouser|short|dress|jacket|hoodie|sock|glove|كوتشي|حذاء|قميص|بنطلون|تيشرت|جاكيت|شراب)/i;
    const dm=st?dom(st):{best:'other',share:0};
    d.c = CLOTH.test(t) ? 'fashion' : (dm.share>=0.7 ? dm.best : 'other'); moved++;
  }
  console.log('sports strict: kept '+kept+' · moved out '+moved);
})();
/* Main 16:34 19/12: a shop's own category path decides the section, directly. The first version
   learned the map from rows where a title also decided, which made it return whatever the title
   vote already said — a no-op by design, ~12 rows moved out of 13,012. The map is a human
   decision in tools/catmap.json now: a market like jumia is not a single-section shop, so the
   store vote means nothing there and the row's own path is the only real category we have.
   A row with no usable path keeps the title/store vote exactly as before. `product-page` and
   `ldjson` are the source of the read, not a category: treated as no path, fixed at the source. */
const CATMAP = (function(){ try { return JSON.parse(fs.readFileSync(path.join(__dirname,'catmap.json'),'utf8')); } catch(e){ return {byTop:{},byTop2:{},junk:[]}; } })();
(function catPathDecides(){
  const junk = new Set((CATMAP.junk||[]).map(x=>String(x).toLowerCase()));
  const byTop = CATMAP.byTop||{}, byTop2 = CATMAP.byTop2||{};
  let rows=0, moved=0, noPath=0;
  for(const d of deals){
    const raw = String(d.cat_path||'').trim();
    if(!raw) continue;
    const parts = raw.split('>').map(x=>x.trim()).filter(Boolean);
    if(!parts.length || junk.has(parts[0].toLowerCase())) { noPath++; continue; }
    const two = parts.length>1 ? (parts[0]+' > '+parts[1]) : '';
    const sec = (two && byTop2[two]) || byTop[parts[0]] || '';
    if(!sec) { noPath++; continue; }
    rows++;
    if(String(d.c||'')!==sec){ d.c=sec; moved++; }
  }
  console.log('cat_path decides: rows '+rows+' · moved '+moved+' · no usable path '+noPath);
})();
/* the id file is the last word. The heuristics above are name-level guesses and they moved a
   verified toy back to «أخرى» (the kids rule wants the word «طفل» in the title, and a LEGO box
   does not carry it), which is how 2,196 of 2,237 rows the pipeline had already checked never
   reached أطفال. A decision about the row beats a guess about its name, so this runs last. */
(function idCatLast(){ let n=0; for(const d of deals){ const f=IDCAT.get(d.id); if(f && String(d.c||'')!==f){ d.c=f; n++; } }
  /* Main 08:26: a screen, a keyboard or a cable is not a child's product, however the shop filed
     it. One rule over the whole section, not a row-by-row edit. A toy that happens to be called
     «كاميرا أطفال» or «تابلت تعليمي» stays: the toy word outranks the device word. */
  const DEVV=/(شاشه|شاشة|مونيتور|monitor|لابتوب|لاب\s*توب|laptop|كيبورد|keyboard|ماوس|mouse|تلفزيون|تلفاز|\btv\b|كابل|cable|hdmi|راوتر|router|كاميرا|camera|هارد|hard\s*disk|\bssd\b|بروسيسور|processor|\bram\b)/i;
  const TOYK=/(لعبه|لعبة|تعليمي|educational|\btoy\b)/i;
  let dev=0;
  for(const d of deals){ if(String(d.c||'')!=='kids') continue; const t=String(d.t||'');
    if(TOYK.test(t)) continue; if(DEVV.test(t)){ d.c='phones'; dev++; } }
  /* Main 09:05: a watch is not a child's product either. A Casio Baby-G was sitting in أطفال.
     A smartwatch or a fitness band is a device and goes to إلكترونيات; every other watch is
     worn, so it belongs to أزياء. Only the two sections that were named are read. */
  const SMARTW=/(ساع[ةه]\s*ذكي[ةه]|smart\s*watch|smartwatch|fitness\s*(band|tracker)|smart\s*band)/i;
  /* a stopwatch is a training tool, not something worn: «ساعة إيقاف» went to أزياء on the first
     run of this rule and had to be put back (Main 09:26) */
  const STOPW=/(إيقاف|ايقاف|ستوب|stop\s*watch|stopwatch|timer)/i;
  const WATCHW=/(ساع[ةه]|واتش|\bwatch\b)/i;
  let wF=0, wP=0, wS=0;
  for(const d of deals){ const c0=String(d.c||''); if(c0!=='kids'&&c0!=='sports') continue;
    const t=String(d.t||''); if(!WATCHW.test(t)) continue;
    if(STOPW.test(t)){ if(c0!=='sports'){ d.c='sports'; wS++; } continue; }
    if(SMARTW.test(t)){ d.c='phones'; wP++; } else { d.c='fashion'; wF++; } }
  if(wF||wP||wS) console.log('watch rule: '+wF+' to fashion · '+wP+' smartwatches to phones · '+wS+' stopwatches to sports');
  /* Main 09:27: a shirt is not an accessory. 64 rows of real clothing were sitting in إلكترونيات
     (babyGap tees, kids' pyjamas, «ARMANI EXCHANGE Keyboard T-Shirt», a cable knit polo). The
     nine rows that only wear a clothing word — knit Magsafe cases, Funko figures, a laptop bag,
     a knitted sleeve — stay where they are. */
  const CLOTHW=/(تيشيرت|تيشرت|قميص|بنطلون|كارديجان|بيجام|شورت|knit|shirt|pants|trouser|cardigan|pyjama|pajama|shorts)/i;
  const NOTCLOTH=/(case|cover|magsafe|funko|handbag|bag|شنطة|حافظة|كفر)/i;
  let cl=0;
  for(const d of deals){ if(String(d.c||'')!=='phones') continue; const t=String(d.t||'');
    if(!CLOTHW.test(t)||NOTCLOTH.test(t)) continue; d.c='fashion'; cl++; }
  if(cl) console.log('clothing out of phones: '+cl+' rows');
  if(n||dev) console.log('id_cat applied after the heuristics: '+n+' rows · kids devices to phones: '+dev);
  /* Main 21:03 17/12: a decision in the id file is final. The rules above are guesses about a
     name and they were pulling 105 rows the pipeline had already checked back out of أطفال
     (happyb toys that read like phones or like clothes: 97 to phones, 8 to fashion). Re-applying
     the file after every rule is what makes «the id file is the last word» true. */
  let n2=0; for(const d of deals){ const f=IDCAT.get(d.id); if(f && String(d.c||'')!==f){ d.c=f; n2++; } }
  if(n2) console.log('id_cat re-applied after the rules: '+n2+' rows');
})();
/* Main 08:39 18/12: one ordered chain, not a pile of keyword rules. Every step can be cancelled
   by the step before it, and the order is fixed here so a rebuild cannot shuffle it:
   1 the id file (a human decision) — untouched by everything below
   2 explicit negation: perfume, make-up, cream, serum, shampoo are صحة وجمال even when the title
     says Toy or Kids («Moschino Toy 2 Bubble Gum» is a perfume, not a toy)
   3 the clear product word: a shoe or a garment is أزياء (unless it is sports equipment), an
     appliance is المنزل, a phone or a charger is إلكترونيات, honey or detergent is سوبرماركت
   4 a toy, a puzzle, a figure, a building set is أطفال
   5 the shop's own section, only when nothing above spoke
   6 أخرى last */
const NEG_BEAUTY=/(عطر|عطور|برفان|بارفان|\bparfum\b|\bedt\b|\bedp\b|eau de (?:parfum|toilette)|\bperfume\b|مسك\b|دهن عود|ماكياج|مكياج|\bmakeup\b|\bmake-up\b|أحمر شفاه|احمر شفاه|\blipstick\b|كريم|\bcream\b|سيروم|\bserum\b|شامبو|\bshampoo\b|ماسكارا|\bmascara\b|\bblush\b|\bfoundation\b|\blotion\b|غسول|\bcleanser\b|تونر|\btoner\b|\bdeodorant\b|مزيل عرق)/i;
const APPAREL=/(حذاء|احذية|أحذية|احذيه|جزمة|جزمه|شوز|سنيكر|شبشب|صندل|\bsneakers?\b|\bshoes?\b|\bsandals?\b|\bslippers?\b|\bboots?\b|بلوفر|تيشيرت|تيشرت|قميص|بنطلون|جاكيت|هودي|فستان|عباية|بيجامة|ملابس|شنطة|حقيبة|حزام|\bsweater\b|\bhoodie\b|\bt-?shirt\b|\bshirts?\b|\bpants?\b|\bjeans?\b|\bjackets?\b|\bdress(?:es)?\b|\babaya\b|\bbags?\b|\bhandbag\b|\bbelt\b)/i;
const SPORT_EQ=/(دمبل|dumbbell|بار حديد|barbell|كيتل|kettlebell|سجادة يوغا|yoga mat|مضرب (?:تنس|بادمنتون|سكواش)|tennis racket|badminton|treadmill|مشاية|عجلة تمرين|عجله تمرين|exercise bike|كيس ملاكمة|punching bag|حبل قفز|jump rope|أثقال|اثقال|\bweights?\b)/i;
const APPLIANCE=/(غسالة|غساله|ثلاجة|ثلاجه|ديب فريزر|خلاط|محضر طعام|مروحة|مروحه|مكواة|مكواه|حلل|طقم حلل|بوتاجاز|فرن|ميكروويف|غلاية|سخان|تكييف|مكنسة|washing machine|refrigerator|freezer|blender|fan\b|iron\b|cookware|oven|microwave|kettle|heater|air conditioner|vacuum)/i;
const ELECTRONICS=/(موبايل|هاتف|لابتوب|لاب\s*توب|تابلت|سماعة|سماعه|شاحن|باور بانك|شاشة|شاشه|\biphone\b|\bsamsung\b|\blaptop\b|\btablet\b|\bheadphones?\b|\bearbuds?\b|\bcharger\b|power ?bank|\bmonitor\b|\btv\b|تلفزيون|تليفزيون)/i;
const GROCERY=/(عسل|معلبات|مشروب|مشروبات|عصير|منظف|منظفات|مكرونة|مكرونه|أرز|ارز|سكر|زيت زيتون|\bhoney\b|\bcanned\b|\bjuice\b|\bdetergent\b|\bpasta\b|\brice\b|\bsugar\b|\bolive oil\b)/i;
const TOYCH=/(لعبة|لعبه|ألعاب|العاب|\btoys?\b|\blego\b|بازل|jigsaw|\bpuzzle\b|دمية|دميه|\bdoll\b|playset|play\s?set|action figure|funko|\bfigurine\b|مجسم|مكعبات|building blocks|\bbricks?\b|board game|لعبة لوحية|مكعب روبيك|rubik)/i;
const TOY_NOT=/(ماوس|لابتوب|لاب\s*توب|كيبورد|لوحة مفاتيح|شاشة|شاشه|مونيتور|سماعة|سماعه|هيدست|headset|\bgaming\b|جيمنج|playstation|xbox|nintendo|\bps[45]\b|دراع|يد تحكم|controller|بطارية|battery)/i;
(function finalChain(){ const moved={};
  for(const d of deals){
    if(IDCAT.get(d.id)) continue;              /* 1 — a human decision is final */
    const t=String(d.t||''), c0=String(d.c||'');
    let to=null;
    if(NEG_BEAUTY.test(t)) to='beauty';        /* 2 — explicit negation beats every word below */
    else if(SPORT_EQ.test(t)) to='sports';     /* 3 — sports equipment before «shoe is fashion» */
    else if(APPAREL.test(t)) to='fashion';
    else if(APPLIANCE.test(t)) to='home';
    else if(ELECTRONICS.test(t)) to='phones';
    else if(GROCERY.test(t)) to='grocery';
    else if(TOYCH.test(t) && !TOY_NOT.test(t)) to='kids';   /* 4 */
    if(!to || to===c0) continue;
    d.c=to; const k=c0+'->'+to; moved[k]=(moved[k]||0)+1;
  }
  const n=Object.values(moved).reduce((a,b)=>a+b,0);
  if(n) console.log('final chain: '+n+' rows · '+Object.keys(moved).sort().map(k=>k+':'+moved[k]).join(' '));
})();
const SLOT_FILE=path.join(UP,'mp','slots.txt');
const slotIds=[],slotStore=[],slotMap=new Map();
try{fs.readFileSync(SLOT_FILE,'utf8').split('\n').forEach(line=>{if(!line)return;const t=line.indexOf('\t');const id=t<0?line:line.slice(0,t);let st=t<0?'':line.slice(t+1);if(CANON[st])st=CANON[st];slotMap.set(id,slotIds.length);slotIds.push(id);slotStore.push(st);});}catch(e){}
const newSlots=[];
const slotOf=new Array(deals.length);
deals.forEach((d,i)=>{if(d&&CANON[d.s])d.s=CANON[d.s];let s=slotMap.get(d.id);if(s===undefined){s=slotIds.length;slotMap.set(d.id,s);slotIds.push(d.id);slotStore.push(String(d.s||''));newSlots.push(s);}slotOf[i]=s;});
const nSlots=slotIds.length;
/* a slot written by an older build can name a store this build has no entry for: an id parsed
   out of a host fragment ('eg', 'com', 'ar'). Those slots were unreachable - feel22's 886
   products sat under store 'eg', so its page could draw only 577 of its 1,463 rows, and
   dockland's 139 sat under 'com' and 'ar' with no directory entry at all. When the slot's
   store is not a real store this round, the row's own store wins. A product genuinely listed
   by two live stores keeps the slot it already had, so the card count cannot drift. */
let rehomed=0;
deals.forEach((d,i)=>{
  const s=slotOf[i], cur=slotStore[s], ns=String(d.s||'');
  if(!ns||cur===ns) return;
  if(sIdx[cur]!==undefined) return;
  if(sIdx[ns]===undefined) return;
  slotStore[s]=ns; rehomed++;
});
if(rehomed) console.log('slots re-homed to their row store',rehomed);
console.log('slots',nSlots,'live',deals.length,'new',newSlots.length,'tombstones',nSlots-deals.length);
const rows=new Array(nSlots);
// the big match/rows files the live bundle still loads keep the old deal-order numbering until the
// shard path is wired in, so both numberings are built side by side
const matchBig=Object.create(null);
const rowsBig=[];
deals.forEach((d,ix)=>{
  const tw=norm(d.t).split(" ").filter(Boolean);
  const cw=norm(catName[d.c]||"").split(" ").filter(Boolean);
  const pos=new Map();
  tw.forEach((w,i)=>{const p=i===0?0:1;if(!pos.has(w)||pos.get(w)>p)pos.set(w,p);});
  cw.forEach(w=>{if(!pos.has(w))pos.set(w,2);});
  // the coverage rows name their brand in Arabic while the title is Latin, so the brand word
  // is indexed too or "جهينة" finds nothing of them
  norm(d.brand||"").split(" ").filter(Boolean).forEach(w=>{if(!pos.has(w))pos.set(w,2);});
  /* a code is findable by its number too: someone who saw the laptop in a shop types "1504",
     and the token X1504MA alone never answers that. The digit run is indexed as a weak word
     so it ranks below a real word match. */
  tw.forEach(w=>{ if(!/[0-9]/.test(w)||!/[a-z]/.test(w)) return; (w.match(/\d{3,}/g)||[]).forEach(r=>{ if(!pos.has(r)||pos.get(r)>2) pos.set(r,2); }); });
  /* a hyphenated code is one token to the reader and two to the tokenizer: "SM-A155F" arrives
     as "sm a155f" and "X1504MA-BQ853W" as "x1504ma bq853w", so a reader who types the part
     after the dash got nothing. Index every part, and the code with its dash removed, as weak
     words. */
  String(d.t||"").split(/\s+/).forEach(w=>{
    if(!/[-\u2013]/.test(w)) return;
    const parts=w.split(/[-\u2013]/).filter(Boolean);
    if(parts.length<2 || !/\d/.test(w) || !/[A-Za-z]/.test(w)) return;
    parts.map(x=>norm(x)).filter(Boolean).forEach(part=>{ if(!pos.has(part)||pos.get(part)>2) pos.set(part,2); });
    const joined=norm(parts.join(""));
    if(joined && joined.indexOf(" ")<0){ if(!pos.has(joined)||pos.get(joined)>2) pos.set(joined,2); }
  });
  pos.forEach((p,w)=>{(match[w]||(match[w]=[])).push(slotOf[ix]*3+p);(matchBig[w]||(matchBig[w]=[])).push(ix*3+p);});
  // aud: 0 men, 1 women, 2 kids, 3 not known. The category and store pages filter the
  // index by it, so it has to travel with the row and not only in the chunk files.
  const _r=[d.pct||0,sIdx[d.s],catIds.indexOf(d.c),d.p,AUD_CODE[d.aud]===undefined?3:AUD_CODE[d.aud]];
  rows[slotOf[ix]]=_r;rowsBig.push(_r);
});
const tag=process.env.LAQTA_TAG||man.updated.replace(/[^0-9]/g,'')+(process.env.REV||'');
// ---- dialect variants, resolved at build time -----------------------------
// The app used to look up a query word and then its dialect variants (jzma -> hdha) as separate
// index lookups. With a per-letter shard only the query's own letter was loaded, so a variant in
// another letter was silently missing, and the page could also count the same row twice when it
// ran the pass with and without the map (1332 + 2251 = the 3589 it showed). The union is built
// here instead: every word carries its variants' rows too, so one shard answers completely.
const LEX = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'lex.json'), 'utf8')); } catch (e) { return {}; } })();
const LEXADJ = Object.create(null);
Object.keys(LEX).forEach(k => {
  const a = norm(k), b = norm(LEX[k] || '');
  if (!a || !b || a === b) return;
  if (!LEXADJ[a]) LEXADJ[a] = [];
  if (!LEXADJ[b]) LEXADJ[b] = [];
  if (LEXADJ[a].indexOf(b) < 0) LEXADJ[a].push(b);
  if (LEXADJ[b].indexOf(a) < 0) LEXADJ[b].push(a);
});
let lexWords = 0, lexAdded = 0;
function foldLex(m) {
  Object.keys(LEXADJ).forEach(w => {
    if (!m[w]) return;
    const set = new Set(m[w]);
    const before = set.size;
    LEXADJ[w].forEach(v => { (m[v] || []).forEach(x => set.add(x)); });
    if (set.size !== before) { m[w] = Array.from(set).sort((a, b) => a - b); lexWords++; lexAdded += set.size - before; }
  });
}
foldLex(match);
const lexWordsSlot = lexWords, lexAddedSlot = lexAdded;
lexWords = 0; lexAdded = 0;
foldLex(matchBig);
console.log('lex variants folded in: slots', lexWordsSlot, 'words,', lexAddedSlot, 'hits; big', lexWords, 'words,', lexAdded, 'hits');

// slots arrive in deal order, which is not slot order, and the delta encoding needs ascending rows
for(const w in match){if(match[w].length>1)match[w].sort((a,b)=>a-b);}
/* a posting whose slot has no row can never become a card: the engine counted it in the total
   and the grid could not draw it («من 218» over 202 cards, sixteen ids nobody could reach).
   The index answers only with rows that exist. */
(function(){
  let dropped=0;
  for(const w in match){
    const cur=match[w];
    const keep=cur.filter(v=>rows[(v/3)|0]!==undefined);
    if(keep.length!==cur.length){dropped+=cur.length-keep.length;match[w]=keep;}
  }
  console.log('postings dropped (slot has no row):',dropped);
})();
// shipped format: match = { word: [d0, d1, ...] }, d = (rowDelta*3 + pos); first delta is from row 0. pos 0 first title word, 1 other title word, 2 category name only
const enc={};for(const w in match){let prev=0;enc[w]=match[w].map(v=>{const ix=(v/3)|0,p=v%3;const o=(ix-prev)*3+p;prev=ix;return o;});}
const encBig={};for(const w in matchBig){let prev=0;encBig[w]=matchBig[w].map(v=>{const ix=(v/3)|0,p=v%3;const o=(ix-prev)*3+p;prev=ix;return o;});}
const mj=JSON.stringify(encBig),rj=JSON.stringify({s:stores,c:catIds,r:rowsBig,i:deals.map(d=>d.id)});
const sz=s=>[Buffer.byteLength(s),zlib.gzipSync(s).length,zlib.brotliCompressSync(s).length];
console.log('rows',deals.length,'words',Object.keys(match).length,'match raw/gz/br',sz(mj),'rows raw/gz/br',sz(rj));
module.exports={deals,match,rows,catName,catIds,stores,tag,mj,rj};
// ---- prefix shards (v191) -------------------------------------------------
// The whole index is 9.3 MB of match + 8.5 MB of rows: parsing that in the page costs ~3.3 s
// before the first keystroke is answered. The app now loads mp/pmap.json (a few KB) and then
// only the shard of the first character of each query word, so a query parses 1-24 ms.
// Shard names use the first UTF-16 code unit in hex (`u627`), because a lone surrogate in the
// vocabulary breaks encodeURIComponent. Every word keeps the same (row*3+pos) delta encoding
// as the big file, restarted from 0 for each word, so the app decodes a word with one loop.
const SHARD_STRIDE = 12;  // pct u8 | store u16 | cat u8 | aud u8 | price u32 | card page u16 | pos u8
// ---- per-word row slices --------------------------------------------------
// rows.bin is 4 MB and the first query downloads every byte of it, though a query only needs the
// rows its own words point at. Each shard also ships its rows sliced by word:
//   sb-<shard>-<n>.bin   the shard's rows in SLICE_BLOCK-byte blocks, 12-byte records in the
//                        rows.bin layout, laid out word by word in the shard's own key order,
//                        one record per posting in posting order.
// No directory file: the engine already holds the shard, so a word's offset is 12 bytes times
// the posting counts of the words before it - the same order the shard is written in. pmap
// carries the shard's record and block counts so the engine can verify that arithmetic against
// the blob length and fall back to rows.bin if it ever disagrees.
const SLICE_BLOCK = 32768;
function writeSlices(dir, byChar, enc, buf, pmap) {
  let files = 0, blocks = 0, bytes = 0, words = 0, rowsOut = 0;
  const keep = new Set();
  for (const [k, obj] of byChar) {
    const parts = [];
    let off = 0, recs = 0;
    for (const w in obj) {
      const arr = enc[w];
      const b = Buffer.alloc(arr.length * SHARD_STRIDE);
      let prev = 0;
      for (let i = 0; i < arr.length; i++) {
        prev += (arr[i] / 3) | 0;
        const src = prev * SHARD_STRIDE;
        if (src + SHARD_STRIDE <= buf.length) buf.copy(b, i * SHARD_STRIDE, src, src + SHARD_STRIDE);
      }
      parts.push(b); off += b.length; words++; recs += arr.length;
    }
    const blob = Buffer.concat(parts);
    bytes += blob.length; rowsOut += recs;
    const nBlocks = Math.max(1, Math.ceil(blob.length / SLICE_BLOCK));
    for (let i = 0; i < nBlocks; i++) {
      const name = 'sb-' + k + '-' + i + '.bin';
      fs.writeFileSync(path.join(dir, name), blob.subarray(i * SLICE_BLOCK, Math.min(blob.length, (i + 1) * SLICE_BLOCK)));
      keep.add(name); blocks++; files++;
    }
    if (pmap && pmap.shards[k]) { pmap.shards[k].r = recs; pmap.shards[k].b = nBlocks; }
  }
  let gone = 0;
  fs.readdirSync(dir).forEach(f => {
    if (/^sb-u[0-9a-f]+-\d+\.bin$/.test(f) && !keep.has(f)) { fs.unlinkSync(path.join(dir, f)); gone++; }
  });
  console.log('slices: shards', byChar.size, 'words', words, 'rows', rowsOut, 'blocks', blocks,
              'files', files, 'bytes', bytes, 'avg', Math.round(bytes / Math.max(1, words)), 'removed', gone);
  return { blocks, files, bytes, words, rowsOut };
}

function writeShards(enc, rows, nRows, pageOf, posOf) {
  const dir = path.join(UP, 'mp');
  fs.mkdirSync(dir, { recursive: true });
  const byChar = new Map();
  for (const w in enc) {
    const k = 'u' + w.charCodeAt(0).toString(16);
    if (!byChar.has(k)) byChar.set(k, Object.create(null));
    byChar.get(k)[w] = enc[w];
  }
  const keep = new Set();
  const pmap = { v: 3, stride: SHARD_STRIDE, rows: nRows, live: deals.length, tombstones: nRows - deals.length, stores: stores, hosts: stores.map(x => HOSTOF[x] || ''), cats: catIds, shards: {}, cards: { page: CARD_PAGE, dir: 'mp/cp' }, slices: { v: 1, block: SLICE_BLOCK, pre: 'sb-' } };
  let shardBytes = 0, biggest = ['', 0];
  for (const [k, obj] of byChar) {
    const name = 'm-' + k + '.json';
    const body = JSON.stringify(obj);
    fs.writeFileSync(path.join(dir, name), body);
    keep.add(name);
    pmap.shards[k] = { f: name, w: Object.keys(obj).length };
    shardBytes += Buffer.byteLength(body);
    if (body.length > biggest[1]) biggest = [k, body.length];
  }
  fs.readdirSync(dir).filter(f => /^m-u[0-9a-f]+\.json$/.test(f) && !keep.has(f)).forEach(f => fs.unlinkSync(path.join(dir, f)));
  const buf = Buffer.alloc(nRows * SHARD_STRIDE);
  for (let i = 0; i < nRows; i++) {
    const r = rows[i], o = i * SHARD_STRIDE;
    if (!r) { buf.writeUInt8(255, o); continue; }   // tombstone: a removed row keeps its slot
    buf.writeUInt8(Math.max(0, Math.min(255, r[0] | 0)), o);
    buf.writeUInt16LE(r[1] & 0xffff, o + 1);
    buf.writeUInt8(r[2] & 0xff, o + 3);
    buf.writeUInt8(r[4] & 0xff, o + 4);
    buf.writeUInt32LE(Math.min(4294967295, Math.max(0, Math.round((r[3] || 0) * 100))), o + 5);
    buf.writeUInt16LE(((pageOf && pageOf[i]) || 0) & 0xffff, o + 9);
    buf.writeUInt8(((posOf && posOf[i]) || 0) & 0xff, o + 11);
  }
  fs.writeFileSync(path.join(dir, 'rows.bin'), buf);
  writeSlices(dir, byChar, enc, buf, pmap);
  fs.writeFileSync(path.join(dir, 'pmap.json'), JSON.stringify(pmap));
  console.log('shards', byChar.size, 'bytes', shardBytes, 'biggest', biggest[0], biggest[1],
              'pmap', Buffer.byteLength(JSON.stringify(pmap)), 'rows.bin', buf.length);
}

// ---- card records ---------------------------------------------------------
// A search answers with row numbers, and the page then needs a title, a price and a picture for
// the 20 rows it shows. Those used to come from the whole category chunk (c-fashion-0 is 19.7 MB)
// - 164 MB on a first search.
// The records live in small pages of CARD_PAGE rows, one page per (store, page number), and a
// page file is only written when its bytes changed. A round touches a few dozen stores, so a
// rebuild rewrites a few megabytes instead of the whole catalogue, and git only sees those.
// rows.bin carries store + page + position, so the page goes straight to one page per card.
/* one card page per (store, page): a cold visit fetched 134 of them for one search, and the
   bytes were small — the cost was the round trips. A page holds 255 rows now (the position is a
   Uint8Array, so 255 is the ceiling), which cuts the files by five without moving a byte more
   than the reader was already downloading. */
const CARD_PAGE = 255;
/* the host a shop answers on most often; a row on another of its domains carries its own */
function setHosts(deals) {
  const best = Object.create(null);
  for (const d of deals) {
    const hm = /^https?:\/\/([^\/?#]+)/i.exec(String(d.u || ''));
    if (!hm) continue;
    const st = String(d.s || ''), h = hm[1].toLowerCase(), k = st + '|' + h;
    const c = (best[k] = (best[k] || 0) + 1);
    if (!HOSTOF[st] || c > (best[st + '|' + HOSTOF[st]] || 0)) HOSTOF[st] = h;
  }
}
function cardRecord(d) {
  const rec = { id: d.id, t: d.t };
  if (d.o > d.p) rec.o = d.o;
  /* the picture URL without its cache-busting query: «?v=1785817733» is fifteen bytes the CDN
     does not need, repeated in every card page the client fetches */
  if (d.img) rec.m = String(d.img).split('?')[0];
  /* pp, pc and x were carried here and read by nothing: the grid never draws a promo price, a
     promo code or an extra line, so they were bytes on every card page for no screen */
  if (d.nv) rec.nv = 1;
  /* Main 13:36 19/12: «آخر تحقق» was in the DOM on every product page and empty on every one of
     them: the card carried id,t,o,m,u and no date, so the sheet had nothing to print. The row's
     own stamp rides here now (the catalogue's `last_verified`, else `v`), and a row with no stamp
     still gets no line — the sheet prints silence, never a made-up date. */
  { const dv = d.last_verified || d.v;
    if (dv && /^\d{4}-\d{2}-\d{2}/.test(String(dv))) rec.v = String(dv).slice(0, 16); }
  /* Main 13:38 19/12: «مين بيبيع؟» on the product page. The catalogue row carries the seller as
     `seller` with `seller_src`, not sl/sls. The card carries it only when it was read off the
     product page: a seller read off a list is a guess, and the sheet stays silent instead. */
  if (d.seller && String(d.seller_src || '') === 'page') { rec.sl = String(d.seller); rec.sls = 'page'; }
  /* the row's own product link. the grid reads rows from the search record table, which carries
     no link at all, so every buy button on a browse card was a dead one. the shop's host is
     written once per shop in pmap.json and the card keeps only the path; a row that answers on
     another of the shop's domains carries its own host. */
  if (d.u) {
    const lm = /^https?:\/\/([^\/?#]+)(\/[\s\S]*)$/i.exec(String(d.u));
    if (lm) {
      rec.u = lm[2];
      if (String(lm[1]).toLowerCase() !== String(HOSTOF[String(d.s || '')] || '')) rec.h = String(lm[1]).toLowerCase();
    }
  }
  return JSON.stringify(rec);
}
function buildCards(deals, slotOf, slotStore, nRows) {
  setHosts(deals);
  const dir = path.join(UP, 'mp', 'cp');
  fs.mkdirSync(dir, { recursive: true });
  // page and position come from the slot's place among its own store's slots, never from the deal
  // list order, so adding a product only touches that store's last page
  const seen = Object.create(null);
  const pageOf = new Int32Array(nRows), posOf = new Uint8Array(nRows);
  /* the last slot each store owns: once it is filled, that store's pages can be written and
     dropped. Holding all 2,555 pages at once is what pushed the build past the box's memory
     (925 MB) and got it killed twice — one shop at a time is a few hundred kilobytes. */
  const storeEnd = Object.create(null);
  for (let s = 0; s < nRows; s++) {
    const st = slotStore[s] || '';
    const n = seen[st] = seen[st] || 0;
    pageOf[s] = (n / CARD_PAGE) | 0;
    posOf[s] = n % CARD_PAGE;
    seen[st] = n + 1;
    storeEnd[st] = s;
  }
  const pages = Object.create(null);
  const cardCount = Object.create(null);
  const keep = new Set();
  let wrote = 0, same = 0, bytes = 0, changedBytes = 0;
  const writePage = (key, arr) => {
    const name = 'cp-' + key + '.json';
    const body = JSON.stringify(arr);
    keep.add(name);
    bytes += Buffer.byteLength(body);
    const fp = path.join(dir, name);
    let old = null;
    try { old = fs.readFileSync(fp, 'utf8'); } catch (e) { old = null; }
    if (old === body) { same++; return; }
    fs.writeFileSync(fp, body);
    wrote++;
    changedBytes += Buffer.byteLength(body);
  };
  const flushStore = (st) => {
    const ps = pages[st]; if (!ps) return;
    for (const k in ps) writePage(k, ps[k]);
    delete pages[st];
  };
  /* the cards a store really publishes: a page holds a null for every slot no live row owns,
     so a count taken from the slots overstates what the shop can show */
  /* a store's pages are written once its LAST DEAL has been placed, not when its last slot is
     reached: the deals come in deal order, the slots in slot order, and flushing at the last
     slot wrote the store's pages early. The deals that came after it opened fresh pages and
     overwrote the file, so 25,224 live rows (5.1%: hyperone 4,794 of 8,761; avenue 74 of 76;
     clarae 145 of 147) had a null card and the store view drew two cards under «من 147». */
  const dealsLeft = Object.create(null);
  deals.forEach((d, i) => { const st = slotStore[slotOf[i]] || ''; dealsLeft[st] = (dealsLeft[st] || 0) + 1; });
  deals.forEach((d, i) => {
    const s = slotOf[i], st = slotStore[s] || '', key = st + '-' + pageOf[s];
    const ps = pages[st] = pages[st] || Object.create(null);
    if (!ps[key]) ps[key] = new Array(CARD_PAGE).fill(null);
    ps[key][posOf[s]] = cardRecord(d);
    cardCount[st] = (cardCount[st] || 0) + 1;
    if (--dealsLeft[st] === 0) flushStore(st);
  });
  for (const st in pages) flushStore(st);
  let gone = 0;
  fs.readdirSync(dir).filter(f => /^cp-.+\.json$/.test(f) && !keep.has(f)).forEach(f => {
    fs.unlinkSync(path.join(dir, f));
    gone++;
  });
  console.log('cards', deals.length, 'slots', nRows, 'pages', Object.keys(pages).length, 'size', CARD_PAGE,
              'total', bytes, 'bytes; wrote', wrote, 'kept', same, 'removed', gone,
              'changed', changedBytes, 'avg', Math.round(bytes / Math.max(1, deals.length)));
  return { pageOf, posOf, cardCount };
}

// ---- «أقوى عرض في كل متجر» ----------------------------------------------------------------
// The strip used to be a file someone had to regenerate by hand, so it froze: the same offers
// sat there for days while the catalogue under it moved. It is now written by every build.
// One offer per store (highest discount, >=25%, >=50 EGP, with a picture). A store whose top
// offer is the one the strip already showed steps down to its next offer, so the strip is new
// every day; the last five picks per store are remembered so it does not just flip A/B/A/B.
// The order puts the offers that actually moved since the last build first, then the strongest
// discount, and «updated» is the real generation time.
const TOP_MIN_PCT = 25, TOP_MIN_PRICE = 50, TOP_MEMORY = 5, TOP_STRONG_PCT = 50;
function writeStoresTop(deals, nowMs){
  const out = path.join(UP, '..', 'stores-top.json');
  let prev = null;
  try { prev = JSON.parse(fs.readFileSync(out, 'utf8')); } catch (e) { prev = null; }
  const prevBy = Object.create(null), recent = Object.create(null);
  if (prev && Array.isArray(prev.items)) prev.items.forEach(x => { if (x && x.s) prevBy[x.s + '|' + (x.c || '')] = x; });
  if (prev && prev.recent && typeof prev.recent === 'object') {
    Object.keys(prev.recent).forEach(s => { if (Array.isArray(prev.recent[s])) recent[s] = prev.recent[s].slice(0, TOP_MEMORY); });
  }
  // a file written before «recent» existed still carries yesterday's pick: start the memory with it
  Object.keys(prevBy).forEach(s => { if (!recent[s]) recent[s] = [prevBy[s].id]; });
  /* one pick per store AND per section, not one per store: the strip is read inside a section,
     and a shop's strongest offer is usually fashion — 681 of 870 rows were fashion, and
     «سوبرماركت» had 13. A store may hold one offer in each section, and the strip still shows
     one card per shop on «كل المتاجر» (the page folds the rest by shop name). */
  const cand = Object.create(null);
  for (const d of deals) {
    if (!d || !d.id || !d.s || !d.img) continue;
    // a row nobody could file into a section belongs to search, not to the store strip
    if (d.c === 'other') continue;
    const p = Number(d.p), o = Number(d.o);
    if (!isFinite(p) || p < TOP_MIN_PRICE) continue;
    const pct = (d.pct && d.pct > 0) ? Math.round(d.pct) : (o > p ? Math.round((1 - p / o) * 100) : 0);
    if (!(pct >= TOP_MIN_PCT)) continue;
    const key = d.s + '|' + (d.c || '');
    (cand[key] = cand[key] || []).push({ pct: pct, p: p, d: d });
  }
  const items = [];
  const nextRecent = Object.create(null);
  Object.keys(cand).forEach(key => {
    const s = key.split('|')[0];
    const list = cand[key].sort((a, b) => (b.pct - a.pct) || (b.p - a.p));
    const seen = recent[key] || recent[s] || [];
    const prevId = prevBy[key] ? String(prevBy[key].id) : '';
    // a strong offer that is still live keeps its place: only an offer that ended or whose
    // discount fell is replaced, and then by the next best this store has not shown yet
    const prevLive = prevId ? list.find(x => String(x.d.id) === prevId) : null;
    let pick = (prevLive && prevLive.pct >= TOP_STRONG_PCT) ? prevLive : list.find(x => seen.indexOf(String(x.d.id)) < 0);
    // every offer this store has was already on the strip: show the strongest again and let the
    // memory start over, so the next build can move on
    if (!pick) { pick = list[0]; nextRecent[key] = []; }
    else nextRecent[key] = [String(pick.d.id)].concat(seen.filter(id => id !== String(pick.d.id))).slice(0, TOP_MEMORY);
    const d = pick.d, pv = prevBy[key];
    const chg = (!pv || String(pv.id) !== String(d.id) || Math.abs(Number(pv.p) - pick.p) > 0.001
      || Number(pv.pct) !== pick.pct) ? 1 : 0;
    /* Main 09:41 18/12: ten rows on the strip carried an IKEA picture that answers 404 through
       wsrv and then a blocked-by-ORB placeholder on the card. A dead host does not get a second
       chance here: the row keeps its text and loses the picture. */
    const img = /ikea\.com/i.test(String(d.img || '')) ? '' : d.img;
    items.push({ s: s, id: d.id, t: d.t, p: Math.round(pick.p * 100) / 100, o: Number(d.o) || 0,
                 pct: pick.pct, img: img, c: d.c || '', u: d.u || '', v: d.v || '', chg: chg });
  });
  items.sort((a, b) => (b.chg - a.chg) || (b.pct - a.pct) || (a.p - b.p));
  const body = { updated: new Date(nowMs).toISOString(), built_ms: nowMs, stores: items.length,
                 changed: items.filter(x => x.chg).length, recent: nextRecent, items: items };
  const txt = JSON.stringify(body);
  let same = false;
  try { same = fs.readFileSync(out, 'utf8') === txt; } catch (e) { same = false; }
  if (!same) fs.writeFileSync(out, txt);
  console.log('rows blocked from a blocked shop:', STORE_BLOCKED);
console.log('rows dropped for an impossible price (> 5,000,000):', PRICE_CRAZY);
console.log('adult rows blocked:', ADULT_BLOCKED, 'unique ids:', ADULT_IDS.size);
  console.log('stores-top', items.length, 'stores;', body.changed, 'new since the last build;',
              same ? 'file unchanged' : 'file rewritten', '->', out);
  return body;
}

/* where the 80 seconds go: the round runs this file every publish and the shell kills a call at
   120s, so each phase says its own time and the slow one is visible in the log */
const _T0 = Date.now(); let _TL = _T0;
global.__phase = (name) => { const n = Date.now(); console.log('  phase', name, ((n - _TL) / 1000).toFixed(1) + 's'); _TL = n; };
if(process.argv.includes('--write')){
  /* only this round's two dumps stay. They are build intermediates — nothing in the app reads
     counts.search.match, and keeping the previous round's pair cost 22 MB of every deploy
     upload, which is what pushed a Pages deploy past its ten minute timeout. */
  const keep=new Set(['match-'+tag+'.json','rows-'+tag+'.json']);
  fs.readdirSync(UP).filter(f=>/^(match|rows)-\d+\w*\.json$/.test(f)&&!keep.has(f)).forEach(f=>fs.unlinkSync(UP+'/'+f));
  fs.writeFileSync(UP+`/match-${tag}.json`,mj);fs.writeFileSync(UP+`/rows-${tag}.json`,rj);
  global.__phase('dumps');
  global.__phase('rows+index');
  const _cards = process.argv.includes('--nocards') ? null : buildCards(deals,slotOf,slotStore,nSlots);
  global.__phase('cards');
  if(!process.argv.includes('--noshards'))writeShards(enc,rows,nSlots,_cards&&_cards.pageOf,_cards&&_cards.posOf);
  global.__phase('shards');
  writeStoresTop(deals, nowMs);
  global.__phase('stores-top');
  /* slots.txt is positional (line number = row) and used to be append-only, so a store whose
     rows arrived after an earlier build never got its lines back and the card pages stopped
     short of its count. It is rewritten whole every build now: 409k short lines, and the file
     on disk always describes exactly the rows this build wrote. */
  {
    fs.mkdirSync(path.join(UP,'mp'),{recursive:true});
    const lines=new Array(nSlots);
    for(let i=0;i<nSlots;i++) lines[i]=slotIds[i]+'\t'+(slotStore[i]||'');
    fs.writeFileSync(SLOT_FILE,lines.join('\n')+'\n');
    console.log('slots.txt rewritten',nSlots,'rows');
  }
  if(!process.argv.includes('--nostamp')){
    man.counts.search=Object.assign({},man.counts.search||{},{match:`match-${tag}.json`,rows:`rows-${tag}.json`,n:deals.length,rev:INDEX_REV});
    /* the category counts are what the section bar prints and what a section's own counter
       counts, so they are counted here, from the same live rows this build just wrote: a count
       computed by some other tool at some other time drifts, and the page then shows one number
       on the bar and another inside the section */
    const catCount={}; catIds.forEach(c=>{catCount[c]=0;});
    deals.forEach(d=>{ const c=String(d.c||''); catCount[c]=(catCount[c]||0)+1; });
    man.counts.cat=catCount;
    /* counted from the same rows this build just wrote: a number inherited from an earlier round
       says nothing about the file being shipped */
    man.counts.priceUnverified = deals.filter(d=>d.price_unverified).length;
    /* `total` and the category counts must come from the same rows: verify_prices counts every
       row in the chunk files, and a chunk still holds rows this build refuses to render (an
       out-of-stock row kept as a tombstone, an id another store claimed first). That made the
       page say 348,256 while the sections added up to 348,209 and 47 rows belonged to no
       section at all. The live list is the authority: stamp total from it. */
    man.total=deals.length;
    man.counts.dedupe=DEDUPE_STATS;
    man.buildInputs=INPUTS;
    /* the per-store counts drive the catalogue's «X متجر» line, the stores sheet and the
       store-filtered counter, so they are counted from the same live rows in this pass: the
       map that used to sit in the manifest was built before the last 65,048 rows and their
       287 new stores landed, so it named 921 stores and missed every new row */
    /* the count a store shows has to be what its card pages can serve: counting `deals` gave
       feel22 1,463 rows while only 577 owned a slot (the rest share an id that another store
       claimed first), so the page asked for pages that were never written. Count the slots. */
    /* the number a store shows is the number of cards it actually publishes: the page files
       carry a null for every slot no live row owns, so both the slot count and the deal count
       were wrong (one too high after a purge, one too low when ids are shared) */
    const storeCount = (_cards && _cards.cardCount) ? Object.assign({}, _cards.cardCount) : {};
    man.counts.store=storeCount;
    /* the grid draws one card per product, so the number under a shop has to count products,
       not rows: two shops listing the same model are one card, and a counter that says 3,587
       over a grid of 3,000 products is a lie the user can check. The key is the page's own
       dedupe key: the model code when the title carries one, else the whole normalised title */
    try {
      const UNIT=/^\d+(GB|TB|MB|ML|L|KG|G|W|MAH|HZ|P|IN)$/i;
      /* a handful of words the catalogue really writes two ways (measured on 496,769 titles:
   تليفزيون 812 vs تلفزيون 1,121 · ستانليس 38 vs ستانلس 2,471 · سبلت 58 vs سبليت 1,159). Folding
   them here makes both spellings land in the same index words, which is what makes the two
   queries answer the same thing (Main 13:16). Only pure spelling variants belong in this list —
   a word with a different meaning never does. */
const VARAR=[["تليفزيون","تلفزيون"],["ستانليس","ستانلس"],["سبلت","سبليت"],["بلوتوث","بلوتوث"],["iphone","ايفون"],["samsung","سامسونج"],["lenovo","لينوفو"],["toshiba","توشيبا"],["huawei","هواوي"],["xiaomi","شاومي"],["oppo","اوبو"],["realme","ريلمي"],["nokia","نوكيا"],["infinix","انفنكس"],["tefal","تيفال"],["philips","فيليبس"]];
const normAr=x=>{let v=String(x||'').toLowerCase().replace(/[\u064B-\u0652\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه');for(const [a,b] of VARAR) if(a!==b) v=v.split(a).join(b);return v;};
      const keyOf=d=>{ const t=normAr(d.t||'').trim().replace(/\s+/g,' ');
        const cand=(t.match(/\b[a-z]{1,5}\d{2,}[a-z0-9]{1,10}\b|\b\d{2,}[a-z]{1,6}[a-z0-9]{0,10}\b/g)||[]);
        const mm=cand.find(x=>!UNIT.test(x)); return mm?('m:'+mm):((t.split(' ').length<3)?('s:'+String(d.s||'')+'|'+String(d.u||d.id||'')+'|'+Math.round(d.p||0)+'|'+t):('t:'+t)); };
      const seen={}, storeDis={}, catDis={};
      deals.forEach(d=>{ const k=keyOf(d), st=String(d.s||''); const kk=st+'|'+k;
        if(!seen[kk]){ seen[kk]=1; storeDis[st]=(storeDis[st]||0)+1; }
        const ck=String(d.c||'')+'|'+k; if(!seen['c'+ck]){ seen['c'+ck]=1; catDis[String(d.c||'')]=(catDis[String(d.c||'')]||0)+1; } });
      man.counts.storeDistinct=storeDis;
      man.counts.catDistinct=catDis;
    } catch (e) { console.error('distinct counts failed', e); }
    /* the store directory (names, urls, colours, counts) is what the stores sheet and the
       filters read, and it is now rebuilt here, from the same `stores` array this pass hands to
       pmap.stores: one list cannot name a store the other one is missing. a name, url or colour
       a previous run already knew is kept. */
    const prevStores=Array.isArray(man.stores)?man.stores:[];
    const prevById=new Map(prevStores.map(x=>[String(x.id),x]));
    /* the directory the app's strip and filters read lists the stores the shards actually
       hold this round: a merged-away id has no rows left, and carrying it in from the
       previous manifest put the same shop in the strip twice. */
    const rowStores=new Set(Object.keys(man.counts.store||{}));
    /* the directory lists exactly the stores pmap holds, so the two lists can never disagree:
       a shop whose every row was pulled as out of stock keeps its entry with a count of zero
       instead of vanishing from one list and staying in the other */
    /* what a store shows on screen is the number of cards its pages can draw (products, not
       rows): two shops listing the same model are one card. `rows` stays for the build's own
       checks and is never printed on a screen. A store with rows but no card page is named in
       the log instead of disappearing: its rows are reachable through whichever store owns the
       shared id, and its count stays honest. */
    const rowCount={};
    deals.forEach(d=>{const s=String(d.s||''); if(s) rowCount[s]=(rowCount[s]||0)+1;});
    const noCards=stores.filter(s=>(rowCount[s]||0)>0 && !(storeCount[s]||0));
    if(noCards.length) console.log('stores with rows but no card page:', noCards.map(s=>s+':'+rowCount[s]).join(','));
    man.stores=stores.map((s,idx)=>{
      const o=prevById.get(String(s))||{};
      /* a store with no real name shows a readable placeholder, never its id and never a
         host: the host labels («zandesigneg») read like broken data on screen. the real
         names come from the store registry; until it lands this is the honest fallback. */
      const hostLabel=storeNameFromHost(hostByStore.get(String(s)));
      const known=(o.n&&o.n!==s&&o.n!==hostLabel&&!o.n.includes('.'))?o.n:'';
      const rreg=storeReg[String(s)]||{};
      const regClean=String(rreg.name_ar||'').trim()||((String(rreg.name_lat||'').trim()!==String(s))?String(rreg.name_lat||'').trim():'');
      /* «Store unavailable», «My Store», «Shop», «Home» are placeholders a shop's own platform
         prints, not names: three shops called «My Store» with 4, 27 and 53 offers are three
         shops nobody can tell apart. such a name becomes the readable domain, and a generic
         domain becomes «متجر + first four letters of the domain» so the names stay distinct. */
      const GENERIC=/^(store\s*unavailable|my\s*store|online\s*store|home|shop|store|no\s*store|undefined|null|n\/?a|none|default)$/i;
      const host=String(rreg.domain||hostByStore.get(String(s))||'').trim();
      const readableDomain=()=>{ const d=prettyDomain(host); return (d && !GENERIC.test(d))?d:''; };
      const tag=()=>{ const lab=(host.replace(/^https?:\/\//,'').replace(/^www\./,'').split(/[.\/]/)[0]||String(s)).replace(/[^A-Za-z0-9]/g,'').slice(0,4).toUpperCase(); return 'متجر '+(lab||String(s).slice(0,4).toUpperCase()); };
      let nm0=regClean||prettyDomain(host)||known||'';
      if(!nm0||GENERIC.test(nm0)) nm0=readableDomain()||known||tag();
      if(GENERIC.test(nm0)) nm0=tag();
      const nm=nm0;
      const desc=String((storeReg[String(s)]||{}).desc_ar||'').trim();
      return {id:s,n:nm,sn:nm,desc:desc,srch:regSearch(s)||nm,u:o.u||storeLinks[String(s)]||'',c:o.c||'#334155',count:storeCount[s]||0,rows:rowCount[s]||0};
    });
    /* `total` is the number of rows the chunk files hold, written by verify_prices from the rows
       themselves. The index row count is a different number (a few rows are out of stock and
       never reach the index) and is recorded in counts.indexRows; writing it over total made
       the manifest's total disagree with the sum of its own chunks. */
    /* three different counts were being read as one number: the rows the chunk files hold
       (a few are out of stock and never reach the index), the rows the index can show, and
       the slots the index addresses (live rows plus the tombstones of removed ones). Write
       all three, from this same pass, so nothing has to be inferred. */
    man.counts = man.counts || {};
    man.counts.chunkRows = (man.chunks || []).reduce(function(a, e){ return a + (e.n || 0); }, 0);
    man.counts.indexRows = deals.length;
    man.counts.slotRows = nSlots;
    man.counts.tombstones = nSlots - deals.length;
    man.counts.chunkNotIndexed = man.counts.chunkRows - deals.length;
    /* the per-file row counts are read off the files themselves, not carried from an older
       run: a chunk that lost rows has to lose them in the manifest in the same breath */
    let drift=0;
    (man.chunks||[]).forEach(function(e){
      try {
        /* the chunk files ship brotli-packed and the plain name is gone from disk: reading e.f
           threw ENOENT, the catch swallowed it, and n kept a count from an older round — the
           manifest said 346,347 rows over a catalogue of 349,543 */
        const br=path.join(UP,String(e.f||'').replace(/\.json$/,'.json.br'));
        const plain=path.join(UP,e.f);
        let buf=null;
        if(fs.existsSync(br)) buf=zlib.brotliDecompressSync(fs.readFileSync(br));
        else if(fs.existsSync(plain)) buf=fs.readFileSync(plain);
        if(buf){
          const rows=JSON.parse(buf.toString('utf8'));
          const n=Array.isArray(rows)?rows.length:((rows.rows||rows.items||[]).length);
          if(e.n!==n){e.n=n;drift++;}
        }
      } catch(err){}
    });
    if(drift) console.log('manifest chunks re-counted', drift, 'file(s)');
    /* total is what the chunk files hold, recomputed from the same pass: a round that removes or
       inserts rows moves it in the same breath, and any measurement taken on the manifest is
       then measuring the catalogue */
    /* the chunk files no longer hold the blocked rows (they were filtered out of the catalogue
       itself), so the total is exactly what the chunks add up to. Subtracting the block here as
       well took the same rows off twice. */
    /* the chunk files are the input: they still carry the rows this build refuses to index (a
       duplicate offer, a blocked row), so their sum is not the catalogue the reader sees. The
       index is the catalogue, and every number the app prints — the total, the store counts, the
       section counts — is counted from it, so they always add up. */
    const chunkSum = (man.chunks||[]).reduce(function(a,e){ return a + (e.n||0); }, 0);
    /* Main 18:48: the manifest said total 496,768 while its own chunks added up to 496,769. The
       one row is 2ba13c1321 (2b, 17,999) marked av:0 — out of stock, kept in the chunk file so a
       returning product keeps its row, and refused by the index, so the reader can never see it.
       A row the index refuses is not part of the catalogue: chunkRows counts the rows that can
       reach the index, and the excluded one is written down instead of left as a gap. */
    let outOfStock = 0, gone = 0;
    (man.chunks||[]).forEach(function(e){
      try {
        const br=path.join(UP,String(e.f||'').replace(/\.json$/,'.json.br'));
        const plain=path.join(UP,e.f);
        let buf=null;
        if(fs.existsSync(br)) buf=zlib.brotliDecompressSync(fs.readFileSync(br));
        else if(fs.existsSync(plain)) buf=fs.readFileSync(plain);
        if(buf){
          const rows=JSON.parse(buf.toString('utf8'));
          /* Main 16:28 19/12: a row the shop removed is hidden like an out-of-stock row, but its
             reason is its own: `gone` is counted separately so the two can be told apart if the
             product comes back. Mixing them would lose that. */
          (Array.isArray(rows)?rows:[]).forEach(function(r){ if(r && r.av===0) outOfStock++; if(r && r.gone) gone++; });
        }
      } catch(err){}
    });
    man.counts.outOfStock = outOfStock - gone;
    man.counts.gone = gone;
    man.counts.chunkRows = chunkSum - outOfStock;
    man.total = deals.length;
    /* the same subtraction on the field that reports the gap: a row kept out of the index on
       purpose is not a row the build lost */
    man.counts.chunkNotIndexed = man.counts.chunkRows - man.total;
    /* the stamp is the build's own clock, in Cairo time, so «آخر تحديث» is never a day old */
    const now=new Date(Date.now()+2*3600*1000).toISOString().slice(0,16);
    man.updated=now+'+02:00';
    /* every chunk and shard ships brotli-packed: a reader outside this repo that takes f as a
       path gets a 404 on c-x-0.json, so say it plainly and give the packed name too */
    man.compressed='br';
    (man.chunks||[]).forEach(function(e){ e.fbr=String(e.f||'').replace(/\.json$/,'.json.br'); });
    /* `f` is the logical name; the file that exists on disk and on the web is the brotli one.
       Anyone reading this manifest must know that without asking for f first and getting a 404 */
    man.chunksNote="chunk files ship brotli-packed: read `fbr`, `f` does not exist on disk or on the web";
    fs.writeFileSync(UP+'/manifest.json',JSON.stringify(man));
    console.log('manifest counts.cat stamped', JSON.stringify(catCount), 'total', man.total, 'updated', man.updated);
  }
  console.log('written',tag,'manifest counts.search stamped');
}

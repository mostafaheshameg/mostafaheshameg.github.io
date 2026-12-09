// usage: node build_search.js [--write]   builds match/rows from up/dsc in manifest storeDiscShards order
const fs=require('fs'),zlib=require('zlib'),path=require('path');
const {norm}=require('./search_core.js');
const UP=process.env.LAQTA_UP||'/downloads/deals/up';
const DSD=process.env.LAQTA_DSC||(UP+'/dsc');
const man=JSON.parse(fs.readFileSync(UP+'/manifest.json','utf8'));
const catName={};man.cats.forEach(c=>catName[c.id]=c.n);
const catIds=man.cats.map(c=>c.id);
const stores=Object.keys(man.counts.storeDiscShards);
const deals=[];
stores.forEach(s=>man.counts.storeDiscShards[s].forEach(n=>{
  JSON.parse(fs.readFileSync(DSD+'/'+n+'.json','utf8')).forEach(r=>{if(!r.nv)deals.push(r);});
}));
// every product the catalogue shows has to be findable: the discount shards hold only rows
// with a real discount (o > p), so a store page could list a product that search answered
// with zero for. The catalogue chunks carry every row, so the rows the shards left out are
// added here: priced, not a bank offer, not stale past STALE_DAYS.
const STALE_DAYS=Number(process.env.LAQTA_STALE_DAYS||14);
const have=new Set(deals.map(d=>d.id));
const nowMs=Date.now();
let plainAdded=0;
(man.chunks||[]).forEach(c=>{
  JSON.parse(fs.readFileSync(path.join(UP,c.f),'utf8')).forEach(r=>{
    if(!r||!r.id||have.has(r.id))return;
    if(r.nv)return;
    if(String(r.ty||'')==='bank')return;
    if(!r.p)return;
    const v=Date.parse(r.v||'');
    if(isFinite(v)&&(nowMs-v)/86400000>STALE_DAYS)return;
    have.add(r.id);deals.push(r);plainAdded++;
  });
});
console.log('plain rows added',plainAdded);
const sIdx={};stores.forEach((s,i)=>sIdx[s]=i);
const AUD_CODE={men:0,women:1,kids:2};
// bumped whenever the row shape changes, so the pipeline rebuilds an index built the old way
const INDEX_REV='nv1';
const match=Object.create(null);
const rows=[];
deals.forEach((d,ix)=>{
  const tw=norm(d.t).split(" ").filter(Boolean);
  const cw=norm(catName[d.c]||"").split(" ").filter(Boolean);
  const pos=new Map();
  tw.forEach((w,i)=>{const p=i===0?0:1;if(!pos.has(w)||pos.get(w)>p)pos.set(w,p);});
  cw.forEach(w=>{if(!pos.has(w))pos.set(w,2);});
  // the coverage rows name their brand in Arabic while the title is Latin, so the brand word
  // is indexed too or "جهينة" finds nothing of them
  norm(d.brand||"").split(" ").filter(Boolean).forEach(w=>{if(!pos.has(w))pos.set(w,2);});
  pos.forEach((p,w)=>{(match[w]||(match[w]=[])).push(ix*3+p);});
  // aud: 0 men, 1 women, 2 kids, 3 not known. The category and store pages filter the
  // index by it, so it has to travel with the row and not only in the chunk files.
  rows.push([d.pct||0,sIdx[d.s],catIds.indexOf(d.c),d.p,AUD_CODE[d.aud]===undefined?3:AUD_CODE[d.aud]]);
});
const tag=process.env.LAQTA_TAG||man.updated.replace(/[^0-9]/g,'')+(process.env.REV||'');
// shipped format: match = { word: [d0, d1, ...] }, d = (rowDelta*3 + pos); first delta is from row 0. pos 0 first title word, 1 other title word, 2 category name only
const enc={};for(const w in match){let prev=0;enc[w]=match[w].map(v=>{const ix=(v/3)|0,p=v%3;const o=(ix-prev)*3+p;prev=ix;return o;});}
const mj=JSON.stringify(enc),rj=JSON.stringify({s:stores,c:catIds,r:rows,i:deals.map(d=>d.id)});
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
const SHARD_STRIDE = 9;   // pct u8 | store u16 | cat u8 | aud u8 | price u32 (piasters)
function writeShards(enc, rows, ids) {
  const dir = path.join(UP, 'mp');
  fs.mkdirSync(dir, { recursive: true });
  const byChar = new Map();
  for (const w in enc) {
    const k = 'u' + w.charCodeAt(0).toString(16);
    if (!byChar.has(k)) byChar.set(k, Object.create(null));
    byChar.get(k)[w] = enc[w];
  }
  const keep = new Set();
  const pmap = { v: 1, stride: SHARD_STRIDE, rows: ids.length, shards: {} };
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
  fs.writeFileSync(path.join(dir, 'pmap.json'), JSON.stringify(pmap));
  fs.readdirSync(dir).filter(f => /^m-u[0-9a-f]+\.json$/.test(f) && !keep.has(f)).forEach(f => fs.unlinkSync(path.join(dir, f)));
  const buf = Buffer.alloc(ids.length * SHARD_STRIDE);
  rows.forEach((r, i) => {
    const o = i * SHARD_STRIDE;
    buf.writeUInt8(Math.max(0, Math.min(255, r[0] | 0)), o);
    buf.writeUInt16LE(r[1] & 0xffff, o + 1);
    buf.writeUInt8(r[2] & 0xff, o + 3);
    buf.writeUInt8(r[4] & 0xff, o + 4);
    buf.writeUInt32LE(Math.min(4294967295, Math.max(0, Math.round((r[3] || 0) * 100))), o + 5);
  });
  fs.writeFileSync(path.join(dir, 'rows.bin'), buf);
  console.log('shards', byChar.size, 'bytes', shardBytes, 'biggest', biggest[0], biggest[1],
              'pmap', Buffer.byteLength(JSON.stringify(pmap)), 'rows.bin', buf.length);
}

// ---- card records (cards.bin) ---------------------------------------------
// A search answers with row numbers, and the page then needs a title, a price, a picture and a
// link for the 20 rows it shows. Those used to come from the whole category chunk (c-fashion-0
// is 19.7 MB) - 164 MB on a first search. One compact record per row plus an offset table makes
// that 20 range reads of a few hundred bytes each.
//   mp/cards.idx  'LQC1' + u32 count, then per row u32 offset + u16 length + u16 unused
//   mp/cards-<b>.bin  the records of rows [b*per, (b+1)*per), concatenated JSON
const CARDS_SPLIT = 4;
function writeCards(deals) {
  const dir = path.join(UP, 'mp');
  fs.mkdirSync(dir, { recursive: true });
  const N = deals.length, per = Math.ceil(N / CARDS_SPLIT);
  const idx = Buffer.alloc(8 + N * 8);
  idx.write('LQC1', 0, 'ascii');
  idx.writeUInt32LE(N, 4);
  const files = [];
  let bytes = 0;
  for (let b = 0; b < CARDS_SPLIT; b++) {
    const start = b * per, end = Math.min(N, start + per);
    const parts = [];
    let off = 0;
    for (let i = start; i < end; i++) {
      const d = deals[i];
      const rec = { id: d.id, t: d.t, s: d.s, p: d.p };
      if (d.o > d.p) rec.o = d.o;
      if (d.pct) rec.c = d.pct;
      if (d.img) rec.m = d.img;
      if (d.u) rec.u = d.u;
      if (d.c) rec.k = d.c;
      if (d.nv) rec.nv = 1;
      if (d.promo_price) rec.pp = d.promo_price;
      if (d.promo_code) rec.pc = d.promo_code;
      if (d.extra) rec.x = d.extra;
      const buf = Buffer.from(JSON.stringify(rec), 'utf8');
      const o = 8 + i * 8;
      idx.writeUInt32LE(off, o);
      idx.writeUInt16LE(Math.min(65535, buf.length), o + 4);
      parts.push(buf);
      off += buf.length;
    }
    const body = Buffer.concat(parts);
    const name = 'cards-' + b + '.bin';
    fs.writeFileSync(path.join(dir, name), body);
    files.push(name);
    bytes += body.length;
  }
  fs.writeFileSync(path.join(dir, 'cards.idx'), idx);
  const pm = JSON.parse(fs.readFileSync(path.join(dir, 'pmap.json'), 'utf8'));
  pm.cards = { v: 1, n: N, per: per, idx: 'cards.idx', files: files };
  fs.writeFileSync(path.join(dir, 'pmap.json'), JSON.stringify(pm));
  console.log('cards', N, 'rows', CARDS_SPLIT, 'files', bytes, 'bytes, idx', idx.length,
              'avg', Math.round(bytes / Math.max(1, N)));
}

if(process.argv.includes('--write')){
  const keep=new Set(['match-'+tag+'.json','rows-'+tag+'.json']);
  const prev=man.counts.search||{};
  if(!prev.match){const old=fs.readdirSync(UP).filter(f=>/^match-\d+\w*\.json$/.test(f)).sort();if(old.length)keep.add(old[old.length-1]);}
  if(!prev.rows){const old=fs.readdirSync(UP).filter(f=>/^rows-\d+\w*\.json$/.test(f)).sort();if(old.length)keep.add(old[old.length-1]);}
  [prev.match,prev.rows].forEach(f=>{if(f)keep.add(f);});
  fs.readdirSync(UP).filter(f=>/^(match|rows)-\d+\w*\.json$/.test(f)&&!keep.has(f)).forEach(f=>fs.unlinkSync(UP+'/'+f));
  fs.writeFileSync(UP+`/match-${tag}.json`,mj);fs.writeFileSync(UP+`/rows-${tag}.json`,rj);
  if(!process.argv.includes('--noshards'))writeShards(match,rows,deals.map(d=>d.id));
  if(!process.argv.includes('--nocards'))writeCards(deals);
  if(!process.argv.includes('--nostamp')){man.counts.search=Object.assign({},man.counts.search||{},{match:`match-${tag}.json`,rows:`rows-${tag}.json`,n:deals.length,rev:INDEX_REV});
  fs.writeFileSync(UP+'/manifest.json',JSON.stringify(man));}
  console.log('written',tag,'manifest counts.search stamped');
}

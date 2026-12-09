// usage: node build_search.js [--write]   builds match/rows from up/dsc in manifest storeDiscShards order
const fs=require('fs'),zlib=require('zlib');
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
if(process.argv.includes('--write')){
  const keep=new Set(['match-'+tag+'.json','rows-'+tag+'.json']);
  const prev=man.counts.search||{};
  if(!prev.match){const old=fs.readdirSync(UP).filter(f=>/^match-\d+\w*\.json$/.test(f)).sort();if(old.length)keep.add(old[old.length-1]);}
  if(!prev.rows){const old=fs.readdirSync(UP).filter(f=>/^rows-\d+\w*\.json$/.test(f)).sort();if(old.length)keep.add(old[old.length-1]);}
  [prev.match,prev.rows].forEach(f=>{if(f)keep.add(f);});
  fs.readdirSync(UP).filter(f=>/^(match|rows)-\d+\w*\.json$/.test(f)&&!keep.has(f)).forEach(f=>fs.unlinkSync(UP+'/'+f));
  fs.writeFileSync(UP+`/match-${tag}.json`,mj);fs.writeFileSync(UP+`/rows-${tag}.json`,rj);
  if(!process.argv.includes('--nostamp')){man.counts.search=Object.assign({},man.counts.search||{},{match:`match-${tag}.json`,rows:`rows-${tag}.json`,n:deals.length,rev:INDEX_REV});
  fs.writeFileSync(UP+'/manifest.json',JSON.stringify(man));}
  console.log('written',tag,'manifest counts.search stamped');
}

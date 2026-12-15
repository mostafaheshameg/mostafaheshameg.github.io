/* Which rows have a twin in another store, as sorted 32-bit hashes of their ids.
   The first version used one bit per catalogue slot, and the slot numbering the page asks with
   (LQ.slotOf) is not the order slots.txt is written in — 496,769 rows against 562,680 lines — so
   every bit was read from the wrong place and the filter kept random products. An id hash needs
   no shared order: the page hashes the id it is drawing and looks it up. */
const fs=require('fs'),path=require('path'),zlib=require('zlib');
const {dupKey}=require('./dupkey.js');
const UP='apps/laqta/chunks';
function h32(s){ let h=0x811c9dc5>>>0; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,0x01000193)>>>0; } return h>>>0; }
const byId=new Map();
for(const f of fs.readdirSync(UP).filter(x=>/^c-.*\.json\.br$/.test(x))){
  let rows; try{rows=JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(path.join(UP,f))).toString('utf8'));}catch(e){continue;}
  for(const r of rows) if(r&&r.id) byId.set(String(r.id),r);
}
const groups=new Map();
for(const r of byId.values()){
  const k=dupKey(r); if(!k) continue;
  let g=groups.get(k); if(!g){g={stores:new Set(),rows:[]};groups.set(k,g);}
  g.stores.add(String(r.s||'')); g.rows.push(r);
}
const ids=[];
for(const g of groups.values()){
  if(g.stores.size<2) continue;
  for(const r of g.rows) ids.push(String(r.id));
}
ids.sort();
const hashes=new Uint32Array(ids.length);
for(let i=0;i<ids.length;i++) hashes[i]=h32(ids[i]);
hashes.sort();
fs.writeFileSync('apps/laqta/twins/idx.bin', Buffer.from(hashes.buffer));
fs.writeFileSync('apps/laqta/twins/idx.json', JSON.stringify({ n: ids.length, h: 'fnv1a32' }) + '\n');
console.log('ids_with_twin', ids.length, 'bytes', hashes.byteLength);

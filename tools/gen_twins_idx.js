/* Which rows have a twin in another store, as one bit per catalogue slot: 562,680 slots is
   70 KB, small enough to load with the first screen and answer «متوفر في أكتر من متجر» without
   fetching 280 shards. Slot order is mp/slots.txt, the same order rows.bin uses. */
const fs=require('fs'),path=require('path'),zlib=require('zlib');
const {dupKey}=require('./dupkey.js');
const UP='apps/laqta/chunks', MP=path.join(UP,'mp');
const byId=new Map();
for(const f of fs.readdirSync(UP).filter(x=>/^c-.*\.json\.br$/.test(x))){
  let rows; try{rows=JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(path.join(UP,f))).toString('utf8'));}catch(e){continue;}
  for(const r of rows) if(r&&r.id) byId.set(String(r.id),r);
}
const slots=fs.readFileSync(path.join(MP,'slots.txt'),'utf8').split('\n').filter(Boolean).map(l=>l.split('\t')[0]);
const groups=new Map();
for(let i=0;i<slots.length;i++){
  const r=byId.get(slots[i]); if(!r) continue;
  const k=dupKey(r); if(!k) continue;
  let g=groups.get(k); if(!g){g={stores:new Set(),idx:[]};groups.set(k,g);}
  g.stores.add(String(r.s||'')); g.idx.push(i);
}
const bits=Buffer.alloc(Math.ceil(slots.length/8));
let n=0;
for(const g of groups.values()){
  if(g.stores.size<2) continue;
  for(const i of g.idx){ bits[i>>3] |= (1<<(i&7)); n++; }
}
fs.writeFileSync('apps/laqta/twins/idx.bin', bits);
console.log('slots',slots.length,'rows_with_twin',n,'bytes',bits.length);

const fs=require('fs'),path=require('path'),zlib=require('zlib');
const {dupKey}=require('/home/sandbox/repo/tools/dupkey.js');
const UP='apps/laqta/chunks', MP=path.join(UP,'mp'), OUT='apps/laqta/twins/p';
const byId=new Map();
for(const f of fs.readdirSync(UP).filter(x=>/^c-.*\.json\.br$/.test(x))){
  let rows; try{rows=JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(path.join(UP,f))).toString('utf8'));}catch(e){continue;}
  for(const r of rows) if(r&&r.id) byId.set(String(r.id),r);
}
const slots=fs.readFileSync(path.join(MP,'slots.txt'),'utf8').split('\n').filter(Boolean).map(l=>l.split('\t')[0]);
console.log('rows',byId.size,'slots',slots.length);
const groups=new Map();
for(const id of slots){const r=byId.get(id); if(!r) continue; const k=dupKey(r); if(!k) continue; let g=groups.get(k); if(!g){g=[];groups.set(k,g);} g.push(r);}
let multi=0, ids=0;
const perPrefix=new Map();
for(const g of groups.values()){
  if(g.length<2) continue;
  const stores=new Set(g.map(r=>String(r.s||''))); if(stores.size<2) continue;
  multi++; ids+=g.length;
  for(const r of g){
    const id=String(r.id), pre=id.slice(0,2);
    let m=perPrefix.get(pre); if(!m){m=new Map();perPrefix.set(pre,m);}
    let list=m.get(id); if(!list){list=[];m.set(id,list);}
    for(const o of g){
      if(String(o.id)===id) continue;
      list.push([String(o.id), Number(o.p)||0, String(o.s||''), String(o.u||'')]);
    }
  }
}
fs.mkdirSync(OUT,{recursive:true});
for(const f of fs.readdirSync(OUT)) if(/\.(jz|gz)$/.test(f)) fs.unlinkSync(path.join(OUT,f));
let files=0,maxb=0,tot=0;
const LIMIT=220000;
for(const [pre,m] of perPrefix){
  const obj={}; for(const [k,v] of m){v.sort((a,b)=>a[0]-b[0]); obj[k]=v.slice(0,8);}
  const body=JSON.stringify(obj);
  const gz=zlib.gzipSync(Buffer.from(body),{level:9});
  if(gz.length<=LIMIT){
    fs.writeFileSync(path.join(OUT,pre+'.jz'),gz); files++; tot+=gz.length; if(gz.length>maxb)maxb=gz.length;
  } else {
    const keys=Object.keys(obj), n=Math.ceil(gz.length/(120000*0.8));
    for(let i=0;i<n;i++){const part={}; keys.forEach((k)=>{let x=0;try{x=parseInt(k.slice(-2),16)||0;}catch(e){x=0;} if(x%n===i)part[k]=obj[k];}); const g2=zlib.gzipSync(Buffer.from(JSON.stringify(part)),{level:9}); fs.writeFileSync(path.join(OUT,pre+'-'+i+'.jz'),g2); files++; tot+=g2.length; if(g2.length>maxb)maxb=g2.length;}
    const meta=zlib.gzipSync(Buffer.from(JSON.stringify({_parts:n})),{level:9}); fs.writeFileSync(path.join(OUT,pre+'.jz'),meta); files++; tot+=meta.length;
  }
}
console.log('groups_with_2plus_stores',multi,'rows_in_them',ids,'files',files,'bytes',tot,'max',maxb);
const probe=['of0fcca3be'];
for(const p of probe){const f=path.join(OUT,p.slice(0,2)+'.jz'); if(fs.existsSync(f)){const o=JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));console.log('probe',p,JSON.stringify(o[p]||null).slice(0,200));}}

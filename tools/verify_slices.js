const fs=require('fs'),zlib=require('zlib');
const {norm}=require('/tmp/tools/search_core.js');
const UP='/tmp/up2';
const pmap=JSON.parse(fs.readFileSync(UP+'/mp/pmap.json','utf8'));
const buf=fs.readFileSync(UP+'/mp/rows.bin');
const BLOCK=pmap.slices.block, STRIDE=pmap.stride;
const pad=(s,n)=>String(s).padStart(n);
function blobOf(k){
  const n=pmap.shards[k].b, parts=[];
  for(let i=0;i<n;i++)parts.push(fs.readFileSync(UP+'/mp/sb-'+k+'-'+i+'.bin'));
  return Buffer.concat(parts);
}
const queries=['تلفزيون','غسالة','ايفون','حذاء نايك','لاب توب'];
let sumRaw=0,sumGz=0,rowsSum=0;
console.log(pad('query',12)+pad('rows',7)+pad('blocks',7)+pad('rawKB',7)+pad('gzKB',7)+pad('oldGzKB',9)+pad('match',7));
for(const q of queries){
  const words=norm(q).split(' ').filter(Boolean);
  const blocks=new Set(); let raw=0,gz=0,rows=0,ok=true;
  for(const w of words){
    const k='u'+w.charCodeAt(0).toString(16);
    const shard=JSON.parse(fs.readFileSync(UP+'/mp/m-'+k+'.json','utf8'));
    const arr=shard[w];
    if(!arr){ console.log('  word not in index: '+w); continue; }
    let off=0;
    for(const x in shard){ if(x===w)break; off+=shard[x].length*STRIDE; }
    const n=arr.length;
    const first=Math.floor(off/BLOCK), last=Math.floor((off+n*STRIDE-1)/BLOCK);
    for(let b=first;b<=last;b++){ const d=fs.readFileSync(UP+'/mp/sb-'+k+'-'+b+'.bin'); blocks.add(k+'-'+b); raw+=d.length; gz+=zlib.gzipSync(d).length; }
    const blob=blobOf(k);
    if(blob.length!==pmap.shards[k].r*STRIDE) ok=false;
    let prev=0;
    for(let i=0;i<n;i++){
      prev+=(arr[i]/3)|0;
      const a=buf.subarray(prev*STRIDE,prev*STRIDE+STRIDE);
      const b=blob.subarray(off+i*STRIDE,off+i*STRIDE+STRIDE);
      if(!a.equals(b)){ ok=false; break; }
    }
    rows+=n;
  }
  console.log(pad(q,12)+pad(rows,7)+pad(blocks.size,7)+pad(Math.round(raw/1024),7)+pad(Math.round(gz/1024),7)+pad(Math.round(zlib.gzipSync(buf).length/1024),9)+pad(ok?'OK':'FAIL',7));
  sumRaw+=raw; sumGz+=gz; rowsSum+=rows;
}
console.log('\nrows.bin: raw '+Math.round(buf.length/1024)+' KB, gz '+Math.round(zlib.gzipSync(buf).length/1024)+' KB (every query pays this today)');
console.log('slices: avg raw '+Math.round(sumRaw/queries.length/1024)+' KB, gz '+Math.round(sumGz/queries.length/1024)+' KB, avg rows '+Math.round(rowsSum/queries.length));
console.log('pmap bytes '+fs.statSync(UP+'/mp/pmap.json').size+' (was 12315)');

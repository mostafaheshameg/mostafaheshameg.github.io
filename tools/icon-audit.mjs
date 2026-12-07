import { spawn } from 'node:child_process';
import fs from 'node:fs';
const port=9613, prof='/tmp/cdp-ia'+Date.now();
const chrome=spawn('/usr/bin/google-chrome',['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port='+port,'--user-data-dir='+prof,'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function j(u){for(let i=0;i<40;i++){try{const r=await fetch(u);return await r.json();}catch(e){await sleep(250);}}throw new Error('down');}
await sleep(1400);
const tabs=await j('http://127.0.0.1:'+port+'/json/list');const tab=tabs.find(t=>t.type==='page');
const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const w=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&w.has(m.id)){w.get(m.id)(m);w.delete(m.id);}};
const send=(m,p={})=>new Promise(res=>{const i=++id;w.set(i,res);ws.send(JSON.stringify({id:i,method:m,params:p}));});
await send('Page.enable');await send('Runtime.enable');
const ev=async(x,t=90000)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true,timeout:t});return r.result?.result?.value ?? JSON.stringify(r.result?.result||r.result);};
await send('Emulation.setDeviceMetricsOverride',{width:320,height:900,deviceScaleFactor:2,mobile:true});
// A) ludo stacking
await send('Page.navigate',{url:'https://mostafaheshameg.github.io/apps/ludo/?demo'});await sleep(9000);
console.log('LUDO', await ev(`(function(){var b=document.querySelector('.mhshare');var mb=document.getElementById('mb');var hd=document.querySelector('header');
 function z(e){if(!e)return 'none';var c=getComputedStyle(e);return c.zIndex+'/'+c.position+'/op'+(e.offsetParent!==null)}
 return JSON.stringify({share:z(b),header:z(hd),mb:z(mb),shareParent:z(b&&b.parentElement),mbOpen:mb?mb.style.display:''});})()`));
// B) icon content audit
await send('Page.navigate',{url:'https://mostafaheshameg.github.io/apps/'});await sleep(3000);
const audit = `new Promise(function(res){
  var tiles=[].slice.call(document.querySelectorAll('#list a.app-link'));
  var out=[], pending=0, done=false;
  var cv=document.createElement('canvas');cv.width=40;cv.height=40;var cx=cv.getContext('2d',{willReadFrequently:true});
  function analyze(img){
    try{
      cx.clearRect(0,0,40,40);cx.drawImage(img,0,0,40,40);
      var d=cx.getImageData(0,0,40,40).data;
      var buckets={},n=0,sum=0,sum2=0;
      for(var i=0;i<d.length;i+=4){
        if(d[i+3]<16)continue;
        n++;var l=(d[i]*0.299+d[i+1]*0.587+d[i+2]*0.114);sum+=l;sum2+=l*l;
        var k=((d[i]>>4)<<8)|((d[i+1]>>4)<<4)|(d[i+2]>>4);buckets[k]=(buckets[k]||0)+1;
      }
      if(!n)return {ink:0,distinct:0,std:0,opaque:0};
      var keys=Object.keys(buckets),max=0;
      keys.forEach(function(k){if(buckets[k]>max)max=buckets[k];});
      var mean=sum/n,std=Math.sqrt(Math.max(0,sum2/n-mean*mean));
      return {ink:+(1-max/n).toFixed(3),distinct:keys.length,std:+std.toFixed(1),opaque:+(n/1600).toFixed(2)};
    }catch(e){return {err:String(e).slice(0,40)};}
  }
  function finish(){ if(!done){done=true;res(JSON.stringify(out));} }
  tiles.forEach(function(a){
    var nm=(a.querySelector('.name')||{}).textContent||a.getAttribute('href');
    var href=a.getAttribute('href');
    var img=a.querySelector('.ico img');
    if(!img){out.push({app:href,name:nm,verdict:'NO-IMG'});return;}
    var rec={app:href,name:nm,src:(img.getAttribute('src')||'').slice(0,26)};
    function go(){
      var r=analyze(img);
      rec.m=r;
      if(r.err)rec.verdict='ERR';
      else if(r.opaque<0.5)rec.verdict='MOSTLY-EMPTY';
      else if(r.ink<0.08||r.distinct<3)rec.verdict='SOLID/NO-SYMBOL';
      else if(r.ink<0.15)rec.verdict='WEAK';
      else rec.verdict='ok';
      out.push(rec);
    }
    if(img.complete&&img.naturalWidth)go(); else {pending++;img.onload=function(){go();if(--pending===0)finish();};img.onerror=function(){rec.verdict='LOAD-FAIL';out.push(rec);if(--pending===0)finish();};}
  });
  setTimeout(finish,12000);
})`;
const res=JSON.parse(await ev(audit,100000));
const bad=res.filter(r=>r.verdict!=='ok');
console.log('TOTAL',res.length,'BAD',bad.length);
bad.forEach(r=>console.log(' -',r.app,'|',r.name,'|',r.verdict,JSON.stringify(r.m||r.src)));
const weak=res.filter(r=>r.verdict==='ok').sort((a,b)=>(a.m.ink-b.m.ink)).slice(0,5);
console.log('LOWEST-OK',weak.map(r=>r.app+':'+r.m.ink+'/'+r.m.distinct).join(' '));
ws.close();chrome.kill();process.exit(0);

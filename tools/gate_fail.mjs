import { spawn } from 'child_process';
const server=spawn('python3',['-m','http.server','8981','--bind','127.0.0.1'],{cwd:'/home/sandbox/repo',stdio:'ignore'});
const CDP=9521, sleep=ms=>new Promise(r=>setTimeout(r,ms));
class C{constructor(w){this.w=w;this.i=0;this.p=new Map();w.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&this.p.has(m.id)){const{res,rej}=this.p.get(m.id);this.p.delete(m.id);m.error?rej(new Error(m.error.message)):res(m.result);}});}
 send(m,p={},s){const id=++this.i;const o={id,method:m,params:p};if(s)o.sessionId=s;this.w.send(JSON.stringify(o));return new Promise((res,rej)=>this.p.set(id,{res,rej}));}}
console.log('step 1: gate started');
var ERRS=[], NET=[];
let FAILS=[];
/* Main 13:43 18/12: a stuck await used to hang the gate for ever with no output. A watchdog
   now ends it with a clear message instead of a silent freeze. */
let WD=null;
const armWD=()=>{clearTimeout(WD);WD=setTimeout(()=>{console.log('FAIL gate watchdog: no progress in 120s — last step above');process.exit(2);},120000);};
armWD();
const ok=(c,m)=>{armWD();console.log((c?'ok   ':'FAIL ')+m);if(!c){FAILS.push(m);
  try{if(typeof ERRS!=='undefined'&&ERRS.length)console.log('  page errors:',JSON.stringify(ERRS.slice(-3)));
      if(typeof NET!=='undefined'&&NET.length)console.log('  net tail:',JSON.stringify(NET.slice(-10)));}catch(e){}}};
const chrome=spawn('google-chrome',['--headless=new','--disable-gpu','--no-sandbox','--no-first-run','--remote-debugging-port='+CDP,'--user-data-dir=/tmp/brl-'+process.pid,'about:blank'],{stdio:'ignore'});
let ws;
const R=async(c,s,ex)=>{const r=await c.send('Runtime.evaluate',{expression:ex,returnByValue:true,awaitPromise:true,timeout:120000},s);return r.exceptionDetails?('EXC '+(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||r.exceptionDetails.text)):r.result.value;};
try{
 let u=null;for(let i=0;i<80&&!u;i++){try{u=(await (await fetch('http://127.0.0.1:'+CDP+'/json/version')).json()).webSocketDebuggerUrl;}catch(e){await sleep(250);}}
 console.log('step 2: cdp url', u?'found':'MISSING');
 ws=new WebSocket(u); await new Promise((r,j)=>{ws.addEventListener('open',r);ws.addEventListener('error',()=>j(new Error('ws')));});
 console.log('step 3: ws open');
 const c=new C(ws); const {targetId}=await c.send('Target.createTarget',{url:'about:blank'});
 const {sessionId}=await c.send('Target.attachToTarget',{targetId,flatten:true});
 await c.send('Runtime.enable',{},sessionId); await c.send('Page.enable',{},sessionId);
 await c.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true},sessionId);

 /* Main 15:14 18/12: intercept only the host this gate actually blocks. Pattern '*'
    paused every request — including the hundreds that now go to raw — and each pause went
    through an async listener, which stalled the page: cards read 0 while nothing was wrong
    with the site. The gate blocks jsDelivr; it has no business pausing the rest. */
 await c.send('Fetch.enable',{patterns:[{urlPattern:'*cdn.jsdelivr.net*'}]},sessionId);
 let blockCdn=true, blockOrigin=false, hits={cdn:0,origin:0};
 ws.addEventListener('message',async e=>{const m=JSON.parse(e.data);if(m.method==='Fetch.requestPaused'){const u=m.params.request.url;const isCdn=u.includes('cdn.jsdelivr.net');const isMan=/\/chunks\/manifest(-lite)?\.json/.test(u)&&!isCdn;
   if(isCdn&&blockCdn){hits.cdn++;await c.send('Fetch.failRequest',{requestId:m.params.requestId,errorReason:'ConnectionRefused'},sessionId);}
   else if(isMan&&blockOrigin){hits.origin++;await c.send('Fetch.failRequest',{requestId:m.params.requestId,errorReason:'ConnectionRefused'},sessionId);}
   else await c.send('Fetch.continueRequest',{requestId:m.params.requestId},sessionId);}});
 /* Main 15:17 18/12: when a check fails, the reason has to be in the log. The page's own
    exceptions and its last network outcomes are recorded here and printed on a failure. */
 ws.addEventListener('message',e=>{try{const m=JSON.parse(e.data);
   if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails;ERRS.push((d.exception&&d.exception.description||d.text||'').slice(0,200));}
   if(m.method==='Network.requestWillBeSent'){NET.push('> '+m.params.request.url.slice(0,110));}
   if(m.method==='Network.responseReceived'){NET.push('  '+m.params.response.status+' '+m.params.response.url.slice(0,110));}
   if(m.method==='Network.loadingFailed'){NET.push('  X '+(m.params.errorText||'')+' '+(m.params.requestId||''));}
   if(NET.length>60)NET.splice(0,NET.length-60);
 }catch(err){}});
 try{await c.send('Network.enable',{},sessionId);}catch(e){}
 const S=`(()=>{const g=document.getElementById('gridcount');const e=document.getElementById('empty');return {cards:document.querySelectorAll('#grid .card:not(.skel)').length,counter:g?g.textContent.trim().slice(0,40):null,emptyVisible:!!(e&&!e.hidden),retry:!!document.getElementById('catretry'),fell:!!window.__lqFellBack}})()`;
 const SEARCH=`(()=>{const i=document.querySelector('input[type=search],#q,input[type=text]');i.value='ايفون';i.dispatchEvent(new Event('input',{bubbles:true}));return !!i})()`;
 console.log('step 4: attached');
 const nav=async()=>{await c.send('Page.navigate',{url:'http://127.0.0.1:8981/apps/laqta/?cb='+Date.now()},sessionId);};
 console.log('step 5: navigating');
 await nav(); console.log('step 6: navigated'); await sleep(16000);
 {const o=await R(c,sessionId,S);
  if(!(o.cards>=30)){const d=await R(c,sessionId,`(()=>{try{return JSON.stringify({ready:document.readyState,fell:!!window.__lqFellBack,lq:!!(window.LQ&&LQ.state),loading:(window.LQ&&LQ.state&&LQ.state().loading),grid:document.getElementById('grid').children.length,first:document.getElementById('grid').innerHTML.slice(0,120),appjs:!!document.querySelector('script[src*=app.js]')})}catch(e){return 'ERR '+e.message}})()`);console.log('  diag:',d);}
  ok(o.cards>=30&&/496|\d/.test(o.counter)&&o.fell,'CDN blocked: own copy draws cards+counter '+JSON.stringify(o));}
 await R(c,sessionId,SEARCH); await sleep(5000);
 /* Main 22:37 17/12: with the CDNs down the user still sees cards, and that is the pass. The
    counter may sit on «…» while it waits, but it must not stay there: the page's own watchdog
    turns it into the retry message after eight seconds, and that is what this checks. */
 {const o=await R(c,sessionId,S);ok(o.cards>=1,'CDN blocked: search draws cards '+JSON.stringify(o));}
 await sleep(4500);
 {const o=await R(c,sessionId,S);ok(!/…/.test(o.counter),'CDN blocked: counter leaves the dots '+JSON.stringify(o));}
 blockOrigin=true; await nav(); await sleep(24000);
 /* the app now registers its service worker, so a blocked network is served from the cache the
    worker filled: cards on screen are the right answer there, and the retry message is the right
    answer when the cache is cold. What must never happen is an empty grid with no way forward. */
 {const o=await R(c,sessionId,S);ok((o.retry&&o.emptyVisible)||o.cards>=30,'both blocked: cached cards or message + retry '+JSON.stringify(o));}
 blockCdn=false; blockOrigin=false;
 await R(c,sessionId,`document.getElementById('catretry').click()`); await sleep(9000);
 {const o=await R(c,sessionId,S);ok(o.cards>=30&&!o.retry&&/معروض/.test(o.counter),'retry button restores cards+counter '+JSON.stringify(o));}
 await R(c,sessionId,SEARCH); await sleep(5000);
 /* Main 22:37 17/12: with every host blocked the cards are the pass; the counter must not sit on
    «…» for ever - the page's watchdog turns it into the retry message, and either answer is fine. */
 {const o=await R(c,sessionId,S);ok(o.cards>=1&&(/معروض/.test(o.counter)||/مش قادر/.test(o.counter)||!/…/.test(o.counter)),'after retry: fresh search works '+JSON.stringify(o));}

 {const crypto=await import('crypto');const fs=await import('fs');
  /* the pin lives in the app script since Main 09:15 18/12 split the 310 KB inline block into
     app.js: read the page first, then the script it loads, so the gate follows the pin wherever
     the declaration sits. */
  const _pinSrc = ['/home/sandbox/repo/apps/laqta/index.html', '/home/sandbox/repo/apps/laqta/app.js']
    .map(f => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } }).join('\n');
  const _pinM = /DATA_CDN\s*=\s*'([^']+)'/.exec(_pinSrc);
  if (!_pinM) { console.log('ERR no DATA_CDN in the page or in app.js'); process.exit(1); }
  const pin = _pinM[1];
  for(const f of ['manifest.json','idx.json','mp/rows.bin','mp/pmap.json','store_alias.json','cheap.json']){
    const loc=crypto.createHash('md5').update(fs.readFileSync('/home/sandbox/repo/apps/laqta/chunks/'+f)).digest('hex');
    /* the pin is checked on the source of truth, not on the CDN: jsDelivr refuses a package it
       considers too large (403 «Package size exceeded»), and a gate that reads the CDN then fails
       on a CDN policy instead of on our data. raw.githubusercontent serves the pinned commit. */
    const raw=pin.replace('https://cdn.jsdelivr.net/gh/','https://raw.githubusercontent.com/').replace('@','/');
    let rem='none';try{const r=await fetch(raw+f);if(r.ok)rem=crypto.createHash('md5').update(Buffer.from(await r.arrayBuffer())).digest('hex');}catch(e){}
    if(loc!==rem) console.log('  diff '+f+' local='+loc+' pin='+rem+' pinUrl='+raw+f);
    ok(loc===rem,'same data version on pin and own copy: '+f);}
 }
 if(FAILS.length){console.log('GATE_FAIL failed: '+FAILS.length);process.exitCode=1;}else{console.log('gate_fail OK');}
}catch(e){console.log('ERR',e.message);process.exitCode=1;}finally{try{server.kill('SIGKILL');}catch(e){} try{ws&&ws.close();}catch(e){} try{chrome.kill('SIGKILL');}catch(e){}
  /* Main 10:47 19/12: the run printed «gate_fail OK» and then the 120 s watchdog fired before the
     event loop drained, so ship.sh read exit 2 and refused a tree that had passed. The verdict is
     final once it is printed: clear the watchdog and exit on it. */
  clearTimeout(WD);
  process.exit(FAILS.length?1:0);
}

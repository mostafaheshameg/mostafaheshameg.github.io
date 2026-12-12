import { spawn } from 'child_process';
const server=spawn('python3',['-m','http.server','8983','--bind','127.0.0.1'],{cwd:'/home/sandbox/repo',stdio:'ignore'});
const CDP=9524, sleep=ms=>new Promise(r=>setTimeout(r,ms));
class C{constructor(w){this.w=w;this.i=0;this.p=new Map();w.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&this.p.has(m.id)){const{res,rej}=this.p.get(m.id);this.p.delete(m.id);m.error?rej(new Error(m.error.message)):res(m.result);}});}
 send(m,p={},s){const id=++this.i;const o={id,method:m,params:p};if(s)o.sessionId=s;this.w.send(JSON.stringify(o));return new Promise((res,rej)=>this.p.set(id,{res,rej}));}}
const chrome=spawn('google-chrome',['--headless=new','--disable-gpu','--no-sandbox','--no-first-run','--remote-debugging-port='+CDP,'--user-data-dir=/tmp/brl-'+process.pid,'about:blank'],{stdio:'ignore'});
let ws;
const R=async(c,s,ex)=>{const r=await c.send('Runtime.evaluate',{expression:ex,returnByValue:true,awaitPromise:true,timeout:120000},s);return r.exceptionDetails?('EXC '+(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||r.exceptionDetails.text)):r.result.value;};
try{
 let u=null;for(let i=0;i<80&&!u;i++){try{u=(await (await fetch('http://127.0.0.1:'+CDP+'/json/version')).json()).webSocketDebuggerUrl;}catch(e){await sleep(250);}}
 ws=new WebSocket(u); await new Promise((r,j)=>{ws.addEventListener('open',r);ws.addEventListener('error',()=>j(new Error('ws')));});
 const c=new C(ws); const {targetId}=await c.send('Target.createTarget',{url:'about:blank'});
 const {sessionId}=await c.send('Target.attachToTarget',{targetId,flatten:true});
 await c.send('Runtime.enable',{},sessionId); await c.send('Page.enable',{},sessionId);
 await c.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true},sessionId);

 const S=`(()=>{try{window.__dbg={al:Object.keys(window.STORE_ALIAS||{}).length,k:(window.STORE_ALIAS||{})['kenzae'],sfu:(typeof storeFromUrl==='function')?storeFromUrl():'nofn',ex:(typeof storeExists==='function')?storeExists('kanzae'):'nofn'}}catch(e){window.__dbg='ERR '+e.message}const vis=[...document.querySelectorAll('#grid .card')].filter(x=>x.offsetParent!==null).length;const b=document.getElementById('stMissingBox');const g=document.getElementById('gridcount');return {visibleCards:vis,missingMsgs:document.querySelectorAll('#stMissingBox').length,msgVisible:!!(b&&b.offsetParent),counter:g&&!g.hidden?g.textContent.trim().slice(0,45):'',url:location.search+location.hash,dbg:window.__dbg,msg:(b?b.textContent.slice(0,70):'')}})()`;
 let F=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)F++;};
 const cases=[['?store=kenzae','alias',o=>o.visibleCards===23&&!o.msgVisible&&/store=kanzae/.test(o.url)],['?store=hyperone-0','alias',o=>o.visibleCards>=40&&!o.msgVisible&&/store=hyperone/.test(o.url)],['#/s/kenzae','alias',o=>o.visibleCards===23&&!o.msgVisible],['?store=andia','dead',o=>o.visibleCards===0&&o.missingMsgs===1&&o.msgVisible],['?store=zzz-no-such-shop','dead',o=>o.visibleCards===0&&o.missingMsgs===1&&o.msgVisible]];
 for(const [q,kind,test] of cases){
   await c.send('Page.navigate',{url:'http://127.0.0.1:8983/apps/laqta/'+(q[0]=='#'?'?cb=1'+q:q+'&cb='+Date.now())},sessionId);
   await sleep(11000); const t=await R(c,sessionId,S);
   ok(test(t),'old-link/'+kind+' '+q+' '+JSON.stringify({cards:t.visibleCards,msgs:t.missingMsgs,msgVisible:t.msgVisible,counter:t.counter}));
 }
 if(F){console.log('GATE_FAIL links '+F);process.exitCode=1;}else console.log('gate_links OK');
}catch(e){console.log('ERR',e.message);}finally{try{server.kill('SIGKILL');}catch(e){} try{ws&&ws.close();}catch(e){} try{chrome.kill('SIGKILL');}catch(e){}}

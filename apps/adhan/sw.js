/* © 2026 Mostafa Hesham. Offline shell for the Adhan app. Bump VERSION on every deploy. */
const VERSION="adhan-v3";
const SHELL=["./","./index.html","./manifest.webmanifest","./icon.svg","./icon-192.png","./icon-512.png","./badge-96.png","/auth.js?v=4"];
const AUDIO=["audio/v1.mp3","audio/v2.mp3","audio/v3.mp3","audio/v4.mp3","audio/v5.mp3"];
self.addEventListener("install",e=>{
  e.waitUntil(caches.open(VERSION).then(c=>Promise.allSettled(SHELL.concat(AUDIO).map(f=>c.add(f)))).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",e=>{
  e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith("adhan-")&&x!==VERSION).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));
});
async function rangeResp(req,res){
  const buf=await res.arrayBuffer(),m=/bytes=(\d*)-(\d*)/.exec(req.headers.get("range")||"");
  if(!m)return res;
  const size=buf.byteLength,start=m[1]?+m[1]:0,end=m[2]?Math.min(+m[2],size-1):size-1;
  return new Response(buf.slice(start,end+1),{status:206,headers:{"Content-Type":res.headers.get("Content-Type")||"audio/mpeg","Content-Range":`bytes ${start}-${end}/${size}`,"Content-Length":String(end-start+1),"Accept-Ranges":"bytes"}});
}
self.addEventListener("fetch",e=>{
  const req=e.request,u=new URL(req.url);
  if(req.method!=="GET"||u.origin!==location.origin)return;
  if(!u.pathname.includes("/adhan/"))return; // only our own folder
  e.respondWith((async()=>{
    const cache=await caches.open(VERSION);
    const hit=await cache.match(req,{ignoreSearch:true,ignoreVary:true});
    const isAudio=u.pathname.endsWith(".mp3");
    if(isAudio){
      let res=hit||await cache.match(u.pathname);
      if(!res){try{res=await fetch(u.pathname);if(res.ok)cache.put(u.pathname,res.clone())}catch(_){return Response.error()}}
      return req.headers.get("range")?rangeResp(req,res):res;
    }
    try{const net=await fetch(req);if(net.ok)cache.put(req,net.clone());return net}
    catch(_){return hit||(await cache.match("./index.html"))||Response.error()}
  })());
});
self.addEventListener("notificationclick",e=>{
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type:"window"}).then(l=>l.length?l[0].focus():self.clients.openWindow("./")));
});

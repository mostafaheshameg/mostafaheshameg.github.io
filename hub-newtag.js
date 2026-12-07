(function(){
  var MAX=14, KEY='hub.rel.v1';
  /* لو true: الشارة تفضل ظاهرة لما مفيش تاريخ في بيانات التطبيق. لو false: تتشال. */
  var FAIL_OPEN=true;
  function today(){return Math.floor(Date.now()/864e5);}
  function load(){try{var o=JSON.parse(localStorage.getItem(KEY)||'null');if(o&&o.d===today()&&o.m)return o.m;}catch(e){}return {};}
  function save(m){try{localStorage.setItem(KEY,JSON.stringify({d:today(),m:m}));}catch(e){}}
  var cache=load();
  function apply(tag,dateStr){
    if(!dateStr){if(!FAIL_OPEN)tag.style.display='none';return;}
    var t=Date.parse(dateStr);
    if(isNaN(t)){if(!FAIL_OPEN)tag.style.display='none';return;}
    if(Math.floor((Date.now()-t)/864e5)>=MAX)tag.style.display='none';
  }
  function check(tag,href){
    var base=href.replace(/\/+$/,'')+'/';
    var rel=cache[base];
    if(rel!==undefined){apply(tag,rel);return;}
    var slug=base.replace(/\/+$/,'').split('/').pop();
    var JSON_ONLY={fatteh:1,match:1,penalty:1,wasselha:1};
    var first=JSON_ONLY[slug]?'manifest.json':'manifest.webmanifest';
    var second=JSON_ONLY[slug]?'manifest.webmanifest':'manifest.json';
    fetch(base+first,{cache:'no-store'}).then(function(r){
      return r.ok?r.json():fetch(base+second,{cache:'no-store'}).then(function(r2){return r2.ok?r2.json():null;});
    }).then(function(j){
      var v=(j&&(j.release_date||j.releaseDate||j.date))||'';
      cache[base]=v;save(cache);apply(tag,v);
    }).catch(function(){cache[base]='';save(cache);apply(tag,'');});
  }
  function run(){
    var tiles=document.querySelectorAll('#list a.app-link');
    for(var i=0;i<tiles.length;i++){
      var a=tiles[i],tag=a.querySelector('.tag');
      if(!tag||tag.textContent.trim()!=='جديد')continue;
      check(tag,a.getAttribute('href')||'');
    }
  }
  run();
  var q=document.getElementById('q');if(q)q.addEventListener('input',function(){setTimeout(run,60);});
  var f=document.getElementById('filters');if(f)f.addEventListener('click',function(){setTimeout(run,60);});
  window.addEventListener('pageshow',function(){setTimeout(run,60);});
})();

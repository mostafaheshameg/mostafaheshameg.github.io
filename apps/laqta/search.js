/* laqta search engine for the new design page - the shard engine from the beta
   bundle (search plan patch abb95a8e9f4041dc8530bd662f1d6427). No UI, no local scan. */
var zn = '../chunks';
var _t = [], Bt = [], $n = null, Ft = 0, Nt = 0, Ur = 0;
var h = Object.create(null);
function ga(){}
function Xn(list){ for (var i=0;i<list.length;i++){ var d=list[i]; if(d&&d.id) h[d.id]=d; } }
var S=/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g;function j(t){var _v=String(t||"").toLowerCase().replace(/تليفزيون/g,"تلفزيون").replace(/ستانليس/g,"ستانلس").replace(/سبلت/g,"سبليت").replace(/لاب\s*توب/g,"لابتوب");return _v.toLowerCase().replace(S,"").replace(/[\u0660-\u0669]/g,function(t){return String(t.charCodeAt(0)-1632)}).replace(/[\u06F0-\u06F9]/g,function(t){return String(t.charCodeAt(0)-1776)}).replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه").replace(/ؤ/g,"و").replace(/ئ/g,"ي").replace(/[^\p{L}\p{N}]+/gu," ").trim()}var E={"كهربا":"كهرباء","شامبوا":"شامبو","شمبو":"شامبو","ايفون":"iphone","ايفونات":"iphone","ايفونx":"iphone","لينوفو":"lenovo","توشيبا":"toshiba","هواوي":"huawei","اوبو":"oppo","ريلمي":"realme","نوكيا":"nokia","انفنكس":"infinix","تيفال":"tefal","فيليبس":"philips","مبايل":"موبايل","ثلجه":"ثلاجه","تلفزين":"تليفزيون","تليفزيو":"تليفزيون","تليفن":"تليفزيون","ميكوويف":"ميكروويف","مكرويف":"ميكروويف","ميكروف":"ميكروويف","ماكروويف":"ميكروويف","بنطون":"بنطلون","جكيت":"جاكيت","بتوجاز":"بوتاجاز","بوجاز":"بوتاجاز","بوتاز":"بوتاجاز","مكسه":"مكنسه","سخن":"سخان","مكنه":"ماكينه","مكاه":"ماكينه","فسان":"فستان","بفان":"فستان","سرر":"سرير","غسه":"غساله","كوتي":"كوتشي","سماع":"سماعات","نسكفيه":"نسكافيه","نسكايه":"نسكافيه","خلا":"خلاط","لابوب":"لابتوب","تيرت":"تيشيرت","درسه":"دراجه","فواه":"فواكه","راتر":"راوتر","راور":"راوتر","طام":"طعام","بامبز":"pampers","اطف":"اطفال","رجلي":"رجالي","القشه":"قشطه","شولدرز":"شولدر","مولفكس":"مولفيكس","طابه":"طابعه","مكوي":"مكواه","مكوه":"مكواه","جهينه":"juhayna","المراعي":"almarai","دومتي":"domty","كلوروكس":"clorox","نستله":"nestle","اولكر":"ulker","بريل":"pril","ايديال":"ideal","بيتي":"betty","سامسونج":"samsung","شاومي":"xiaomi","لوريال":"loreal","نيفيا":"nivea","فيري":"fairy","بيرسيل":"persil","شيبسي":"chipsy","كوكاكولا":"coca cola","بيبسي":"pepsi","بامبرز":"pampers","رخيص":"","حلو":"","اصلي":"","جديد":"","كبير":"","صغير":"","نضيف":"","جميل":"","رهيب":"","جامد":"","احسن":"","افضل":"","ارخص":"","اوفر":"","سعر":"","سعرها":"","بكام":"","كام":"","عايز":"","عاوز":"","ادور":"","دور":"","علي":"","عن":"","من":"","في":"","مع":"","و":"","او":"","ال":"","عندكم":"","عندك":"","محتاج":"","ممكن":"","لو":"","سمعت":"","ياريت":"","موبيل":"موبايل","مبايل":"موبايل","تلفون":"تليفون","تلاجه":"ثلاجه","تليفزيون":"تلفزيون","تخفيضات":"","تخفيض":"","خصومات":"","خصم":"","عروض":"","عرض":"","اوفر":"","ديال":"","ارخص":"","سيل":"","فلاش":"","اوكازيون":"","اوكازيونات":"","ترايمر":"تريمر","ترامير":"تريمر","تريمير":"تريمر","شامبوا":"شامبو","شمبو":"شامبو","بنطون":"بنطلون","بنتلون":"بنطلون","بنطلونات":"بنطلون","تلفزين":"تليفزيون","تلفزيون":"تلفزيون","تلفزيونه":"تليفزيون","جكيت":"جاكيت","جاكت":"جاكيت","بوجاز":"بوجازة","بوجازات":"بوجازة","مكوى":"مكواه","مكوه":"مكواه","مكواة":"مكواه","تلاة":"تلاجه","تلايه":"تلاجه","مكسة":"مكنسه","مكنسة":"مكنسه","عجة":"عجله","عجله":"عجله","نسكفيه":"نسكافيه","نسكافية":"نسكافيه","سكرناعم":"سكر","مصفاية":"مصفاه","مصفاه":"مصفاه","مروحه":"مروحه","سخانه":"سخان","سخانة":"سخان","جزمه":"حذاء","جزم":"حذاء","شوز":"حذاء","حجات":"حاجه","اوضه":"غرفه","اوضة":"غرفه","دريس":"فستان","كوتشي":"حذاء","بليه":"بليه","ميكب":"مكياج","سكين كير":"عنايه بالبشره","برفان":"عطر"},T=null,I=0,A=0;function L(){T||I||A||(I=1,Jn(function(){try{return zn.replace(/chunks\/?$/,"ar")+"/lex.json"}catch(t){return"ar/lex.json"}}()).then(function(t){var n=Object.create(null);t&&"object"==typeof t&&!Array.isArray(t)&&(Object.keys(t).forEach(function(e){var r=j(e);if(r){var a=t[e];if(Array.isArray(a)){var i=n[r]||(n[r]=[]);a.forEach(function(t){var n=j(t);n&&n!==r&&i.indexOf(n)<0&&i.length<8&&i.push(n)})}}}),Object.keys(n).forEach(function(t){n[t].slice(0,8).forEach(function(e){var r=n[e]||(n[e]=[]);r.indexOf(t)<0&&r.length<8&&r.push(t)})})),T=n,I=0,"search"===Kr().seg[0]&&ga()}).catch(function(){T=Object.create(null),I=0,A=1,"search"===Kr().seg[0]&&ga()}))}function C(t,_noT){var n=[],e=Object.create(null);if(t.length>=5&&0===t.indexOf("ال")){var r=t.slice(2);r.length>=4&&(n.push(r),e[r]=1)}e[t]||(n.push(t),e[t]=1);var a=_noT?null:T&&T[t];if(!a&&!_noT&&T&&(a=0===t.indexOf("ال")?T[t.slice(2)]:T["ال"+t]),a)for(var i=0;i<a.length&&n.length<9;i++){var o=a[i];o&&!e[o]&&(e[o]=1,n.push(o))}return n}function z(t){return String(null==t?"":t).replace(/[&<>"']/g,function(t){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[t]})}function q(t){var n=Number(t)||0;return(Math.floor(100*n)/100).toLocaleString("ar-EG",{maximumFractionDigits:n%1?2:0})}function D(t){var n="number"==typeof t.o&&t.o>t.p&&!Uv(t);return'<span class="price">'+q(t.p)+" <small>ج.م</small></span>"+(n?'<span class="old">'+q(t.o)+" ج.م</span>":"")}function M(t){var n=Number(t.o),e=Number(t.p);return n>e?Math.round(100*(n-e))/100:0}function B(t){var n=new Date(t);if(isNaN(n))return"";var e=n.getHours(),r=n.getMinutes(),a=e<12?"ص":"م",i=e%12||12;return n.getDate()+" "+["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"][n.getMonth()]+" "+i+":"+(r<10?"0":"")+r+" "+a}function _(t){var n=document.getElementById("toast");n.firstChild.textContent=t,n.classList.add("on"),clearTimeout(_._t),_._t=setTimeout(function(){n.classList.remove("on")},1900)}function N(t){return x.saved.indexOf(t)>-1}var F={},P={};function R(t){return fetch(t+"?t="+Date.now(),{cache:"no-store"}).then(function(t){if(!t.ok)throw 0;return t.json()})}function U(t,n,e,r,a){return 1===t?n:2===t?e:t>=3&&t<=10?t+" "+r:t+" "+a}function H(t){var n=Math.round(100*Number(t))/100;return n.toLocaleString("en-US",{maximumFractionDigits:n%1?2:0})}var Q=["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];function $(t,n){var e=new Date(t);if(isNaN(e))return"";var r=e.getHours(),a=e.getMinutes(),i=r<12?"ص":"م",o=r%12||12;return e.getDate()+" "+Q[e.getMonth()]+(n?"":" "+o+":"+(a<10?"0":"")+a+" "+i)}function W(t,n){var e='<div class="hh"><h2>السعر عبر الوقت</h2>';if(!t||!t.length)return'<div class="cardx">'+e+'</div><div class="msg"><b>لسه مفيش تاريخ سعري</b>بنبدأ نسجّل السعر من أول ما نتابع العرض، وأول تغيير هيبان هنا.</div></div>';if(1===t.length)return'<div class="cardx">'+e+'<span>نقطة واحدة</span></div><div class="now"><b>'+H(t[0].p)+'</b><i>ج.م</i></div><div class="msg"><b>سجّلنا نقطة واحدة بس</b>'+H(t[0].p)+" ج.م في "+$(t[0].t)+"<br>مفيش خط لأنه مفيش تغيير اتسجل لسه.</div></div>";var r=t[t.length-1],a=t[t.length-2],i=t.filter(function(n,e){return e>0&&n.p!==t[e-1].p}).length,o="number"==typeof n&&Math.abs(n-r.p)>.009?'<div class="fine" style="font-size:9.5px;color:var(--ink3);margin-top:6px">آخر نقطة مسجّلة: '+H(r.p)+" ج.م في "+$(r.t)+"</div>":"";return'<div class="cardx">'+e+"<span>"+U(t.length,"نقطة واحدة","نقطتين","نقاط","نقطة")+'</span></div><div class="now"><b>'+H("number"==typeof n?n:r.p)+"</b><i>ج.م دلوقتي</i><em>من "+$(t[0].t,!0)+"</em></div>"+function(t){var n=t.map(function(t){return t.p}),e=Math.min.apply(null,n),r=Math.max.apply(null,n),a=new Date(t[0].t).getTime(),i=new Date(t[t.length-1].t).getTime()-a||1;function o(t){return 4+(t-a)/i*260}function s(t){return 12+66*(1-(t-e)/(r-e||1))}for(var l="",c=0;c<t.length;c++){var u=o(new Date(t[c].t).getTime()),f=s(t[c].p);l+=(c?"L":"M")+u.toFixed(1)+" "+f.toFixed(1),c<t.length-1&&(l+="L"+o(new Date(t[c+1].t).getTime()).toFixed(1)+" "+f.toFixed(1))}var d='<svg viewBox="0 0 268 92" role="img" aria-label="تاريخ السعر"><line x1="0" y1="78" x2="268" y2="78" stroke="#2a3038"/><path d="'+l+'" fill="none" stroke="#f2efe6" stroke-width="2" stroke-linejoin="round"/>';t.forEach(function(n,e){var r=o(new Date(n.t).getTime()),a=s(n.p),i=e===t.length-1;d+='<circle cx="'+r.toFixed(1)+'" cy="'+a.toFixed(1)+'" r="'+(i?4:2.4)+'" fill="'+(i?"#fff":"#0d1013")+'" stroke="#fff" stroke-width="1.5"/>'});var v=$(t[0].t,!0),p=$(t[t.length-1].t,!0);return v===p&&(p=$(t[t.length-1].t).replace(v+" ","")),d+='</svg><div class="axrow"><span>'+v+"</span><span>"+p+"</span></div>"}(t)+'<div class="chg">آخر حركة: <b>'+H(a.p)+" ← "+H(r.p)+" ج.م</b> · "+$(r.t)+"<br>اتغيّر "+U(i,"مرة واحدة","مرتين","مرات","مرة")+" · "+U(t.length,"نقطة واحدة","نقطتين","نقاط","نقطة")+"</div>"+o+"</div>"}function J(t,n){if(!t||!t.members||!t.members.length)return'<div class="cardx stx"><div class="hh"><h2>نفس المنتج في متاجر تانية</h2></div><div class="msg"><b>لسه ملقيناش المنتج ده في متجر تاني</b>لما نلاقيه هنقارن السعر هنا، والأرخص هيتعلّم.</div></div>';var e={},r=[];t.members.forEach(function(t){if("number"==typeof t.p&&isFinite(t.p)){var n=String(t.s||""),a=e[n];if(!a)return e[n]=t,void r.push(t);var i=!1!==t.avail?1:0,o=!1!==a.avail?1:0;(i>o||i===o&&t.p<a.p)&&(e[n]=t,r[r.indexOf(a)]=t)}}),r.sort(function(t,n){return t.p-n.p});for(var a=-1,i=0;i<r.length;i++)if(!1!==r[i].avail){a=i;break}var o="",s=n&&"number"==typeof n.p?n.p:NaN;if(a>=0&&isFinite(s)&&r[a].p<s-.5){var l=s-r[a].p,c=z(m[r[a].s]||r[a].s||"متجر");o='<div class="tipx">'+(String(r[a].s)===String(n.s)?"نفس المنتج أرخص بـ <b>"+H(l)+" ج.م</b> من بائع تاني على "+c:"نفس المنتج أرخص بـ <b>"+H(l)+" ج.م</b> عند "+c)+"</div>"}var u=1,f=!0;r.forEach(function(t){var n="number"==typeof t.conf?t.conf:0;n<u&&(u=n),"barcode"!==t.method&&(f=!1)});var d=f&&u>=.9,v=t.key&&t.key.method?String(t.key.method):"",p=t.key&&t.key.value?String(t.key.value)+(t.key&&t.key.size?" · "+String(t.key.size):""):"",h='<div class="cardx stx"><div class="hh"><h2>نفس المنتج في '+U(r.length,"متجر واحد","متجرين","متاجر","متجر")+'</h2><span class="conf'+(d?" ok":"")+'">'+(d?"مطابقة مؤكدة":"مطابقة تقريبية")+"</span></div>";(h+=r.map(function(t,n){return'<a class="strow2" href="'+z(t.u||"#")+'" target="_blank" rel="noopener nofollow sponsored"><span class="nm"><b>'+z(Zt(t.s))+"</b>"+(n===a?' <span class="chp">الأرخص</span>':"")+(!1===t.avail?' <span class="offx">(مش متوفر)</span>':"")+(t.t&&$(t.t,!0)?"<u>آخر تحقق "+$(t.t,!0)+"</u>":"")+'</span><span class="pr"'+(!1===t.avail?' style="opacity:.55"':"")+">"+H(t.p)+" ج.م"+(t.o&&t.o>t.p?"<s>"+H(t.o)+"</s>":"")+"</span></a>"}).join(""),d)||(h+='<div class="fine">'+(p?"اتطابقوا على "+({model:"الموديل",barcode:"الباركود",name:"الاسم",image:"الصورة",sku:"الكود"}[v]||"الاسم")+" «"+z(p)+"»، مش على الباركود. ":"المطابقة بالاسم والصور مش باركود. ")+"اتأكد من "+("model"===v?"الموديل بالظبط":"المقاس واللون")+" قبل الشراء.</div>");return o+h+"</div>"}function V(){return"Notification"in window&&"serviceWorker"in navigator}function X(){return V()?"granted"===Notification.permission&&x.notif?"on":"denied"===Notification.permission?"denied":"off":"unsupported"}var G="https://laqta-push.mostafaheshameg.workers.dev";function Y(){return"serviceWorker"in navigator&&"PushManager"in window&&"Notification"in window}function K(t){for(t=String(t).replace(/-/g,"+").replace(/_/g,"/");t.length%4;)t+="=";for(var n=atob(t),e=new Uint8Array(n.length),r=0;r<n.length;r++)e[r]=n.charCodeAt(r);return e}function Z(){var t,n={};for(t in x.alerts)x.alerts[t]&&(n[t]=x.alerts[t]);return n}function tt(t,n){return fetch(G+t,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(n)}).then(function(t){return t.json().then(function(n){return(n=n||{}).status=t.status,n},function(){return{ok:!1,status:t.status}})}).catch(function(){return{ok:!1,offline:!0}})}function nt(){return Y()&&"granted"===Notification.permission?navigator.serviceWorker.ready.then(function(t){return function(t){return t.pushManager.getSubscription().then(function(n){return n||t.pushManager.subscribe({userVisibleOnly:!0,applicationServerKey:K("BINJGBWLYqz745j55f2c-hw_VNQ-oZYKitBjczDD2guhwCRaFv3veO45Ta173eodIxzmbA1IihQQ4B6nsCGfAtE")})})}(t).then(function(t){return tt("/subscribe",{subscription:t.toJSON(),alerts:Z(),ua:(navigator.userAgent||"").slice(0,120)}).then(function(t){return t&&t.ok&&(x.pushOn=!0,k()),t})})}).catch(function(){return!1}):Promise.resolve(!1)}function et(){return Y()&&"granted"===Notification.permission&&x.notif&&v?navigator.serviceWorker.ready.then(function(t){return t.pushManager.getSubscription().then(function(t){return t?tt("/sync",{endpoint:t.endpoint,alerts:Z()}).then(function(t){return t&&404===t.status?nt():t}):nt()})}).catch(function(){return!1}):Promise.resolve(!1)}function rt(t,n,e){try{navigator.serviceWorker.ready.then(function(r){r.showNotification(t,{body:n,icon:"icon.svg",badge:"icon.svg",dir:"rtl",lang:"ar",tag:"laqta",data:{url:e||"./"}})}).catch(function(){})}catch(t){}}function at(){Tt=null,It=-1,At=0,Lt=0,p={},(v.oos||[]).forEach(function(t){p[t.id]=t}),v.deals.forEach(function(t){t.store&&!t.s&&(t.s=t.store),t.s||(t.s="amazon"),h[t.id]=t;var n=Number(t.o),e=Number(t.p),r=0===t.pct||t.pct?Number(t.pct):NaN;t.pct=isFinite(r)?r:isFinite(n)&&isFinite(e)&&n>0&&e>=0&&n>e?Math.round((n-e)/n*100):0,t._save=Math.max(0,n-e)}),v.cats.forEach(function(t){g[t.id]=t.n}),Object.keys(r).forEach(function(t){g[t]||(g[t]=r[t])}),v.stores.forEach(function(t){m[t.id]=t.n,y[t.id]=t.sn||t.n,b[t.id]=t.c||"#334155"}),Object.keys(e).forEach(function(t){m[t]||(m[t]=e[t]),y[t]||(y[t]=i[t])}),m.spinneys="سبينس",y.spinneys="سبينس",b.spinneys="#15803d",m.carrefour="كارفور",y.carrefour="كارفور",b.carrefour="#1d4ed8",m["2b"]="٢ب",y["2b"]="٢ب",b["2b"]="#e30613",m.kenzz="كنز",y.kenzz="كنز",b.kenzz="#b45309"}function it(t){return h[t]}function ot(t){return!x.store.length||x.store.indexOf(t.s)>-1}function st(){return v.deals.filter(function(t){return ut(t)&&ot(t)&&dt(t)})}function lt(t){var n=x.all;x.all=t;var e=st().length;return x.all=n,e}function ct(){if(Dn.man&&ve("all")){var t={};return v.deals.forEach(function(n){t[n.s]=(t[n.s]||0)+1}),Object.keys(Dn.man.counts&&Dn.man.counts.store||{}).forEach(function(n){"number"!=typeof t[n]&&(t[n]=0)}),t}if(Dn.man){var n=Dn.man.counts&&Dn.man.counts.store||{};if(Object.keys(n).length)return n}for(var e={},r=0;r<v.deals.length;r++){var a=v.deals[r].s;e[a]=(e[a]||0)+1}return e}function ut(t){return(t.pct||0)>=x.minDisc}function ft(t){return yn(t).length>0}function dt(t){if(!t)return!1;var _o=Number(t.o)||0,_p=Number(t.p)||0,_c=Number(t.pct)||0;if(t.price_unverified||_c>=85||(_p>0&&_o>=5*_p))return!1;return(x.offOnly?ft(t):!!x.store.length||(x.all||t.pct>0))}var vt=0,pt={on:!1,busy:null,items:[],ids:{},best:{},worst:{},tried:0};function ht(t){var n=pt.best[t.gid],e=pt.worst[t.gid];return"number"!=typeof n||"number"!=typeof e?-1:Math.max(0,e-n)}var gt=null,mt=-1;function yt(t){if(!t||!t.gid)return null;var n=function(){var t=0;for(var n in h)t++;if(gt&&mt===t)return gt;var e=Object.create(null);for(var r in h){var a=h[r];if(a&&a.gid){var i=Number(a.p);if(isFinite(i)&&!(i<=0)&&!nn(a)){var o=e[a.gid]||(e[a.gid]=Object.create(null)),s=String(a.s||"");(!(s in o)||i<o[s])&&(o[s]=i)}}}return gt=e,mt=t,e}()[t.gid];if(n){var e=[];for(var r in n)e.push(n[r]);if(e.length>1)return e.sort(function(t,n){return t-n}),{best:e[0],second:e[1]}}var a=pt.best[t.gid],i=pt.worst[t.gid];return"number"==typeof a&&"number"==typeof i&&i>a?{best:a,second:i}:null}function bt(t){var n=function(t){var n=yt(t);if(!(n&&n.second>0))return-1;var e=Number(t.p);if(!isFinite(e)||Math.abs(e-n.best)>.5)return-1;var r=Math.round((n.second-n.best)/n.second*100);return r>=5&&r<=60?r:-1}(t);return n<0?"":'<span class="cmpb">أرخص من التاني بـ'+H(n)+"٪</span>"}function xt(){return pt.items.length>0}function wt(t){return pt.items.filter(function(n){return"all"===t||n.c===t}).filter(ut).filter(ot).sort(function(t,n){var e=ht(t),r=ht(n);return r!==e?r-e:(n.pct||0)-(t.pct||0)})}function kt(){return pt.busy||(pt.busy=Jn(zn+"/gidx.json").then(function(t){var n=(t&&t.items||[]).filter(function(t){return"number"==typeof t.best&&"number"==typeof t.worst&&t.worst-t.best>0});if(n.length){n.forEach(function(t){t.store&&!t.s&&(t.s=t.store),pt.ids[t.id]=1,t.gid&&"number"==typeof t.best&&(pt.best[t.gid]=t.best),t.gid&&"number"==typeof t.worst&&(pt.worst[t.gid]=t.worst)}),pt.items=n,pt.on=!0,at(),(pt.items||[]).forEach(function(t){h[t.id]||(t.store&&!t.s&&(t.s=t.store),t.s||(t.s="amazon"),t._cmpx=1,h[t.id]=t)}),_a();var e=Kr().seg;!x.cmpOnly&&e.length&&"c"!==e[0]||ga()}}).catch(function(){pt.busy=null,x.cmpOnly&&(x.cmpOnly=!1,k(),_a(),ga())})),pt.busy}function Ot(){return Dn&&Dn.man&&Dn.man.counts&&Dn.man.counts.plain||0}function St(){var t=Dn&&Dn.man&&Dn.man.counts;if(!t||!t.store||!x.store.length)return null;var n=0,e=!0;if(x.store.forEach(function(r){"number"!=typeof t.store[r]?e=!1:n+=t.store[r]}),!e)return null;var r=null;if(ye("all")){for(var a=0,i=0;i<v.deals.length;i++){var o=v.deals[i];ot(o)&&(o.pct||0)>0&&a++}r=a}return{tot:n,disc:r}}function jt(t,n){return t=t.slice(),"cheap"===n?t.sort(function(t,n){return t.p-n.p}):"exp"===n?t.sort(function(t,n){return n.p-t.p}):"new"===n?t.reverse():t.sort(function(t,n){var e=Et(t),r=Et(n);return e!==r?e-r:n.pct-t.pct}),t}function Et(t){if(!t)return 0;if(void 0!==t._st)return t._st;var n=function(t){return!!t&&"amazon"===String(t.s||"")&&!!kn(t)}(t)?1:0;try{t._st=n}catch(t){}return n}var Tt=null,It=-1,At=0,Lt=0;function Ct(t){Tt||(Tt=Object.create(null));var n=performance.now(),e=v.deals.length;for(At>e&&(At=0,Tt=Object.create(null),It=-1);At<e;){var r=v.deals[At];if(r)for(var a=(j(r.t)+" "+(g[r.c]||"")).split(" ").filter(Boolean),i={},o=0;o<a.length;o++){var s=a[o];i[s]||(i[s]=1,(Tt[s]||(Tt[s]=[])).push(At))}if(At++,performance.now()-n>t)break}return It=At,window.__lqPerf&&(window.__lqPerf.idxRows=At),At>=v.deals.length}function zt(t){Lt=0,Ct(t&&t.timeRemaining?Math.max(3,t.timeRemaining()-2):8)||qt()}function qt(){Lt||(Lt=1,window.requestIdleCallback?requestIdleCallback(zt,{timeout:1200}):setTimeout(function(){zt(null)},60))}function Dt(t){Tt&&It===v.deals.length||function(){for(;!Ct(25););}();for(var n=Object.keys(Tt),e=null,r=0;r<t.length;r++){for(var a=t[r],i=Object.create(null),o=0,s=0;s<a.length;s++)for(var l=a[s],c=0;c<n.length;c++)if(n[c].indexOf(l)>-1)for(var u=Tt[n[c]],f=0;f<u.length;f++)i[u[f]]||(i[u[f]]=1,o++);if(!o)return null;if(null===e)e=i;else{var d=Object.create(null);for(var p in e)i[p]&&(d[p]=1);if(e=d,!Object.keys(e).length)return null}}return e}var Mt=null,Bt=null,_t=null,Nt=0,Ft=0;var ShBuild="202612092115";
var Sh={ready:0,fail:0,loading:0,wq:Object.create(null),pmap:null,rb:null,dv:null,words:Object.create(null),pages:Object.create(null),pend:Object.create(null),done:Object.create(null),recs:Object.create(null),slices:null,rowsBusy:0,wkey:Object.create(null),slinfo:Object.create(null),rdone:Object.create(null),nobkt:Object.create(null),split:Object.create(null),splitBusy:0,s2off:0,bdir:Object.create(null),wsrc:Object.create(null)};
/* the data files (rows.bin, pmap.json, acc.bin) are cached for 10 minutes, so their URL has to
   change with every build. The page loads this file as search.js?v=<build>, so the build stamp
   travels in the script tag: a data rebuild shipped with a new ?v= can never be read next to a
   cached row table from the build before it. ShBuild stays as the fallback for a bare load. */
try{var _lqv=/[?&]v=([^&]+)/.exec((document.currentScript||{}).src||"");if(_lqv)window.__lqDataV=decodeURIComponent(_lqv[1]);}catch(e){}
function ShVSuf(){var v="";try{v=window.__lqDataV||ShBuild||$n||""}catch(e){}return v?"?v="+encodeURIComponent(v):""}
function ShV(p){return zn+"/mp/"+p+ShVSuf()}
function ShMode(){try{window.__shState=Sh}catch(e){}return Sh.ready&&Sh.pmap?1:0}
/* a 200 with an empty body is not a success. GitHub Pages served pmap.json as 0 bytes while the
   repo held 37 KB, and the whole engine died with it: the map never arrived, window.LQ stayed
   undefined and every search sat on «بنجهّز البحث…» for ever. Every data file is asked from the
   site first; when it comes back empty or fails, the same file is asked from the CDN pin the page
   carries (window.LQ_CDN), which is the same commit's bytes. */
var _lqSizes = null;
/* the exact byte length of every data file, written by tools/gen_sizes.py on each publish: a
   response cut short still parses sometimes, so «it parsed» is not the test any more */
function ShSizes(){
  if(_lqSizes) return Promise.resolve(_lqSizes);
  return fetch(zn + "/sizes.json" + ShVSuf(), {cache:"default"})
    .then(function(r){ return r.ok ? r.json() : null; })
    .then(function(d){ _lqSizes = d || {}; return _lqSizes; })
    .catch(function(){ _lqSizes = {}; return _lqSizes; });
}
function ShFetch(p){
  var key = "mp/" + p;
  function get(u){
    return fetch(u, {cache:"default"}).then(function(r){ return r.ok ? r.arrayBuffer() : null; })
      .then(function(b){ return (b && b.byteLength) ? b : null; })
      .catch(function(){ return null; });
  }
  return Promise.all([get(ShV(p)), ShSizes()]).then(function(res){
    var b = res[0], sizes = res[1] || {};
    var want = sizes[key];
    if(b && want && b.byteLength !== want) b = null;   /* a short read is a failure, not a file */
    if(b) return b;
    var cdn = "";
    try { cdn = window.LQ_CDN || ""; } catch(e) { cdn = ""; }
    if(!cdn) return null;
    var u2 = cdn.replace(/\/+$/, "") + "/mp/" + p + ShVSuf();
    return get(u2).then(function(b2){
      var want2 = (res[1] || {})[key];
      if(b2 && want2 && b2.byteLength !== want2) return null;
      return b2;
    });
  });
}
function ShInit(){
  if(Sh.ready||Sh.loading)return;
  if(!_t)_t=[];if(!Bt)Bt=[];
  Sh.loading=1;
  try{if(!$n)$n=ShBuild}catch(e){}
  /* the map first. when the index carries row slices the search reads a record from the slice
     blocks of the words it actually matched, so the 4 MB row table is no longer part of a cold
     first search: it is fetched only for a browse, or when the slices are missing */
  var spP=ShSplitLoad();
  ShFetch("pmap.json").then(function(buf){ return buf ? JSON.parse(new TextDecoder("utf-8").decode(buf)) : null; }).then(function(pm){
    if(!pm||pm.v<3||!pm.shards||!pm.rows||!pm.stores)throw 0;
    Sh.pmap=pm;
    Sh.slices=(pm.slices&&pm.slices.block)?pm.slices:null;
    AccLoad();
  }).then(function(){ return spP; }).then(function(){
    /* the split tree ships 12 byte record blocks next to every shard, so once the list is there
       the 4 MB row table is not part of a cold search; without the list nothing changed */
    if(!Sh.slices)Sh.slices=ShSplitN()?{block:32768}:null;
    if(!Sh.slices)return ShRows();
  }).then(function(){
    Sh.ready=1;Sh.loading=0;
    Ft=0;Nt=0;try{Ur=0}catch(e){}   /* the old index was never needed; clear the flags that pin the preview and the near-match mode */
    try{ga()}catch(e){}
  }).catch(function(){Sh.loading=0;Sh.tries=(Sh.tries||0)+1;Sh.fail=Sh.tries>2?1:0});
}
/* the whole row table, on demand: a category or a store browse needs it, a text search does not */
function ShRows(cb){
  if(Sh.rb){if(cb)cb();return Promise.resolve(1);}
  if(Sh.rowsBusy)return Sh.rowsBusy;
  Sh.rowsBusy=ShFetch("rows.bin").then(function(rb){
    if(rb&&Sh.pmap&&rb.byteLength>=Sh.pmap.rows*12){Sh.rb=rb;Sh.dv=new DataView(rb);}
    Sh.rowsBusy=0;if(cb)cb();return 1;
  }).catch(function(){Sh.rowsBusy=0;if(cb)cb();return 0;});
  return Sh.rowsBusy;
}
/* one section byte per row (chunks/mp/cats.bin): the pills count the answer's sections from it
   instead of waiting for the 12-bytes-a-row table. Main 20:14 17/12: the numbers arrived 18
   seconds after the cards because rows.bin was still downloading on a slow link. */
function ShCats(cb){
  if(Sh.cv){ if(cb)cb(); return 1; }
  if(Sh.catsBusy){ if(cb)Sh.catsBusy.then(function(){cb&&cb();},function(){cb&&cb();}); return 1; }
  Sh.catsBusy=ShFetch("cats.bin").then(function(b){
    if(b&&Sh.pmap&&b.byteLength>=Sh.pmap.rows)Sh.cv=new Uint8Array(b);
    Sh.catsBusy=0; if(cb)cb(); return 1;
  }).catch(function(){ Sh.catsBusy=0; if(cb)cb(); return 0; });
  return 1;
}
function ShRec(s){
  var hit=Sh.recs[s];
  if(hit!==undefined)return hit;
  /* a two-word query keys its slots on row*3 (position 0) while the slice records are stored
     per posting, so the same product's record can sit at position 1 or 2 of that row: a lookup
     that misses has to try the row's other two positions before giving up */
  var r=(s/3|0)*3, alt;
  alt=Sh.recs[r]; if(alt===undefined)alt=Sh.recs[r+1]; if(alt===undefined)alt=Sh.recs[r+2];
  if(alt!==undefined){Sh.recs[s]=alt;return alt;}
  if(!Sh.dv)return null;
  var o=12*(s/3|0),d=Sh.dv;
  return {pct:d.getUint8(o),store:d.getUint16(o+1,true),cat:d.getUint8(o+3),aud:d.getUint8(o+4),price:d.getUint32(o+5,true),page:d.getUint16(o+9,true),pos:d.getUint8(o+11)};
}
/* the slice files hold one 12-byte record per posting, word after word in the shard's own key
   order, so a word's first record sits at 12 x the posting counts of the words before it. a
   word only pulls the blocks its own postings fall in, and only when it is really matched. */
function ShSliceBlock(k,n){
  var info=Sh.slinfo[k];
  if(!info||info.blocks[n]||info.loading[n])return;
  info.loading[n]=1;
  /* Main 20:12: a word's postings arrive as 32 KB blocks, one request each, and a cold search
     pays for the number of requests, not for the bytes. A build may ship the same blocks as one
     file per bucket (<key>.all.bin, block n at n*BL); the map says so with slices.merged, and
     then one request answers every block of that bucket. The per-block files stay the fallback —
     a build without merged files, or a bucket that has none, reads exactly as before. */
  function take(buf){
    info.loading[n]=0;
    if(!buf){Sh.slices=null;ShRows();try{ga()}catch(e){};return;}
    info.blocks[n]=buf;
    try{ga()}catch(e){}
  }
  function byBlock(){
    fetch(ShBucketUrl(k,info.dir,'-'+n+'.bin')).then(function(r){return r.ok?r.arrayBuffer():null}).then(function(ab){
      take(ab?new Uint8Array(ab):null);
    }).catch(function(){take(null)});
  }
  if(Sh.slices&&Sh.slices.merged){
    if(!info.allP){
      info.allP=fetch(ShBucketUrl(k,info.dir,'.all.bin')).then(function(r){return r.ok?r.arrayBuffer():null})
        .then(function(ab){return ab?new Uint8Array(ab):null}).catch(function(){return null});
    }
    info.allP.then(function(all){
      if(!all){byBlock();return;}
      var BL=info.BL||32768, from=n*BL, to=Math.min(all.length,from+BL);
      take(all.subarray(from,to));
    });
    return;
  }
  byBlock();
}
function ShWordRecs(w){
  if(Sh.rdone[w])return 1;
  var c=Sh.words[w];
  if(!c||!c.length){Sh.rdone[w]=1;return 1;}
  var k=Sh.wkey[w], info=k?Sh.slinfo[k]:null, wv=info?info.cum[w]:null;
  if(!wv){
    /* this word came from a letter shard, or from a bucket without offsets: the record has to
       come from the row table, so pull it instead of reading a zero price and dropping the row */
    if(!Sh.dv){ ShRows(); return 0; }
    Sh.rdone[w]=1;return 1;
  }
  /* a block is 32768 bytes, which is not a whole number of 12 byte records, so a record can
     start in one block and end in the next: the last block has to be the one holding its end */
  var lo=Math.floor(wv.s*12/info.BL), hi=Math.floor(((wv.s+wv.n-1)*12+11)/info.BL), n, ready=1, got=[];
  for(n=lo;n<=hi;n++){ if(!info.blocks[n]){ ShSliceBlock(k,n); ready=0; } else got.push(n); }
  if(!ready)return 0;
  /* one buffer over the fetched blocks, then each posting takes its own 12 bytes */
  var total=0,j; for(j=0;j<got.length;j++)total+=info.blocks[got[j]].length;
  var buf=new Uint8Array(total), off=0;
  for(j=0;j<got.length;j++){buf.set(info.blocks[got[j]],off);off+=info.blocks[got[j]].length;}
  var dv=new DataView(buf.buffer), t, o;
  for(t=0;t<c.length;t++){
    o=(wv.s+t)*12-lo*info.BL;
    if(o<0||o+12>buf.length)continue;
    Sh.recs[c[t]]={pct:dv.getUint8(o),store:dv.getUint16(o+1,true),cat:dv.getUint8(o+3),aud:dv.getUint8(o+4),price:dv.getUint32(o+5,true),page:dv.getUint16(o+9,true),pos:dv.getUint8(o+11)};
  }
  Sh.rdone[w]=1;
  return 1;
}
function ShDecode(a){
  var n=a.length,o=new Array(n),prev=0;
  for(var i=0;i<n;i++){var d=a[i],ix=prev+Math.floor(d/3);prev=ix;o[i]=ix*3+(d%3);}
  return o;
}
/* a letter shard carries every word of one first letter — 93,668 words for a query that needs
   47 of them — so the index is split on the first two characters: chunks/s2/ال.json holds just
   that neighbourhood, and the prefixes the pipeline split again live one character deeper in
   chunks/s3/ (split.json lists them). The 12 byte record of every posting sits next to its
   shard as <shard>-<n>.bin, 32 KB a block, so a cold search reads the words it matched and
   their blocks instead of the 4 MB row table. A bucket the pipeline has not built yet falls
   back to the letter shard, so the site keeps working while the split rolls out. */
/* the bucket is named with the letters themselves: s2/ال.json, s3/الك.json. a code unit
   outside the BMP has no letter to print, so it goes in as u-<hex> */
function ShTok(c){ return (c>=0xD800&&c<=0xDFFF)?"u-"+c.toString(16):String.fromCharCode(c); }
function ShBucketKey(w){
  if(w.length<2)return null;
  /* a token can mix scripts ("رunning" in "كوتشي رunning"), and no bucket file is ever written
     for a prefix like "رu": the request 404s every time. Such a word goes straight to its letter
     shard, which always exists */
  var mixA=0,mixL=0,mixI,mixC;
  for(mixI=0;mixI<2&&mixI<w.length;mixI++){ mixC=w.charCodeAt(mixI); if(mixC>=0x0600&&mixC<=0x06FF)mixA=1; else if((mixC>=65&&mixC<=90)||(mixC>=97&&mixC<=122))mixL=1; }
  if(mixA&&mixL)return null;
  var p2=w.slice(0,2), n=(w.length>=3&&Sh.split[p2])?3:2, k="", i, sur=0;
  for(i=0;i<n;i++){ var c=w.charCodeAt(i); if(c>=0xD800&&c<=0xDFFF)sur=1; }
  /* a letter outside the BMP has no character to print: its two units go in as u-<hex>, so
     𝗔𝗗𝗜𝗗𝗔𝗦 starts at s2/u-d835-u-dd54.json */
  for(i=0;i<n;i++)k+=(sur?"-":"")+ShTok(w.charCodeAt(i));
  if(sur)k=k.slice(1);
  return {k:k,dir:n>2?"s3/":"s2/"};
}
/* the name is Arabic, so it has to be percent encoded or every arabic word 404s */
function ShBucketUrl(k,dir,ext){ return zn+"/"+dir+encodeURIComponent(k)+(ext||".json")+ShVSuf(); }
/* the list of the prefixes that were split three ways. a 404 means nothing is split yet: an
   empty list, every word on two characters, exactly like a plain two character index */
/* anything still on the wire: a word waiting for its shard, or a shard whose words are queued */
function ShBusy(){var k,n=0;for(k in Sh.pend)if(Sh.pend[k])n++;for(k in Sh.wq)if(Sh.wq[k]&&Sh.wq[k].length)n++;return n;}
function ShSplitN(){var n=0,k;for(k in Sh.split)n++;return n;}
function ShSplitLoad(){
  if(Sh.splitBusy)return Sh.splitBusy;
  Sh.splitBusy=fetch(zn+"/s2/split.json"+ShVSuf()).then(function(r){return r.ok?r.json():null}).then(function(o){
    var a=(o&&o.split)||[],i,v;
    for(i=0;i<a.length;i++){ v=j(String(a[i]||"")); if(v.length>=2)Sh.split[v.slice(0,2)]=1; }
    Sh.splitBusy=0;return 1;
  }).catch(function(){Sh.splitBusy=0;return 0;});
  return Sh.splitBusy;
}
/* no file for this prefix: hand its waiting words to the letter shard and remember the prefix
   is missing. marked missing, never done, or the words would read empty while the letter loads */
function ShBucketMiss(bk,sh){
  var q=Sh.wq[bk]||[],i,k=sh.k;
  Sh.nobkt[bk]=1;
  for(i=0;i<q.length;i++){
    if(Sh.words[q[i]]!==undefined&&Sh.words[q[i]]!==null)continue;
    if(Sh.done[k]){Sh.words[q[i]]=[];continue;}
    (Sh.wq[k]=Sh.wq[k]||[]).push(q[i]);
  }
  delete Sh.wq[bk];
  Sh.pend[bk]=0;
  ShLoadShard(k,ShV(sh.f),sh,null);
}
function ShBucketLoad(bk,dir,sh){
  if(Sh.pend[bk])return;
  Sh.pend[bk]=1;
  fetch(ShBucketUrl(bk,dir)).then(function(r){return r.ok?r.json():null}).then(function(o){
    if(o!==null){ShFillFile(o,bk,sh,1);return;}
    ShBucketMiss(bk,sh);
  }).catch(function(){ShBucketMiss(bk,sh);});
}
/* one shape for both files: either {word:[deltas]} (the letter file, and a bucket built without
   slice offsets) or {s:{word:startPosting},w:{word:[deltas]}} when the pipeline can also say
   where each word starts in the shard, which is what the slice reader needs */
function ShFillFile(o,key,sh,isBkt){
  var obj=o||{},starts=null,words=obj,i,q=Sh.wq[key]||[];
  /* the bucket files are flat {word:[deltas]}, written in js order, and the 12 byte record of a
     posting sits at 12 x its running position in that order, so the offsets are counted here.
     an older wrapped {s,w} shape is still read if a file ever carries one. */
  if(obj.s&&typeof obj.s==="object"&&obj.w&&typeof obj.w==="object"){ words=obj.w; starts=obj.s; }
  var ks=Object.keys(words);
  /* a word can be answered from two files: the bucket the pipeline split it into (fresh) and
     the letter shard it also lives in (older, and not rebuilt with every catalogue run). The
     letter shard carries every word of one first letter, so it loads for other words too and
     used to overwrite a bucket answer with its stale copy: a typed query settled on 2,527
     while the same query asked directly answered 2,534. A bucket answer always wins. */
  var srcRank=isBkt?2:1;
  for(i=0;i<ks.length;i++){
    if((Sh.wsrc[ks[i]]||0)>srcRank)continue;
    Sh.words[ks[i]]=ShDecode(words[ks[i]]);
    Sh.wsrc[ks[i]]=srcRank;
  }
  /* a word this file does not carry is empty, never pending for ever */
  for(i=0;i<q.length;i++){ var v=Sh.words[q[i]]; if(v===undefined||v===null)Sh.words[q[i]]=[]; }
  delete Sh.wq[key];
  Sh.done[key]=1;Sh.pend[key]=0;
  if(isBkt&&sh&&Sh.slices){
    var info=Sh.slinfo[key];
    if(!info)info=Sh.slinfo[key]={BL:Sh.slices.block||32768,dir:Sh.bdir[key]||'s2/',cum:Object.create(null),blocks:Object.create(null),loading:Object.create(null)};
    var cum=info.cum,acc=0,bad=0;
    for(i=0;i<ks.length;i++){
      var w0=ks[i], n0=(words[w0]||[]).length, st0=starts?(starts[w0]|0):acc;
      /* the record offsets for this word just became readable: a word that was answered from a
         letter shard first has no offsets, and its records were already given up on. Re-read
         them, or the postings this bucket added are dropped from the answer. */
      cum[w0]={s:st0,n:n0}; Sh.wkey[w0]=key; delete Sh.rdone[w0];
      if(st0<0||n0<0)bad=1;
      acc=st0+n0;
    }
    /* the offsets and the shard must agree on where every word sits, else the record of a
       posting would be read from the wrong byte: drop the slices and go back to the row table */
    if(bad){ delete Sh.slinfo[key]; for(i=0;i<ks.length;i++)delete Sh.wkey[ks[i]]; }
  }
  try{ga()}catch(e){}
}
function ShLoadShard(key,url,sh,onmiss){
  if(Sh.pend[key])return;
  Sh.pend[key]=1;
  fetch(url).then(function(r){return r.ok?r.json():null}).then(function(o){
    /* keep the waiting words: the fallback has to re-register them under the letter shard */
    if(o===null&&onmiss){ Sh.pend[key]=0; onmiss(); return; }
    /* the file did not arrive: remember that these words were never read, so an empty answer
       is never reported as "the shop has nothing", and give the file one more try */
    if(o===null){
      var qn=Sh.wq[key]||[],qi;
      Sh.miss=Sh.miss||Object.create(null);
      for(qi=0;qi<qn.length;qi++)Sh.miss[qn[qi]]=1;
      Sh.retry=Sh.retry||Object.create(null);
      if(!Sh.retry[key]){
        Sh.retry[key]=1;Sh.pend[key]=0;
        setTimeout(function(){ShLoadShard(key,url,sh,onmiss);},600);
        return;
      }
    }
    /* the file never arrived, even after the retry: the words it carries are missing from the
       answer, so say so instead of answering with a shorter list as if that were all */
    if(o===null){ Sh.fails=(Sh.fails||0)+1; }
    ShFillFile(o,key,sh,0);
  }).catch(function(){
    var q=Sh.wq[key]||[],i;
    Sh.miss=Sh.miss||Object.create(null);
    for(i=0;i<q.length;i++){ var v=Sh.words[q[i]]; if(v===undefined||v===null){Sh.words[q[i]]=[];Sh.miss[q[i]]=1;} }
    delete Sh.wq[key];
    Sh.pend[key]=0;
    try{ga()}catch(e){}
  });
}
function ShWord(w){
  var c=Sh.words[w];
  if(c!==undefined)return c;
  var k="u"+w.charCodeAt(0).toString(16),sh=Sh.pmap.shards[k];
  if(!sh){Sh.words[w]=[];return [];}
  var bo=ShBucketKey(w);
  if(bo&&!Sh.s2off){
    var bk=bo.k;
    if(Sh.done[bk]){Sh.words[w]=[];return [];}
    if(Sh.nobkt[bk]){
      /* this prefix has no bucket file: read it from the letter shard instead */
      if(Sh.done[k]){Sh.words[w]=[];return [];}
      (Sh.wq[k]=Sh.wq[k]||[]).push(w);
      Sh.words[w]=null;
      if(!Sh.pend[k])ShLoadShard(k,ShV(sh.f),sh,null);
      return null;
    }
    (Sh.wq[bk]=Sh.wq[bk]||[]).push(w);
    Sh.words[w]=null;
    sh.k=k;Sh.bdir[bk]=bo.dir;
    ShBucketLoad(bk,bo.dir,sh);
    return null;
  }
  if(Sh.done[k]){Sh.words[w]=[];return [];}
  (Sh.wq[k]=Sh.wq[k]||[]).push(w);
  Sh.words[w]=null;
  if(!Sh.pend[k])ShLoadShard(k,ShV(sh.f),sh,null);
  return null;
}
function ShW(p,k){return p===0?(k?3:4.2):p===1?(k?1.5:2):(k?0.75:1);}
var QBRAND = {اديداس:"adidas",نايك:"nike",بوما:"puma",ريبوك:"reebok",سكتشرز:"skechers",فيلا:"fila",اسيكس:"asics",كونفرس:"converse",كروكس:"crocs",زارا:"zara",مانجو:"mango",ديفاكتو:"defacto",تومي:"tommy",كالفن:"calvin klein",كلاين:"calvin klein",كالفين:"calvin klein",ليفايس:"levi",جاب:"gap",سامسونج:"samsung",شاومي:"xiaomi",ابل:"apple",ايفون:"iphone",هواوي:"huawei",هونر:"honor",ريلمي:"realme",اوبو:"oppo",فيفو:"vivo",لينوفو:"lenovo",ديل:"dell",اسوس:"asus",توشيبا:"toshiba",شارب:"sharp",بوش:"bosch",فيليبس:"philips",براون:"braun",كينوود:"kenwood",مولينكس:"moulinex",تيفال:"tefal",زانوسي:"zanussi",اريستون:"ariston",فريش:"fresh",تورنيدو:"tornado",يونيفرسال:"universal",لوريال:"loreal",نيفيا:"nivea",دوف:"dove",جارنيه:"garnier",مايبيلين:"maybelline",اولكر:"ulker",نستله:"nestle",جهينه:"juhayna",المراعي:"almarai",دومتي:"domty",شيبسي:"chipsy",كادبوري:"cadbury",هاينز:"heinz",كلوروكس:"clorox",بريل:"pril",فيري:"fairy",اريال:"ariel",برسيل:"persil",ديتول:"dettol",كوميت:"comet",فاين:"fine",بامبرز:"pampers",مولفيكس:"molfix",سيميلاك:"similac",سبينس:"spinneys",كارفور:"carrefour",هايبروان:"hyperone",بيتك:"btech",رايه:"raya"};
var QTYPE = {حذاء:["shoes","sneaker","trainers","حذاء"],كوتشي:["shoes","sneaker","حذاء"],جزمه:["shoes","boot","حذاء"],شبشب:["slipper","sandal","شبشب"],صندل:["sandal","صندل"],تيشيرت:["t-shirt","tshirt","تيشيرت"],قميص:["shirt","قميص"],بنطلون:["pants","trousers","بنطلون","jeans"],جاكيت:["jacket","جاكيت"],فستان:["dress","فستان"],عبايه:["abaya","عباية"],حجاب:["hijab","طرحة"],شنطه:["bag","شنطة","backpack"],ساعه:["watch","ساعة"],نظاره:["sunglasses","glasses","نظارة"],موبايل:["mobile","phone","موبايل","smartphone"],تليفون:["phone","mobile","تليفون"],لابتوب:["laptop","لابتوب"],تابلت:["tablet","تابلت"],تلفزيون:["tv","television","تلفزيون"],تليفزيون:["tv","television","تلفزيون"],تلفاز:["tv","television","تلفاز"],شاشه:["screen","tv","شاشة"],سماعه:["headphone","earbuds","headset","سماعة"],سماعات:["headphones","earbuds","سماعات"],غساله:["washing machine","غسالة","washer"],ثلاجه:["refrigerator","fridge","ثلاجة"],تكييف:["air conditioner","تكييف"],مكيف:["air conditioner","مكيف"],بوتاجاز:["cooker","بوتاجاز","stove"],فرن:["oven","فرن"],ميكروويف:["microwave","ميكروويف"],خلاط:["blender","خلاط"],مكواه:["iron","مكواة"],مكنسه:["vacuum","مكنسة"],سخان:["water heater","سخان","heater"],مروحه:["fan","مروحة"],راوتر:["router","راوتر"],طابعه:["printer","طابعة"],كاميرا:["camera","كاميرا"],سرير:["bed","سرير"],مرتبه:["mattress","مرتبة"],كنبه:["sofa","كنبة"],سجاده:["carpet","rug","سجادة"],ستاره:["curtain","ستارة"],عطر:["perfume","fragrance","عطر"],كريم:["cream","كريم"],شامبو:["shampoo","شامبو"],حفاضات:["diapers","حفاضات"],ارز:["rice","أرز"],سكر:["sugar","سكر"],زيت:["oil","زيت"],شاي:["tea","شاي"],قهوه:["coffee","قهوة"],مكرونه:["pasta","مكرونة"],جبنه:["cheese","جبنة"],لبن:["milk","لبن","حليب"],بيض:["eggs","بيض"],دقيق:["flour","دقيق"],صابون:["soap","صابون"],منظف:["cleaner","منظف"],مسحوق:["powder","مسحوق"],كتاب:["book","كتاب"],لعبه:["toy","لعبة"],دراجه:["bike","bicycle","دراجة"]};
var QSTOP = {من:1,في:1,علي:1,عن:1,مع:1,الي:1,او:1,و:1,ب:1,ل:1,ك:1,ده:1,دي:1,اللي:1,عايز:1,محتاج:1,اريد:1,ابغا:1,بسعر:1,سعر:1,جنيه:1,جنينه:1,فقط:1,حوالي:1,تقريبا:1,حدود:1,اقصي:1,اقل:1,اكتر:1,تحت:1,فوق:1,لحد:1,لغايه:1,بحد:1,الف:1,مقاس:1,بوصه:1,انش:1,جيجا:1,كيلو:1,كيلوجرام:1,كجم:1,لتر:1,مل:1,وات:1,امبير:1,حصان:1,بكسل:1,ميجا:1,قطعه:1,حبه:1,شريحه:1,رام:1,ذاكره:1,اصلي:1,اصليه:1,جديد:1,جديده:1};
var QUNIT = {بوصه:1,انش:1,جيجا:1,كيلو:1,كيلوجرام:1,كجم:1,لتر:1,مل:1,وات:1,امبير:1,حصان:1,بكسل:1,ميجا:1,رام:1,قطعه:1,حبه:1,شريحه:1};
var QPRICE = /(جنيه|جنينه|ج م|egp|سعر|بسعر|حوالي|تقريبا|حدود|ميزانيه|بحد|اقصي|اقل|اكتر|تحت|فوق|لحد)/;
var QCAT = {قهوه:"grocery",شاي:"grocery",ارز:"grocery",سكر:"grocery",زيت:"grocery",جبنه:"grocery",لبن:"grocery",بيض:"grocery",دقيق:"grocery",مكرونه:"grocery",شيبسي:"grocery",نسكافيه:"grocery",شوكولاته:"grocery",بسكويت:"grocery",عصير:"grocery",مياه:"grocery"};
/* the floor a row has to clear to count as the device the reader named: a laptop under 8,000
   pounds does not exist, so a cooling pad with «لابتوب» in its title never passes as one */
var QFLOOR = {"لابتوب":8000,"لاب توب":8000,"laptop":8000,"موبايل":2000,"هاتف":2000,"تليفون":2000,"ايفون":2000,"iphone":2000,"تلفزيون":3000,"تليفزيون":3000,"شاشه":3000,"تابلت":3000,"ايباد":3000,"ساعه":800};
function QDevFloor(w){ var k; w = String(w || ""); for (k in QFLOOR) if (w.indexOf(k) > -1) return QFLOOR[k]; return 0; }
var QDEV = /(موبايل|تليفون|هاتف|ايفون|iphone|سامسونج|samsung|شاومي|xiaomi|هواوي|هونر|ريلمي|اوبو|لاب توب|لابتوب|تلفزيون|تلفزيون|شاشه|طابعه|راوتر|سرير|ثلاجه|كمبيوتر|كاميرا|ميكروويف|ساعه|سخان|تكييف|غساله|مكنسه|مروحه|بوتاجاز|خلاط|مكواه|فريزر|سماعه|تابلت|ايباد|بلايستيشن)/;

/* what a real one of these costs: a 250 EGP "تلفزيون" is a wall mount, a 58 EGP
   "ايفون" is a case. Only used to keep the junk out of the first page. */
var QMIN = {تلفزيون:1000,تلفاز:1000,شاشه:800,لابتوب:2500,لاب:2500,غساله:1200,ثلاجه:1500,تكييف:3000,ايفون:1500,ابل:1500,iphone:1500,apple:1500,موبايل:700,تليفون:700,هاتف:700,تابلت:800,بوتاجاز:1500,ميكروويف:800,سخان:700,فريزر:1500,مكنسه:600,كاميرا:800,طابعه:600,راوتر:200,بلايستيشن:2000,ساعه:120};

/* synonyms that mean "a thing with a screen", not a product: these drag in books and toys */
var QGENERIC = {tv:1,television:1,screen:1,device:1,gadget:1,appliance:1};

/* the same accessory idea, but as words we can test against the title index */
var QACCW = ["جراب","كفر","حامل","شاحن","كابل","غطاء","سوار","حمايه","ريموت","حافظه","بطاريه","استيكر","حقيبه","شنطه","مبرد","كولر","باك باك","sleeve","backpack","case","charger","cable","adapter","protector","dock","ميكروفون","microphone","mic","هيدفون","headphone","gimbal","stabilizer","tripod","holster","backbone","custodia"];
var QACC = /(جراب|جرابات|كفر|كفرات|حامل|هولدر|حوامل|شاحن|شواحن|كابل|كيبل|ستاند|قاعده|حامي|واقي|غطاء|حافظه|سوار|اساور|حقيبه|حقيبة|شنطه|شنطة|مبرد|كولر|باك باك|backpack|sleeve|bag|اطار|استيكر|لاصقه|هيدفون|سماعه|سماعات|ميكروفون|مايك|ماوس|ريموت|محول|ادابتر|باور بانك|شنطه|كيس|فلتر|فلاتر|عدسه|عدسات|لمبه|لمبات|بطاريه|شاشه حمايه|حمايه|مسند|ظرف|قطع غيار|قطعه غيار|جهاز تحكم|وحده|طاوله|ترابيزه|باور بنك|باوربنك|سكرين|protector|case|cover|holder|stand|charger|cable|adapter|for iphone|for ipad|for samsung|compatible|حنفيه|حنفية|ليفون|خرطوم|خراطيم|شلنك|شلنك|شمعه|شمعة|كاوتش|سير|بلف|طبه|طبة|مسمار|صاموله|صامولة|فوهه|فوهة|هوز|فلتره|فلترة|خرطوش|اكسسوار|اكسسوارات|قطعه|قطعة|سبير|spare|replacement|cartridge|membrane|pump|valve|o-ring|seal|gasket|faucet|hose|nozzle|filter|unit|units|sleeve|bumper|bag|bags|backpack|tote|gimbal|gimbals|stabilizer|stabiliser|custodia|wallet|pouch|holster|tripod|replacement|backbone)/;
function QNum(q) {
  /* «1500-2000» loses its dash when the text is normalised, so turn it into «ل» first */
  q = String(q == null ? "" : q).replace(/([0-9\u0660-\u0669\u06F0-\u06F9])\s*[-\u2013\u2014]\s*([0-9\u0660-\u0669\u06F0-\u06F9])/g, "$1 ل $2");
  var s = j(Aq(q)), o = { q: "", min: null, max: null, t: null, hard: 0 }, m, mm;
  function num(x) { var v = parseFloat(String(x).replace(/[^0-9.]/g, "")); return isFinite(v) ? v : null; }
  s = s.replace(/(\d+(?:\.\d+)?)\s*الف(?:\s|$)/g, function (a, d) { return Math.round(parseFloat(d) * 1000) + " "; });
  var priced = QPRICE.test(s);
  if ((m = /(?:من|بين)\s*(\d+(?:\.\d+)?)\s*(?:-|–|—|ل|الي|و|to|and)\s*(\d+(?:\.\d+)?)/.exec(s)) || (m = /(\d+(?:\.\d+)?)\s*(?:-|–|—|ل|الي|to)\s*(\d+(?:\.\d+)?)/.exec(s))) {
    o.min = num(m[1]); o.max = num(m[2]); o.hard = 2; s = s.replace(m[0], " ");
  }
  if (null === o.max && (m = /(?:اقل من|اقل|تحت|لحد|حدود|في حدود|حوالي|بسعر|بحد اقصي|اقصي|max|under|less than|below)\s*(\d+(?:\.\d+)?)/.exec(s))) {
    o.max = num(m[1]); o.t = o.max; o.hard = 1; s = s.replace(m[0], " ");
  }
  if (null === o.min && (m = /(?:اكتر من|فوق|over|above|more than)\s*(\d+(?:\.\d+)?)/.exec(s))) {
    o.min = num(m[1]); o.t = o.min; o.hard = 1; s = s.replace(m[0], " ");
  }
  /* a digit run inside a product code is not a price: "X1504MA" was read as a 1,504 cap and the
     digits were cut out of the query, so the code searched as "x ma" and answered with irons
     called MA-8700. A number is a price only when it stands on its own. */
  if (null === o.max && null === o.min) {
    var rx = /(\d{1,7}(?:\.\d+)?)/g, mn, only = /^\s*\d+(?:\.\d+)?\s*$/.test(s);
    while ((mn = rx.exec(s))) {
      var b0 = mn.index, e0 = b0 + mn[0].length;
      if (/[a-z0-9]/.test(b0 > 0 ? s.charAt(b0 - 1) : " ") || /[a-z0-9]/.test(s.charAt(e0))) continue;
      var v = num(mn[1]), after = s.slice(e0).replace(/^\s+/, "").split(" ")[0];
      /* the whole query is one number: that is a code the user is looking up, not a cap -
         "1504" has to find the laptop called X1504MA, and "تحت 1500" still caps the price */
      if (only) { o.q = mn[1]; o.numOnly = 1; return o; }
      if (null !== v && (priced || (v >= 300 && !QUNIT[after]))) { o.max = v; o.t = v; o.hard = 1; s = s.slice(0, b0) + " " + s.slice(e0); }
      break;
    }
  }
  if (null !== o.max && null !== o.min && o.min > o.max) { mm = o.min; o.min = o.max; o.max = mm; }
  o.q = s.replace(/\s+/g, " ").trim();
  return o;
}
var QREV = (function () { var r = {}, k, v; for (k in QBRAND) { v = QBRAND[k]; if (v && v.indexOf(" ") < 0 && !r[v]) r[v] = k; } return r; })();
function QExpand(w) {
  var out = [], i, a;
  function add(x) { x = j(x || ""); if (x && x.indexOf(" ") < 0 && out.indexOf(x) < 0) out.push(x); }
  add(w);
  if (QBRAND[w]) add(QBRAND[w]);
  if (QBRAND[w] === undefined && E[w] && !QTYPE[w]) add(E[w]);
  if (QREV[w] && !QTYPE[w]) add(QREV[w]); /* Main 18/12 17:44: English brand query must reach Arabic-titled rows */
  if (QTYPE[w]) for (i = 0; i < QTYPE[w].length; i++) add(QTYPE[w][i]);
  return out.slice(0, 7);
}
function QTokens(p) {
  var raw = p.q ? p.q.split(" ").filter(Boolean) : [], core = [], i, w;
  for (i = 0; i < raw.length; i++) {
    w = raw[i];
    if (QSTOP[w] || ShSTOP[w]) continue;
    if (w.length < 2 && !/\d/.test(w)) continue;
    if (core.indexOf(w) < 0) core.push(w);
  }
  if (!core.length) core = raw.slice(0, 4);
  return core;
}
function QGroups(q) {
  var p = QNum(q), tk = QTokens(p), g = [], i;
  for (i = 0; i < tk.length; i++) g.push(QExpand(tk[i]));
  return { p: p, tk: tk, groups: g };
}
function QHit(tt, groups) {
  var i, k, g;
  for (i = 0; i < groups.length; i++) {
    g = groups[i];
    for (k = 0; k < g.length; k++) if (tt.indexOf(g[k]) > -1) break;
    if (k === g.length) return 0;
  }
  return 1;
}
/* a word that opens the title is a stronger match than one buried in it, and a
   bare number ("15") is the weakest signal of all - same weights the shard
   engine uses, so both paths rank alike */
function QScore(tt, groups) {
  var sc = 0, i, k, g, ix, best;
  for (i = 0; i < groups.length; i++) {
    g = groups[i]; best = 0;
    for (k = 0; k < g.length; k++) {
      ix = tt.indexOf(g[k]);
      if (ix === 0) best = Math.max(best, 4.2);
      else if (ix > 0) best = Math.max(best, 2);
    }
    if (!best) return 0;
    sc += /^\d+$/.test(g[0]) ? best * 0.25 : best;
  }
  return sc;
}
function QNorm(d) {
  if (d._qn === undefined) { try { d._qn = j(d.t || ""); } catch (e) { d._qn = ""; } }
  return d._qn;
}
/* the same match over only the words whose file has arrived: the last resort when a query has
   been waiting too long, so a slow shard costs a few results and never the whole page */
function QMatchReady(groups) {
  var gg = [], i, k, g2, any = 0;
  for (i = 0; i < groups.length; i++) {
    g2 = [];
    for (k = 0; k < groups[i].length; k++) {
      var w = groups[i][k], v = Sh.words[w];
      if (v === null || v === undefined) continue;
      g2.push(w);
    }
    if (g2.length) { gg.push(g2); any = 1; }
  }
  return any ? QMatch(gg) : null;
}
/* how long this query has been waiting for an answer: the deadline is measured from here, not
   from the shared pending flag, so a query that keeps waiting still gets an answer */
function QAge(q) {
  Sh.qT = Sh.qT || Object.create(null);
  if (Sh.qT[q] === undefined) Sh.qT[q] = Date.now();
  return Date.now() - Sh.qT[q];
}
/* a word whose file never arrived is not an empty word: answering zero for it says the shop
   has nothing when we simply never read the index */
function ShMissed(tk) {
  if (!Sh.miss) return 0;
  for (var i = 0; i < tk.length; i++) if (Sh.miss[tk[i]]) return 1;
  return 0;
}
function QMatch(groups) {
  var i, k, g, alt, L, s, sc, cur = null, loading = 0;
  for (i = 0; i < groups.length; i++) {
    g = groups[i];
    var m = Object.create(null), any = 0;
    for (k = 0; k < g.length; k++) {
      alt = g[k];
      L = ShWord(alt);
      if (L === null) { loading = 1; continue; }
      any = 1;
      /* a word's postings carry the row number in the high bits and where the word sat in the
         title in the low two, so "nike" and "حذاء" never matched each other on the same
         product even when both are in its title: a two-word query intersects on the row.
         A single word keeps the position in the key — that is what the counter counts, and
         collapsing it would shrink every ordinary query by a fifth */
      for (s = 0; s < L.length; s++) {
        sc = ShW(L[s] % 3, i);
        var kv = groups.length > 1 ? ((L[s] / 3) | 0) : L[s];
        if (m[kv] === undefined || sc > m[kv]) m[kv] = sc;
      }
    }
    if (!any) { if (loading) return null; return Object.create(null); }
    if (cur === null) cur = m;
    else {
      var nx = Object.create(null), n = 0;
      for (var key in cur) if (m[key] !== undefined) { nx[key] = cur[key] + m[key]; n++; }
      cur = nx;
      if (!n) return Object.create(null);
    }
  }
  if (loading && cur && !Object.keys(cur).length) return null;
  if (!cur) return Object.create(null);
  if (groups.length <= 1) return cur;
  var outM = Object.create(null);
  for (var rk2 in cur) outM[(rk2 | 0) * 3] = cur[rk2];
  return outM;
}
function QPrice(s) { return ((ShRec(s)||{}).price || 0) / 100; }
/* cand rows are [score, key, price, pct, cat] so one band and one sort serve
   both the shard slots (key = slot) and the loaded deals (key = the deal). */
function QBand(cand, p) {
  var lo = p.min, hi = p.max, t = p.t, res = { list: [], band: [lo, hi], widened: 0 };
  function pick(a, b) {
    var r = [], i, pr;
    for (i = 0; i < cand.length; i++) { pr = cand[i][2]; if ((null === a || pr >= a) && (null === b || pr <= b)) r.push(cand[i]); }
    return r;
  }
  if (p.hard === 2 || p.hard === 1) {
    var out = pick(lo, hi);
    if (out.length < 6) {
      var step = 0, mul, l2, h2, r2, MULS = [1.1, 1.25];
      while (step < MULS.length) {
        step++; mul = MULS[step - 1];
        l2 = null === lo ? null : lo / mul; h2 = null === hi ? null : hi * mul;
        r2 = pick(l2, h2);
        if (r2.length >= 6 || step === MULS.length) { out = r2; lo = l2; hi = h2; res.widened = 1; break; }
      }
    }
    res.list = out; res.band = [lo, hi];
    return res;
  }
  if (null !== t) {
    var tight = pick(t - 50, t + 50), wide = pick(t - 100, t + 100);
    if (tight.length >= 8) { res.list = tight; res.band = [t - 50, t + 50]; return res; }
    if (wide.length >= 6) { res.list = wide; res.band = [t - 100, t + 100]; return res; }
    var fs = [0.15, 0.3, 0.6], j2, a, b, r3;
    for (j2 = 0; j2 < fs.length; j2++) {
      /* widen around the number, never from zero: the budget stays mid-band */
      a = Math.floor(t / (1 + fs[j2])); b = Math.floor(t * (1 + fs[j2]));
      r3 = pick(a, b);
      if (r3.length >= 6 || j2 === fs.length - 1) { res.list = r3; res.band = [a, b]; res.widened = 1; break; }
    }
    return res;
  }
  res.list = cand;
  return res;
}
var QAccVote = null;
/* a discounts app must not open with "0%": the cards with no discount go behind the discounted
   ones, and only when enough discounted cards exist to fill the first page. Nothing is dropped */
function QZeroSink(list) {
  var d1 = [], d0 = [], i, z;
  for (i = 0; i < list.length; i++) { z = list[i][3]; if (z && z !== 255) d1.push(list[i]); else d0.push(list[i]); }
  if (d1.length >= 10) return d1.concat(d0);
  return list;
}

/* what a card saves in money, not in percent: a 25% television saves four thousand pounds, a
   93% tube of toothpaste saves a hundred. pct 0 or 255 means no discount at all */
function QSave(price, pct) {
  if (!pct || pct >= 100 || pct === 255) return 0;
  return (price || 0) * pct / (100 - pct);
}
/* the ceiling the default order respects: a 200,000 phone that "saves" 82,000 is an ad, not
   an offer. Rows above it are not dropped — they keep their order at the end of the list */
var QCAP = 20000;
function QAfford(price) { return (price || 0) <= QCAP ? 1 : 0; }
/* a gimbal that "saves" 7,000 is not what someone typing ايفون is looking for: in the save
   order the devices come first and the accessories behind them, the same rule the section
   vote already follows. Nothing is dropped */
function QAud(e) { return e[5] ? 1 : 0; }
/* the row flag alone misses "DJI Osmo Gimbal Stabilizer for iPhone": the same accessory regex
   the page already trusts marks the card too, so the save order keeps its devices on top */
function QAudDeco(list) {
  var i, tt;
  for (i = 0; i < list.length; i++) {
    if (list[i][5]) continue;
    tt = list[i][1] && list[i][1].t;
    if (tt && QACC.test(j(tt))) list[i][5] = 2;
  }
}        /* prices in pounds */
function QAffordC(price) { return (price || 0) <= QCAP * 100 ? 1 : 0; } /* prices in piastres */
function QSort(list, p, mode) {
  if ("pct" === mode) return list.sort(function (a, b) { return (b[3] - a[3]) || (a[2] - b[2]); }), list;
  /* the money saved, not the percentage: the home feed opens with a 25% television, not a 93%
     toothpaste whose "old price" nobody believes — and only among what people buy today, so a
     200,000 phone does not lead with a "82,000 saved" that nobody can act on */
  if ("save" === mode) { QAudDeco(list); return list.sort(function (a, b) { return (QAud(a) - QAud(b)) || (QAfford(b[2]) - QAfford(a[2])) || (QSave(b[2], b[3]) - QSave(a[2], a[3])) || (b[3] - a[3]) || (a[2] - b[2]); }), list; }
  /* the same order with no ceiling, for whoever asks for it by name */
  if ("saveall" === mode) { QAudDeco(list); return list.sort(function (a, b) { return (QAud(a) - QAud(b)) || (QSave(b[2], b[3]) - QSave(a[2], a[3])) || (b[3] - a[3]) || (a[2] - b[2]); }), list; }
  if ("cheap" === mode) return list.sort(function (a, b) { return a[2] - b[2]; }), list;
  if ("exp" === mode) return list.sort(function (a, b) { return b[2] - a[2]; }), list;
  var c = {}, dom = null, top = 0, i, k;
  /* the accessories do not vote for the dominant section: a furniture row for every television
     used to outvote the televisions themselves, and the page opened on the cheapest "home"
     items instead of the TVs */
  for (i = 0; i < list.length; i++) { if (QAccVote && QAccVote(list[i][1])) continue; k = list[i][4]; c[k] = (c[k] || 0) + 1; if (c[k] > top) { top = c[k]; dom = k; } }
  list.sort(function (a, b) {
    if (null !== p.t) { var da = Math.abs(a[2] - p.t), db = Math.abs(b[2] - p.t); if (da !== db) return da - db; }
    var ra = a[4] === dom ? 0 : 1, rb = b[4] === dom ? 0 : 1;
    if (ra !== rb) return ra - rb;
    return (b[0] - a[0]) || (b[3] - a[3]);
  });
  return list;
}
function QAcc(list, q) {
  var s = j(Aq(q || "")), out = [], i, a, k, orig = list;
  try { window.__lqAccNote = null; if (Sh.plan && !Sh.plan.znote) Sh.plan.note = null; } catch (e) {}
  var tk0 = QTokens(QNum(q)), tw0 = [], bw0 = [];
  for (k = 0; k < tk0.length; k++) {
    if (QTYPE[tk0[k]]) tw0 = tw0.concat(QExpand(tk0[k]));
    if (QBRAND[tk0[k]]) bw0 = bw0.concat(QExpand(tk0[k]), [QBRAND[tk0[k]]]);
  }
  /* the shard index cannot intersect reliably ("حذاء" and "نايك" are never on the same
     item, though Nike shoes fill the catalogue), so the widening answers with items of
     every kind. Put the cards that really carry the type word first: "تكييف شارب" leads
     with the split AC instead of a Sharp microwave */
  var hasNumTok = 0, hn2;
  for (hn2 = 0; hn2 < tk0.length; hn2++) if (/^\d+$/.test(tk0[hn2])) { hasNumTok = 1; break; }
  if (list.length >= 4 && tw0.length && tk0.length > 1 && !hasNumTok) {
    var b1 = [], b2 = [], b3 = [], b4 = [], twi, twj, tn0, tyes, byes, wb;
    for (twi = 0; twi < list.length; twi++) {
      tn0 = j(list[twi].t || ""); tyes = 0; byes = 0;
      for (twj = 0; twj < tw0.length; twj++) {
        var wx = tn0.indexOf(tw0[twj]);
        while (wx > -1) {
          if (wx === 0 || !/[a-z\u0600-\u06ff]/.test(tn0.charAt(wx - 1))) { tyes = 1; break; }
          wx = tn0.indexOf(tw0[twj], wx + 1);
        }
        if (tyes) break;
      }
      for (twj = 0; twj < bw0.length; twj++) if (tn0.indexOf(bw0[twj]) > -1) { byes = 1; break; }
      if (tyes && byes) b1.push(list[twi]);
      else if (tyes) b2.push(list[twi]);
      else if (byes) b3.push(list[twi]);
      else b4.push(list[twi]);
    }
    if (b1.length || b2.length || b3.length) list = b1.concat(b2, b3, b4);
  }
  if (QDEV.test(s) && !QACC.test(s)) {
    /* a real watch is titled "ساعة ... سوار ستانلس": an accessory word only disqualifies a
       card that does not also name the type the user asked for */
    for (i = 0; i < list.length; i++) {
      var t0 = j(list[i].t || ""), hasType = 0, am = null, ta = -1, mm, rx = new RegExp(QACC.source, "g");
      /* only a whole word counts as the accessory word: "standing fan" is a fan */
      while ((mm = rx.exec(t0))) {
        var s0 = mm.index, e0 = s0 + mm[0].length;
        var f0 = mm[0].charAt(0), b1, b2, c1 = s0 ? t0.charAt(s0 - 1) : "", c2 = t0.charAt(e0);
        /* a letter of the other script is a boundary: "TechWovenجراب" still says جراب */
        b1 = s0 === 0 || !/[a-z\u0600-\u06ff]/.test(c1) || (/[a-z]/.test(c1) !== /[a-z]/.test(f0));
        b2 = e0 >= t0.length || !/[a-z\u0600-\u06ff]/.test(c2) || (/[a-z]/.test(c2) !== /[a-z]/.test(f0));
        if (b1 && b2) { am = mm; ta = s0; break; }
      }
      if (!am) { out.push(list[i]); continue; }
      /* an English accessory word is the head noun ("phone case" is a case), so a type
         word before it never saves the card; an Arabic one is the modifier, so
         "مروحة ستاند" and "ساعة سامسونج سوار ستانلس" stay */
      var latin = /^[a-z]/.test(am[0]), pre = t0.slice(Math.max(0, ta - 60), ta);
      if (latin && !/(\bwith\b|\bin\b|&|,)[^,]*$/.test(pre)) continue;
      for (a = 0; a < tw0.length && !hasType; a++) {
        var w = tw0[a], ti = t0.indexOf(w);
        while (ti > -1) {
          var aw = ti === 0 || !/[a-z\u0600-\u06ff]/.test(t0.charAt(ti - 1));
          if (aw && ti < ta) { hasType = 1; break; }
          ti = t0.indexOf(w, ti + 1);
        }
      }
      if (hasType) out.push(list[i]);
    }
    /* keep only the real products; when that leaves almost nothing the page loads deeper
       and the tail restore below brings the nearest results back */
    if (out.length) list = out;
    else { try { window.__lqAccNote = 'مفيش نتايج مطابقة — دي أقرب نتايج'; if (Sh.plan && !Sh.plan.znote) Sh.plan.note = window.__lqAccNote; } catch (e) {} }
  }
  /* a number the query ties to a unit ("55 بوصة", "500 مل") has to sit next to that unit
     in the title: a 500 ml kitchen spray is not a 500 ml iron */
  /* read the tokens from the query as typed: QNum.q has already lost the decimal point */
  var rawq = String(q || "").split(/\s+/), ui, un, uu, ualts;
  for (ui = 0; ui < rawq.length - 1; ui++) {
    un = j(rawq[ui]); uu = j(rawq[ui + 1]);
    if (!/^\d+$/.test(un) || !QUNIT[uu]) continue;
    /* "1.5 حصان": j() strips the dot, so read the number as the user typed it */
    var unRaw = String(rawq[ui] || "").trim();
    if (/^\d+[.,]\d+$/.test(unRaw)) un = unRaw.replace(",", "[.,]");
    if (uu === "بوصه" || uu === "انش") ualts = ["بوصه", "انش", "بوصات", "inch", "\""];
    else if (uu === "جيجا") ualts = ["جيجا", "جيجابايت", "gb"];
    else if (uu === "مل") ualts = ["مل", "ml"];
    else if (uu === "لتر") ualts = ["لتر", "liter", "litre", "l "];
    else if (uu === "وات") ualts = ["وات", "watt", "w "];
    else if (uu === "كيلو" || uu === "كيلوجرام" || uu === "كجم") ualts = ["كيلو", "كجم", "كيلوجرام", "kg"];
    else ualts = [uu];
    out = [];
    /* a decimal point is not a boundary either: "مقاس 1.32 بوصة" is a watch, not a 32" TV */
    var ure = new RegExp("(^|[^0-9.])" + un + "\\s*-?\\s*(" + ualts.join("|") + ")", "i");
    for (i = 0; i < list.length; i++) {
      /* test the raw title: j() turns "1.32" into "1 32" and the decimal then reads as 32 */
      if (ure.test(String(list[i].t || "").toLowerCase())) out.push(list[i]);
    }
    /* the unit is a condition, not a hint: a laptop with 32 GB and a 14" screen is not a 32" */
    if (out.length) list = out;
    else {
      /* nothing carries that exact size: keep what is measured in that unit, but never a
         decimal that merely contains the digits ("1.32 بوصة" is not a 32" screen). If not
         one card is left, answer nothing so the page loads deeper instead of showing
         watches for a 32-inch TV */
      var uy = [], ux, isDec = /[.,]/.test(un), dnum = new RegExp("(^|[0-9.])" + un + "($|[^0-9])");
      for (i = 0; i < list.length; i++) {
        ux = j(list[i].t || "");
        if ((isDec || !dnum.test(String(list[i].t || "").toLowerCase())) && ualts.some(function (z) { return ux.indexOf(z) > -1; })) uy.push(list[i]);
      }
      if (uy.length) list = uy;
    }
  }
  /* the type the user asked for has to be in the title: "حذاء نايك" must not answer with
     Nike t-shirts, leggings and books just because the brand matched */
  var tk = QTokens(QNum(q)), tw = [], bw = [], k;
  for (k = 0; k < tk.length; k++) {
    if (QTYPE[tk[k]]) tw = tw.concat(QExpand(tk[k]));
    if (QBRAND[tk[k]]) bw = bw.concat(QExpand(tk[k]), [QBRAND[tk[k]]]);
  }
  if (tw.length) {
    out = [];
    for (i = 0; i < list.length; i++) {
      var t = j(list[i].t || ""), hit = 0;
      for (a = 0; a < tw.length; a++) if (t.indexOf(tw[a]) > -1) { hit = 1; break; }
      if (hit) out.push(list[i]);
    }
    if (out.length >= 4) list = out;
    /* a brand the user named with a type: keep the few type matches and let the page pull
       more slots (it does that while fewer than 40 cards survive) instead of answering
       with the brand's t-shirts and leggings because the shoes are two pages deeper */
    else if (out.length && bw0.length) list = out;
    else if (list.length) { try { window.__lqAccNote = 'مفيش نتايج مطابقة — دي أقرب نتايج'; if (Sh.plan && !Sh.plan.znote) Sh.plan.note = window.__lqAccNote; } catch (e) {} }
  }
  /* what the user actually typed beats the synonyms: a card whose title carries the Arabic
     word they wrote comes before one that only matched "tv"/"television" */
  var lq = s.split(" "), lq2 = [], lit = [], rest = [], lt, lj, ok;
  for (lj = 0; lj < lq.length; lj++) if (lq[lj].length > 1 && !QSTOP[lq[lj]] && !/^\d+$/.test(lq[lj])) lq2.push(lq[lj]);
  if (lq2.length) {
    for (i = 0; i < list.length; i++) {
      lt = j(list[i].t || ""); ok = 1;
      for (lj = 0; lj < lq2.length; lj++) if (lt.indexOf(lq2[lj]) < 0) { ok = 0; break; }
      (ok ? lit : rest).push(list[i]);
    }
    if (lit.length) list = lit.concat(rest);
  }
  /* "ايفون" alone means the phone, not the case: the card has to carry a phone spec */
  var isPhone = /^(ايفون|ابل|iphone|apple|جوال|موبايل)/.test(s);
  if (!isPhone && tw0.length) for (a = 0; a < tw0.length; a++) if (/^(موبايل|mobile|phone|smartphone|تليفون|هاتف)$/.test(tw0[a])) { isPhone = 1; break; }
  if (isPhone) {
    out = [];
    for (i = 0; i < list.length; i++) if (/(\d{2,4}\s?gb|\d\s?tb|5g|dual sim|دوال سيم|جيجا|ذاكره)/.test(j(list[i].t || ""))) out.push(list[i]);
    if (out.length) list = out;
  }

  if (bw.length && list.length) {
    var bm = [], bn = [], bi2, bj2, bt2, bok;
    for (bi2 = 0; bi2 < list.length; bi2++) {
      bt2 = j(list[bi2].t || ""); bok = 0;
      for (bj2 = 0; bj2 < bw.length; bj2++) if (bt2.indexOf(bw[bj2]) > -1) { bok = 1; break; }
      (bok ? bm : bn).push(list[bi2]);
    }
    /* the cards that really are the brand the user asked for go first and are marked
       (ex = 1), then the nearest results of the same type fill the page up to 40 so it is
       never a page of seven cards. exactEnd says where the brand's own cards stop, so the
       page can put its "the rest are not <brand>" line in the right place */
    if (bm.length) {
      for (bi2 = 0; bi2 < bm.length; bi2++) bm[bi2].ex = 1;
      /* the page drops duplicates after this (the same product in several stores), so it
         needs more than 40 to keep 40 on screen: 70 once enough slots are in, and fewer
         than 40 while they are not, so the page keeps pulling instead of stopping early.
         The brand front stops at 480 of the page's 600 slots so the rest of the page still
         carries the nearest results to fill with */
      var cap3 = orig.length >= 200 ? 70 : 39, need3 = cap3 - bm.length;
      list = bm.length >= cap3 ? bm.slice(0, cap3) : bm.concat(need3 > 0 ? bn.slice(0, need3) : []);
      try { list.exactEnd = Math.min(bm.length, list.length); if (Sh.plan) { Sh.plan.exactEnd = list.exactEnd; Sh.plan.n = list.length; } } catch (e) {}
    }
  }
  /* a card with no picture looks broken next to one that has it: keep the real pictures
     on top, but never empty the page for it (a catalogue with no pictures stays as is) */
  /* n is what the page can actually show for this query; total (set in ShQ) is the index's
     own count and stays the same however the page loads */
  try { if (Sh.plan) { Sh.plan.n = list.length; Sh.plan.exactEnd = list.exactEnd | 0; Sh.exQ = Sh.plan.q; Sh.exN = Sh.plan.exactEnd; } } catch (e) {}
  var wi = [], ni = [], ii2;
  for (ii2 = 0; ii2 < list.length; ii2++) (String(list[ii2].img || "").trim() ? wi : ni).push(list[ii2]);
  if (wi.length >= 4) list = wi.concat(ni);
  return list;
}
/* the loaded deals path: the local scan hands over real products */
function QDeals(list, q, mode) {
  var g = QGroups(q), p = g.p, plan = { q: q, t: p.t, min: p.min, max: p.max, hard: p.hard, band: [p.min, p.max], orig: null !== p.t ? [p.t - 100, p.t + 100] : [p.min, p.max], widened: 0, near: 0, n: 0, tk: g.tk, mode: mode || "", src: "deals" };
  Sh.plan = plan;
  var cand = [], i, d;
  for (i = 0; i < list.length; i++) {
    d = list[i];
    if (d) cand.push([QScore(QNorm(d), g.groups), d, Number(d.p) || 0, Number(d.pct) || 0, d.c, d.aud ? 1 : 0]);
  }
  if (!cand.length) return [];
  if (Sh._qnear) { plan.near = 1; Sh._qnear = 0; }
  var band = QBand(cand, p);
  plan.band = band.band; plan.widened = band.widened;
  var out = band.list;
  if (out.length < 4 && g.groups.length > 1) {
    var seen = {}, k;
    for (i = 0; i < out.length; i++) seen[out[i][1].id] = 1;
    for (var dd = g.groups.length - 1; dd >= 0; dd--) {
      var g2 = g.groups.slice(0, dd).concat(g.groups.slice(dd + 1));
      for (i = 0; i < list.length; i++) {
        d = list[i];
        if (d && !seen[d.id] && QHit(QNorm(d), g2)) { seen[d.id] = 1; out.push([1, d, Number(d.p) || 0, Number(d.pct) || 0, d.c, d.aud ? 1 : 0]); }
      }
      if (out.length >= 8) break;
    }
    if (out.length) plan.near = 1;
  }
  out = QSort(out, p, mode);
  plan.n = out.length;
  var res = [];
  for (i = 0; i < out.length; i++) res.push(out[i][1]);
  res = QAcc(res, q);
  plan.n = res.length;
  return res;
}
/* a store filter has to run before the page takes its first 60 slots. the slots come back in
   row order, so a store whose rows sit further down the table (btech carries 15,819 rows) never
   reached the page and the filter answered zero for a query the index answers with 289 rows */
function ShStoreId(name){
  var st=(Sh.pmap&&Sh.pmap.stores)||[],i;
  if(!name||name==='all')return -1;
  for(i=0;i<st.length;i++)if(st[i]===name)return i;
  return -1;
}
/* the page keeps the chosen store in localStorage and does not pass it to the engine yet, so
   fall back to that key when the caller gives no store */
function ShWantedStore(){
  var v=null;
  try{ v=window.localStorage&&window.localStorage.getItem('laqta.store'); }catch(e){ v=null; }
  return v&&v!=='all'?v:null;
}
function ShQ(q, mode, store) {
  /* the section bytes come down with the first keystroke, not after the cards: on a slow link the
     answer's own card payloads (85 of them for «ايفون») queued ahead of it and the chips stayed
     empty long after the grid was full (Main 20:30 17/12) */
  try { ShCats(); } catch (e) {}
  var g = QGroups(q), p = g.p, groups = g.groups, plan = { q: q, t: p.t, min: p.min, max: p.max, hard: p.hard, band: null, orig: null !== p.t ? [p.t - 100, p.t + 100] : [p.min, p.max], widened: 0, near: 0, n: 0, tk: g.tk, mode: mode || "", src: "slots" };
  Sh.plan = plan;
  try { window.__lqAccNote = null; plan.note = null; } catch (e) {}
  if (!groups.length) {
    /* a query that is only a price («تحت 1500», «أقل من 2000») has no word to match: answer it
       from the row table, cheapest first, inside the range the reader asked for, instead of
       handing back an empty page for a request the catalogue can serve */
    if (p.min !== null || p.max !== null) {
      /* the row record keeps the price in piasters and the query is in pounds: comparing the
         two directly answered «تحت 1500» with rows under 15 pounds and let the 1-pound junk
         through */
      var lo0 = (p.min === null ? 0 : p.min) * 100, hi0 = (p.max === null ? 1e12 : p.max) * 100;
      var pl0 = ShPick(function (r) { return r.price >= lo0 && r.price <= hi0; }, 'cheap');
      if (pl0 === null) return null;
      plan.n = pl0.length;
      return pl0;
    }
    return [];
  }
  /* the same query must answer with the same count on the same index: while a word shard
     is still on the wire the postings are partial, so say "not ready" and let the page ask
     again instead of painting a smaller count first (2350 then 2119 for the same word) */
  var pq = 0, pi, pj, ptx = (g.tk || []).slice();
  for (pi = 0; pi < groups.length; pi++) for (pj = 0; pj < groups[pi].length; pj++) ptx.push(groups[pi][pj]);
  /* ask for every word in the same pass: breaking at the first one still on the wire turned the
     whole load into one request after another, forty round trips deep */
  for (pi = 0; pi < ptx.length; pi++) { if (ShWord(ptx[pi]) === null) pq = 1; }
  /* the postings can be in while their slice records are still on the wire: a count read
     before the records land would be right and the prices wrong, so wait for both */
  /* read the records from the word slices even when the row table is in memory: 348 rows of
     rows.bin carry the 255 "no record" byte while the word index still posts them, and a query
     that fell back to the row table answered 2,527 where the slices answer 2,534 for the same
     word. The slice record is the one the index was built with, so it wins. */
  /* only a word the index actually sliced has records to read: a word answered from a letter
     shard has no offsets, and waiting for its records would hold the whole query on the 4 MB row
     table, which is how the page ran past its own deadline and painted "no results" */
  if (!pq) { for (pi = 0; pi < ptx.length; pi++) { if (Sh.wkey[ptx[pi]] && !ShWordRecs(ptx[pi])) pq = 1; } }
  /* the accessory filter reads a fixed word list, so its postings have to be in before the
     count is published: otherwise the first call answers with a bigger set than the second */
  if (!pq && !AccBits && QDEV.test(j(Aq(q || ""))) && !QACC.test(j(Aq(q || "")))) {
    for (pi = 0; pi < QACCW.length; pi++) { if (ShWord(j(QACCW[pi])) === null) pq = 1; }
  }
  if (pq) { plan.pending = 1; return null; }
  /* the count is painted once and must not shrink in front of the user: a word still on the
     wire changes the accessory filter and the price floor, so hold the answer until every
     shard this query touched has landed (two and a half seconds, under the page's three second
     no-results deadline, so a stalled fetch cannot turn into a wrong empty page) */
  if (ShBusy()) {
    if (Sh.busyQ !== q) { Sh.busyQ = q; Sh.busyT = Date.now(); }
    if (Date.now() - Sh.busyT < 2500) { plan.pending = 1; return null; }
  } else { Sh.busyQ = null; Sh.busyT = 0; }
  var brandGroup = [], bgi2, bgi3, tCat = -1;
  for (bgi2 = 0; bgi2 < (g.tk || []).length; bgi2++) if (QBRAND[g.tk[bgi2]]) { brandGroup = brandGroup.concat(QExpand(g.tk[bgi2]), [QBRAND[g.tk[bgi2]]]); break; }
  /* a shard that never arrived leaves words unread: the page must be able to say that part of
     the results is missing instead of showing a shorter list as if it were complete */
  if (Sh.miss) { var pmk, ptk; for (pmk = 0; pmk < (g.tk || []).length; pmk++) { ptk = g.tk[pmk]; if (Sh.miss[ptk]) { plan.partial = 1; break; } } }
  var st = QMatch(groups);
  if (st === null) {
    /* a word still on the wire is worth waiting for, but not for ever: after four seconds the
       page gets an answer built from the words that did arrive instead of "searching" until
       its own guard paints zero */
    if (QAge(q) < 4000) return null;
    st = QMatchReady(groups);
    if (st === null) st = Object.create(null);
  }
  /* the Arabic word the user typed beats its synonyms: when it alone fills the page,
     "تلفزيون" stops answering with "Television" figurines and "TV Tie-In" books */
  var hasAlt = 0, gi;
  for (gi = 0; gi < groups.length; gi++) if (groups[gi].length > 1) { hasAlt = 1; break; }
  if (hasAlt) {
    var litG = [], stLit, nl = 0, kk;
    for (gi = 0; gi < groups.length; gi++) litG.push([groups[gi][0]]);
    stLit = QMatch(litG);
    if (stLit) nl = Object.keys(stLit).length;
    /* only when the Arabic word really carries the catalogue: "قميص" is mostly titled
       "shirt", and dropping those would empty the page */
    /* only when the synonym is a generic word ("tv", "television", "screen") that drags in
       other products: "قميص"/"shirt" and "عطر"/"perfume" are the same thing and both stay */
    var gen = 0, ga;
    for (gi = 0; gi < groups.length; gi++) for (ga = 1; ga < groups[gi].length; ga++) if (QGENERIC[groups[gi][ga]]) { gen = 1; break; }
    if (gen && stLit && nl >= 150) { st = stLit; groups = litG; }
  }
  /* the store filter narrows the match set itself, not the first page of it */
  var sId = ShStoreId((store === undefined || store === null) ? ShWantedStore() : store);
  if (sId >= 0) {
    var sst = Object.create(null), sc2 = 0, sk2, sr2;
    for (sk2 in st) { sr2 = ShRec(+sk2); if (sr2 && sr2.store === sId) { sst[sk2] = st[sk2]; sc2++; } }
    st = sst;
  }
  /* a real TV is not 250 EGP: keep the wall mounts and cases out of the first page */
  if (!p.min && !p.max) {
    var fl = 0, fk, fst, fk2;
    for (fk = 0; fk < g.tk.length; fk++) if (QMIN[g.tk[fk]]) { fl = QMIN[g.tk[fk]]; break; }
    if (fl > 0) {
      fst = Object.create(null);
      var fc = 0;
      for (fk2 in st) if (((ShRec(+fk2)||{}).price || 0) / 100 >= fl) { fst[fk2] = st[fk2]; fc++; }
      if (fc >= 30) st = fst;
    }
  }
  /* the accessories carry the device word in their titles too ("ترابيزة تليفزيون", "شاحن
     لابتوب ايسر"). The word index cannot say where a word sat in the title, so dropping them
     takes real products with it: they are moved to the end of the page instead, which leaves
     the count exactly as v54 reports it */
  var accRow = null;
  if (QDEV.test(j(Aq(q || ""))) && !QACC.test(j(Aq(q || "")))) {
    var ak, al, aq, accReady = 1;
    /* one file is on the wire: say "not ready" like any other wait instead of fetching 43 shards */
    if (AccState === 1) { plan.pending = 1; return null; }
    /* the file is there: the bitset answers for every row, and the 43 word lookups never run */
    if (AccBits) {
      QAccVote = function (sl) { return !!AccRow((sl / 3) | 0); };
    } else {
      accRow = Object.create(null);
      for (aq = 0; aq < QACCW.length; aq++) {
        al = ShWord(j(QACCW[aq]));
        if (al === null) { accReady = 0; continue; }
        if (!al || !al.length) continue;
        for (var ai2 = 0; ai2 < al.length; ai2++) accRow[(al[ai2] / 3) | 0] = 1;
      }
      QAccVote = function (sl) { return !!(accRow && accRow[(sl / 3) | 0]); };
    }
    /* the same query must not answer twice with two different lists */
    if (!accReady) { plan.pending = 1; return null; }
  }
  var cand = [], s, r, qrank = Object.create(null);
  for (s in st) { r = ShRec(+s)||{}; cand.push([st[s], +s, (r.price || 0) / 100, r.pct, r.cat, (AccBits && AccRow(((+s) / 3) | 0)) ? 1 : 0]); qrank[+s] = 2; }

  /* an unambiguous grocery word must not answer with a t-shirt printed with "coffee" */
  var qcat = -1, ci, cw;
  for (ci = 0; ci < g.tk.length; ci++) { cw = QCAT[g.tk[ci]]; if (cw) { qcat = (Sh.pmap && Sh.pmap.cats) ? Sh.pmap.cats.indexOf(cw) : -1; break; } }
  if (qcat >= 0) {
    var cc = [];
    for (i2 = 0; i2 < cand.length; i2++) if (cand[i2][4] === qcat) cc.push(cand[i2]);
    if (cc.length >= 4) cand = cc;
  }
  var band = cand.length ? QBand(cand, p) : { list: [], band: [p.min, p.max], widened: 0 };
  plan.band = band.band; plan.widened = band.widened;
  var list = band.list, i2, tgi = -1, tgn;
  /* A device word carries a price floor instead of an ever-growing list of accessory words:
     nothing under 8,000 pounds is a laptop, and a 300-pound cooling pad or a toy laptop cannot
     pass as one however its title reads. A range that holds no device says so. */
  var devFloor = QDevFloor(j(Aq(q || "")));
  if (devFloor > 0 && list.length) {
    var devN = 0, di;
    for (di = 0; di < list.length; di++) if ((list[di][2] || 0) >= devFloor) devN++;
    if (!devN) { plan.typeEmpty = 1; plan.accN = list.length; plan.floor = devFloor; list = []; band.list = []; }
    else if (devN < list.length) {
      /* devices first, the accessories that carry the word after them */
      list.sort(function (a, b) { return (((b[2] || 0) >= devFloor) ? 1 : 0) - (((a[2] || 0) >= devFloor) ? 1 : 0); });
      band.list = list;
    }
  }
  for (tgn = 0; tgn < g.tk.length; tgn++) if (QTYPE[g.tk[tgn]] || QDEV.test(g.tk[tgn] || "")) { tgi = tgn; break; }
  if (list.length < 4 && groups.length > 1) {
    var seen = {};
    for (i2 = 0; i2 < list.length; i2++) seen[list[i2][1]] = 1;
    /* drop the commonest word first, so a brand or a model is the last thing to go */
    var gcnt = [], gi, stg;
    for (gi = 0; gi < groups.length; gi++) { stg = QMatch([groups[gi]]); gcnt[gi] = stg ? Object.keys(stg).length : 0; }
    var gorder = [], oi;
    for (gi = 0; gi < groups.length; gi++) gorder.push(gi);
    /* drop a modifier before a brand and a brand before a type: "راوتر فايبر" must widen
       to routers, not to polyester bedding, and "منظف تركي" to cleaners, not to coffee */
    var grank = function (gi2) {
      var pw2 = g.tk[gi2] || "";
      if (QTYPE[pw2] || QDEV.test(pw2)) return 2;
      if (QBRAND[pw2]) return 1;
      return 0;
    };
    gorder.sort(function (a, b) { var ra = grank(a), rb = grank(b); if (ra !== rb) return ra - rb; return gcnt[b] - gcnt[a]; });
    /* a number or a loose word is a refinement and may go first; a type or a brand is what
       the query is about, so it only goes in the second round */
    /* only a bare number may be dropped first: a model ("A55"), a brand ("كاسيو") or a type
       is what the query is about */
    var prot = [];
    for (gi = 0; gi < groups.length; gi++) {
      var pw = (gi < g.tk.length) ? g.tk[gi] : "";
      prot[gi] = !/^\d+$/.test(pw);
    }
    for (oi = 0; oi < gorder.length; oi++) {
      var d = gorder[oi];
      if (prot[d]) continue;
      var g2 = [];
      for (gi = 0; gi < groups.length; gi++) if (gi !== d) g2.push(groups[gi]);
      var st2 = QMatch(g2);
      if (!st2) continue;
      var c2 = [], r2;
      for (s in st2) { r2 = ShRec(+s)||{}; c2.push([st2[s], +s, (r2.price || 0) / 100, r2.pct, r2.cat]); }
      if (!c2.length) continue;
      var b2 = QBand(c2, p), it2;
      for (i2 = 0; i2 < b2.list.length; i2++) {
        it2 = b2.list[i2];
        if (!seen[it2[1]]) { seen[it2[1]] = 1; list.push(it2); }
      }
      if (list.length >= 8) break;
    }
    for (oi = 0; list.length < 60 && oi < gorder.length; oi++) {
      var d3 = gorder[oi];
      if (!prot[d3]) continue;
      /* the word the reader asked about never falls out to fill the page: «لابتوب 1500»
         answered with 1,113 bags because the range held no laptop and the query widened
         instead of saying so */
      if (QTYPE[g.tk[d3]] || QDEV.test(g.tk[d3] || "")) continue;
      var g3 = [];
      for (gi = 0; gi < groups.length; gi++) if (gi !== d3) g3.push(groups[gi]);
      var st3 = QMatch(g3);
      if (!st3) continue;
      var c3 = [], r3;
      for (s in st3) { r3 = ShRec(+s)||{}; c3.push([st3[s], +s, (r3.price || 0) / 100, r3.pct, r3.cat]); }
      if (!c3.length) continue;
      var b3 = QBand(c3, p), it3;
      for (i2 = 0; i2 < b3.list.length; i2++) {
        it3 = b3.list[i2];
        if (!seen[it3[1]]) { seen[it3[1]] = 1; if (qrank[it3[1]] === undefined) qrank[it3[1]] = (d3 === tgi) ? 1 : 0; list.push(it3); }
      }
    }
    if (list.length) plan.near = 1;
  }
  /* the type the user asked for always contributes, even when the brand already filled
     the page: "تكييف شارب" must be able to show air conditioners, not only Sharp's
     microwaves and cables */
  if (tgi >= 0 && groups.length > 1) {
    var stT = QMatch([groups[tgi]]), tk2, rT, seenT = Object.create(null), tcnt = 0;
    if (stT) {
      for (tk2 = 0; tk2 < list.length; tk2++) seenT[list[tk2][1]] = 1;
      var cT = [];
      for (s in stT) { if (seenT[+s]) continue; rT = ShRec(+s)||{}; cT.push([stT[s], +s, (rT.price || 0) / 100, rT.pct, rT.cat, (AccBits && AccRow(((+s) / 3) | 0)) ? 1 : 0]); }
      var bT = QBand(cT, p), itT;

      /* a brand the user named must keep its own items on the first page, so the type only
         gets a small dose then ("حذاء نايك" must not answer with ZARA shoes). Without a
         brand the type is what the user asked for, so it takes the full dose */
      var tDose = 200, td3;
      for (td3 = 0; td3 < (g.tk || []).length; td3++) if (QBRAND[g.tk[td3]]) { tDose = 30; break; }
      for (tk2 = 0; tk2 < bT.list.length && tcnt < tDose; tk2++) {
        itT = bT.list[tk2];
        if (seenT[itT[1]]) continue;
        seenT[itT[1]] = 1; qrank[itT[1]] = 1; list.push(itT); tcnt++;
      }
    }
  }
  /* a hard price range that leaves nothing: say so, and drop the "حول" line that would
     otherwise claim a price the page cannot show */
  if (!list.length && (p.min || p.max)) { plan.note = "مفيش في النطاق ده — جرّب من غير السعر"; plan.znote = 1; plan.t = null; }
  list = QSort(list, p, mode);
  QAccVote = null;
  /* the discount order must not bury the type: "تكييف شارب" leads with air conditioners
     and only then with the other things Sharp makes */
  if (tgi >= 0) {
    var r2 = [], r1 = [], r0 = [], rk, rl = [];
    for (rk = 0; rk < list.length; rk++) {
      var rq = qrank[list[rk][1]];
      if (rq === 2) r2.push(list[rk]); else if (rq === 1) r1.push(list[rk]); else r0.push(list[rk]);
    }
    list = r2.concat(r1, r0);
  }
  /* a brand + type query can be small ("حذاء نايك" is 69 products in the whole catalogue).
     The exact matches stay on top, and the type's own pool follows so the page has nearest
     results to fill the page with and print its "the rest are not <brand>" line */
  /* the index's own count for the query, before any filler is added */
  var idxTotal = list.length;
  var hasTypeTok = 0, htt4;
  for (htt4 = 0; htt4 < (g.tk || []).length; htt4++) if (QTYPE[g.tk[htt4]]) { hasTypeTok = 1; break; }
  if (brandGroup.length && hasTypeTok && list.length < 400 && !Sh.dv) {
    /* the filler reads the type's whole pool, so its records have to be in first: ask for the
       pool's own words, and if they are still on the wire say "not ready" like any other wait */
    var fw0 = groups[tgi] || [], fk0, ok0 = 1;
    for (fk0 = 0; fk0 < fw0.length; fk0++) if (!ShWordRecs(fw0[fk0])) ok0 = 0;
    if (!ok0) { plan.pending = 1; return null; }
  }
  if (brandGroup.length && hasTypeTok && list.length < 400) {
    var fillM = QMatch([groups[tgi]]), fadd = 0, fkey;
    if (fillM) {
      var fseen = Object.create(null), fi3, flist = [];
      for (fi3 = 0; fi3 < list.length; fi3++) fseen[list[fi3][1]] = 1;
      for (fkey in fillM) {
        if (fseen[+fkey]) continue;
        var rF3 = ShRec(+fkey) || {};
        flist.push([fillM[fkey], +fkey, (rF3.price || 0) / 100, rF3.pct, rF3.cat, (AccBits && AccRow(((+fkey) / 3) | 0)) ? 1 : 0]);
      }
      var fb = QBand(flist, p).list;
      for (fi3 = 0; fi3 < fb.length && list.length + fadd < 600; fi3++) {
        if (qrank[fb[fi3][1]] === undefined) qrank[fb[fi3][1]] = 0;
        list.push(fb[fi3]); fadd++;
      }
    }
  }
  plan.total = idxTotal;
  plan.n = list.length;
  /* the brand filler reads the type's whole pool, so it hands back the accessories the test at
     the top removed ("لابتوب ايسر" filled its page with laptop chargers): the finished list is
     cleaned once more, and only when enough real products are left to show. The counter keeps
     the index's own count, so the number the page prints never moves */
  if ((AccBits || accRow) && list.length) {
    var lk = [], lx = [], lfi;
    for (lfi = 0; lfi < list.length; lfi++) (((AccBits ? AccRow((list[lfi][1] / 3) | 0) : accRow[(list[lfi][1] / 3) | 0])) ? lx : lk).push(list[lfi]);
    if (lk.length >= 4 && lx.length) list = QZeroSink(lk).concat(QZeroSink(lx));
  } else {
    list = QZeroSink(list);
  }
  /* the page calls search() again to settle its counter, which rebuilds this plan:
     carry the brand front forward so exactEnd is readable at that point too */
  if (Sh.exQ !== undefined && plan.q === Sh.exQ) { plan.exactEnd = Sh.exN | 0; }
  plan.loaded = (Sh.exQ !== undefined && plan.q === Sh.exQ) ? ShLoaded : 0;
  var out = [];
  for (i2 = 0; i2 < list.length; i2++) out.push(list[i2][1]);
  /* the words of a query do not always meet in one title ("طاولة سفرة 6 افراد" against 307
     tables and 10 "افراد"), and an empty page is the worst answer we can give. Only when the
     page really came out empty, and only with no price filter to preserve, drop the word whose
     removal leaves the most results and answer with those, marked as near results. */
  /* fewer than ten matches for a two-word query is a dead end for the reader: the words meet in
     three titles while the section holds hundreds. The exact matches stay on top and the nearest
     ones follow, and the line says «نتايج قريبة» so nobody reads them as exact. */
  if (out.length < 10 && !Sh.strictTry && !p.min && !p.max && !p.t && groups.length > 1) {
    var sbestN = 0, sdrop = [], sk2, sk3, sk4, sgg, smm, sn;
    for (sk2 = 0; sk2 < groups.length; sk2++) {
      sgg = groups.slice(0, sk2).concat(groups.slice(sk2 + 1));
      smm = QMatch(sgg); sn = smm ? Object.keys(smm).length : 0;
      if (sn > sbestN) { sbestN = sn; sdrop = [sk2]; }
    }
    /* one word is often not enough: "طاولة سفرة 6 افراد" needs two gone before anything is left */
    if (!sbestN) {
      for (sk2 = 0; sk2 < groups.length; sk2++) for (sk3 = sk2 + 1; sk3 < groups.length; sk3++) {
        sgg = [];
        for (sk4 = 0; sk4 < groups.length; sk4++) if (sk4 !== sk2 && sk4 !== sk3) sgg.push(groups[sk4]);
        if (!sgg.length) continue;
        smm = QMatch(sgg); sn = smm ? Object.keys(smm).length : 0;
        if (sn > sbestN) { sbestN = sn; sdrop = [sk2, sk3]; }
      }
    }
    if (sdrop.length) {
      var sdropW = {}, sdi;
      for (sdi = 0; sdi < sdrop.length; sdi++) sdropW[groups[sdrop[sdi]][0]] = 1;
      var nq = [], nk;
      for (nk = 0; nk < (g.tk || []).length; nk++) if (!sdropW[g.tk[nk]]) nq.push(g.tk[nk]);
      var sub = null;
      if (nq.length) {
        Sh.strictTry = 1;
        try { sub = ShQ(nq.join(" "), mode, store); } catch (e) { sub = null; }
        Sh.strictTry = 0;
      }
      Sh.plan = plan;
      if (sub && sub.length) {
        if (!out.length) {
          plan.n = sub.length; plan.total = sub.length; plan.near = 1; plan.widened = 0;
          plan.note = 'مفيش نتايج مطابقة — دي أقرب نتايج';
          out = sub;
        } else {
          var seen = {}, merged = [], mi, mk;
          for (mi = 0; mi < out.length; mi++) { mk = out[mi]; if (!seen[mk]) { seen[mk] = 1; merged.push(mk); } }
          for (mi = 0; mi < sub.length; mi++) { mk = sub[mi]; if (!seen[mk]) { seen[mk] = 1; merged.push(mk); } }
          plan.n = merged.length; plan.total = merged.length; plan.near = 1; plan.widened = 0;
          plan.note = '';
          out = merged;
        }
      }
    }
  }
  /* a zero is an answer, so it is only given when every word of the query really arrived */
  if (!out.length && ShMissed(g.tk) && QAge(q) < 8000) { plan.pending = 1; return null; }
  try { window.__shLast = { q: q, w: g.tk.join("|"), words: g.tk.length, n: out.length, band: plan.band, widened: plan.widened }; } catch (e) {}
  return out;
}
var ShSTOP={"الشتا":1,"القشره":1,"بسعر":1,"تحت":1,"شتا":1,"شتاء":1,"شتوي":1,"صيف":1,"صيفي":1,"ضد":1,"فوق":1,"قشره":1,"لحد":1,"لغايه":1,"للشتا":1};
/* Main 22:15 17/12: stores whose card pages were split into 40-row chunks by tools/split_cp.py.
   A card then costs its own chunk instead of the whole 255-row page. The list lives here, not in
   pmap: the engine's init walks that map and refuses an unknown key (it took the index down once).
   The chunks ship with the site as well as the pin, so the «CDN blocked» path still answers. */
var ShCPSPLIT={"jumia":1,"noon":1,"dream2000":1,"2b":1,"rayashop":1,"ennap":1}, ShCPCHUNK=40;
function ShLoad(slots,cb,onTick){
  if(!ShMode()){cb();return;}
  var byPage=Object.create(null),i;
  for(i=0;i<slots.length;i++){
    var s=slots[i];
    if(_t[s]!==undefined)continue;
    var r=ShRec(s);
    if(!r||r.pct===255)continue;
    var nm=(Sh.pmap.stores&&Sh.pmap.stores[r.store])||"";
    var key=nm+"-"+r.page;
    var chunkN=ShCPSPLIT[nm]?ShCPCHUNK:0;
    var cpos=r.pos;
    if(chunkN){ key=nm+"-"+r.page+"#"+(Math.floor(r.pos/chunkN)); cpos=r.pos%chunkN; }
    if(!byPage[key])byPage[key]=[];
    byPage[key].push({slot:s,pos:cpos,rec:r,store:nm});
  }
  var keys=Object.keys(byPage);
  if(!keys.length){cb();return;}
  var left=keys.length,deals=[],done=0;
  /* one page that never answers used to hold the whole browse: cb() only ran when the last
     page finished, so a single stalled request left the grid empty under «بنجهّز…» for ever.
     The guard hands over whatever arrived and lets the screen move on. */
  var guard=setTimeout(function(){ if(done)return; done=1; if(deals.length){try{Xn(deals)}catch(e){}} cb(); }, 8000);
  keys.forEach(function(key){
    var finish=function(recs){
      if(done)return;
      var g=byPage[key];
      for(var j=0;j<g.length;j++){
        var rc=recs&&recs[g[j].pos];
        if(typeof rc==='string'){try{rc=JSON.parse(rc);}catch(e){rc=null;}}
        if(!rc||!rc.id)continue;
        _t[g[j].slot]=rc.id;
        deals.push({id:rc.id,t:rc.t,o:rc.o||null,p:(g[j].rec.price||0)/100,img:rc.m||"",s:g[j].store,c:(Sh.pmap.cats&&Sh.pmap.cats[g[j].rec.cat])||"",pp:rc.pp,pc:rc.pc,nv:rc.nv,aud:(AccBits&&AccRow((g[j].slot/3)|0))?1:0});
      }
      /* the cards of one product page are ready the moment that page lands: hand them over
         instead of making the screen wait for the last of nineteen pages */
      if(--left===0){ if(done)return; done=1; clearTimeout(guard); if(deals.length){try{Xn(deals)}catch(e){}}cb(); }
      else if(onTick){ try{ if(deals.length)Xn(deals); }catch(e){} try{ onTick(deals,left); }catch(e){} }
    };
    var hit=Sh.pages[key];
    if(hit)return finish(hit);
    /* one page, one request: a second render pass asked for the same store page before the first
       answer landed, and «ايفون» spent 83 requests on 68 pages because of it (Main 22:00 17/12:
       112 requests for one search). The promise is kept while it is in flight and every waiter
       finishes from it. */
    if(!Sh.cpb)Sh.cpb=Object.create(null);
    if(Sh.cpb[key]){ Sh.cpb[key].then(function(o){finish(o||[]);}); return; }
    var _u = key.indexOf('#')>=0 ? (function(){ var q=key.split('#'); return ShV("cp/cq-"+q[0]+"-"+q[1]+".json"); })() : ShV("cp/cp-"+key+".json");
    Sh.cpb[key]=fetch(_u).then(function(r){return r.ok?r.json():null}).then(function(o){Sh.pages[key]=o||[];return o||[];}).catch(function(){Sh.pages[key]=[];return [];});
    Sh.cpb[key].then(function(o){finish(o||[]);});
  });
}
function Aq(x){var t=j(x||'');t=t.replace(/(^|\s)(جنيه|جنيهات|جنينه|ج م|egp|le|فقط|سعر|بسعر|بحد|اقصي|اقصي)(\s|$)/g,' ');return t.replace(/\s+/g,' ').trim();}

/* browse a whole category or a whole store straight from rows.bin: no word index,
   the same record table the search reads, sorted the way the user asked */
function ShPick(pred, order) {
  if (!ShMode()) return null;
  if (!Sh.dv) { ShRows(); return null; }
  var n = Sh.pmap.rows, i, s, r, list = [];
  for (i = 0; i < n; i++) {
    s = i * 3;
    r = ShRec(s);
    if (r.pct === 255) continue;
    if (!pred(r)) continue;
    list.push([r.price || 0, r.pct || 0, s, (AccBits && AccRow((s / 3) | 0)) ? 1 : 0]);
  }
  if (order === 'cheap') list.sort(function (a, b) { return (a[0] - b[0]) || (b[1] - a[1]); });
  else if (order === 'exp') list.sort(function (a, b) { return (b[0] - a[0]) || (b[1] - a[1]); });
  else if (order === 'pct') list.sort(function (a, b) { return (b[1] - a[1]) || (a[0] - b[0]); });
  else if (order === 'save') list.sort(function (a, b) { return (a[3] - b[3]) || (QAffordC(b[0]) - QAffordC(a[0])) || (QSave(b[0], b[1]) - QSave(a[0], a[1])) || (b[1] - a[1]) || (a[0] - b[0]); });
  else if (order === 'saveall') list.sort(function (a, b) { return (a[3] - b[3]) || (QSave(b[0], b[1]) - QSave(a[0], a[1])) || (b[1] - a[1]); });
  else list.sort(function (a, b) { return (b[1] - a[1]) || (a[0] - b[0]); });
  var out = [], i2;
  for (i2 = 0; i2 < list.length; i2++) out.push(list[i2][2]);
  return out;
}
function ShCat(name, order) {
  var cats = (Sh.pmap && Sh.pmap.cats) || [], idx = -1, i;
  for (i = 0; i < cats.length; i++) if (cats[i] === name) { idx = i; break; }
  if (idx < 0) return null;
  /* a removed row keeps its slot and its category byte: pct 255 is the tombstone marker, and
     a list that includes it spends the page's id budget on ids that resolve to no row at all */
  return ShPick(function (r) { return r.pct !== 255 && r.cat === idx; }, order);
}
function ShStore(name, order) {
  var st = (Sh.pmap && Sh.pmap.stores) || [], idx = -1, i;
  for (i = 0; i < st.length; i++) if (st[i] === name) { idx = i; break; }
  if (idx < 0) return null;
  return ShPick(function (r) { return r.pct !== 255 && r.store === idx; }, order);
}
/* deeper loading: the page pulls slots in 60-card chunks and waits for each chunk before
   asking for the next, so a query whose cards mostly get filtered out pays one network
   round trip per chunk. this loads several chunks at once and stops as soon as the page
   says it has enough, so the ordinary query (40 cards inside the first chunk) is untouched */
var ShLoaded = 0;
function ShLoadDeep(slots, opts, cb){
  opts = opts || {};
  var cap = opts.cap || 2000, batch = opts.batch || 120, inflight = opts.inflight || 3;
  var list = slots.slice(0, cap), at = 0, active = 0, stopped = 0, done = 0;
  function end(){ if(!done){ done = 1; cb(); } }
  function pump(){
    while(!stopped && active < inflight && at < list.length){
      var chunk = list.slice(at, at + batch); at += chunk.length;
      active++;
      ShLoad(chunk, function(){
        active--;
        ShLoaded = at;
        try { if (Sh.plan) Sh.plan.loaded = at; } catch (e) {}
        var go = 1;
        if (opts.onTick) { try { go = opts.onTick(at, list.length); } catch (e) { go = 1; } }
        if (go === 0 || go === false) stopped = 1;
        if (stopped || (active === 0 && at >= list.length)) { end(); return; }
        pump();
      });
    }
    if (!list.length) end();
  }
  pump();
}
/* the accessory rows for every device query live in one small file beside pmap.json:
   reading them word by word cost 43 shard requests on a cold first search. mp/acc.bin is a
   bitset over the index rows; when it is missing the word lookups below still do the same job */
var AccBits = null, AccState = 0;
function AccLoad(){
  if (AccState) return;
  AccState = 1;
  try {
    fetch(ShV("acc.bin")).then(function(r){ return r.ok ? r.arrayBuffer() : null; }).then(function(b){
      if (!b || b.byteLength < 9) { AccState = 3; return; }
      var dv = new DataView(b);
      var magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
      if (magic !== "LQC1" || dv.getUint32(4, true) !== (Sh.pmap.rows | 0)) { AccState = 3; return; }
      AccBits = new Uint8Array(b, 8);
      AccState = 2;
    }).catch(function(){ AccState = 3; });
  } catch (e) { AccState = 3; }
  setTimeout(function(){ if (AccState === 1) AccState = 3; }, 4000);
}
function AccRow(row){
  if (AccBits) {
    if (!((AccBits[row >> 3] >> (row & 7)) & 1)) return 0;
    /* the grocery section is never an accessory, whatever its titles say: sleeve, case, bag and
       pack are ordinary words in food names («capsules black sleeve», «pack of 6»), and this test
       exists to separate phones from phone cases, not to sift a supermarket */
    try {
      var rc = ShRec(row * 3);
      if (rc && Sh.pmap && Sh.pmap.cats && Sh.pmap.cats[rc.cat] === 'grocery') return 0;
    } catch (e) {}
    return 1;
  }
  return 0;
}
var LQ = {
  root: function(r){ zn = r; },
  init: function(){ try{ ShInit(); }catch(e){} return !!(Sh.ready||Sh.loading); },
  ready: function(){ return !!Sh.ready; },
  /* the row table is what a store browse reads before it can show a card: a page that asks
     before it lands gets nothing back and must wait for this, not guess from an empty answer */
  rowsReady: function(){ return !!(Sh.rb); },
  state: function(){ var mw=0,kw; try{ for(kw in (Sh.miss||{})) mw++; }catch(e){} return {ready:!!Sh.ready, loading:!!Sh.loading, fail:!!Sh.fail, tries:Sh.tries||0, fails:Sh.fails||0, missWords:mw}; },
  search: function(q, mode, store){ try{ return ShQ(q, mode||'', store); }catch(e){ return null; } },
  /* how many of THIS query's rows sit in each section. A section chip that shows the catalogue's
     own size («أزياء 130,449») promises a page the search does not have; the row table already
     carries each slot's section, so the count is read from it and needs no product payload. */
  catCounts: function(slots, cb){
    var run = function(){
      var out = Object.create(null);
      if(!slots || !Sh.dv){ if(cb)cb(out); return; }
      for(var i=0;i<slots.length;i++){
        var r = null;
        try { r = ShRec(slots[i]); } catch(e) { r = null; }
        if(!r) continue;
        out[r.cat] = (out[r.cat]||0) + 1;
      }
      if(cb)cb(out);
    };
    /* the section byte of every row, straight out of cats.bin: the same byte the record carries,
       one twelfth of the download, so the chips can speak before the row table lands */
    var byCat = function(){
      var out = Object.create(null);
      if(!slots || !Sh.cv){ if(cb)cb(out); return; }
      var cv = Sh.cv, L = cv.length, k, c;
      for(var i=0;i<slots.length;i++){
        k = (slots[i]/3|0);
        if(k<L){ c = cv[k]; out[c] = (out[c]||0) + 1; }
      }
      if(cb)cb(out);
    };
    if(Sh.cv){ byCat(); return; }
    if(Sh.dv){ run(); return; }
    ShCats(function(){ if(Sh.cv) byCat(); else if(Sh.dv) run(); else ShRows(run); });
  },
  plan: function(){ return Sh.plan || null; },
  acc: function(list, q){ try { return QAcc(list, q); } catch(e) { return list; } },
  cat: function(name, order){ try { return ShCat(name, order); }catch(e){ return null; } },
  store: function(name, order){ try { return ShStore(name, order); }catch(e){ return null; } },
  load: function(slots, cb, onTick){ try{ ShLoad(slots, cb, onTick); }catch(e){ cb(); } },
  loadDeep: function(slots, opts, cb){ try{ ShLoadDeep(slots, opts, cb); }catch(e){ try{cb&&cb()}catch(e2){} } },
  deal: function(slot){ var id=_t[slot]; return id===undefined?null:(h[id]||null); },
  /* the offer the shop has taken down: the row is still in the catalogue and the card still
     draws, but it says «العرض خلص» instead of pretending the price is live */
  oos: function(id){ try { return !!(p && id && p[id]); } catch (e) { return false; } },
  /* the page links to a product by its id (?p=<id>), while deal() takes a row number: this is
     the one conversion the page needs. It can only answer for rows whose card page is already
     in memory, which is every card the page has drawn */
  slotOf: function(id){ var i = _t ? _t.indexOf(id) : -1; return i; },
  cats: function(){ return (Sh.pmap&&Sh.pmap.cats)||{}; },
  pend: function(){ return Object.keys(Sh.pend||{}).length; },
  /* Main 09:55: the dead state is per word, so clearing «pending» is not enough — the entry that
     answers «still pending» for ever has to go, bucket and all, or the same word typed after the
     box is cleared waits on a request that already died. Pass the query to forget its words. */
  resetPending: function(q){ try{
    for(var k in Sh.pend) delete Sh.pend[k];
    for(var w in Sh.words) if(Sh.words[w]===null) delete Sh.words[w];
    var nq = q ? j(Aq(String(q))) : '';
    var ws = nq ? nq.split(' ').filter(Boolean) : [];
    for(var i=0;i<ws.length;i++){
      var w2 = ws[i];
      try{ delete Sh.words[w2]; }catch(e){}
      try{ delete Sh.miss[w2]; }catch(e){}
      try{ delete Sh.rdone[w2]; }catch(e){}
      try{ delete Sh.wkey[w2]; }catch(e){}
      try{ delete Sh.retry[w2]; }catch(e){}
      var bk = null; try{ bk = ShBucketKey(w2); }catch(e){ bk = null; }
      if(bk && bk.k){ try{ delete Sh.done[bk.k]; }catch(e){} try{ delete Sh.pend[bk.k]; }catch(e){} try{ delete Sh.slinfo[bk.k]; }catch(e){} }
      var lk = 'u' + w2.charCodeAt(0).toString(16);
      try{ delete Sh.wq[lk]; }catch(e){}
    }
  }catch(e){} }
};

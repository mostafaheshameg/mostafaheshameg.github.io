(function(){
'use strict';
/* ============================================================
   أنت اللاعب / أنت المدرب
   مسيرة كورة كاملة: مواسم، انتقالات، تقييم، وجدول دوري.
   الأسماء هنا متولّدة. أسماء الأندية والدوريات نص عادي فقط.
   ============================================================ */

var AR='٠١٢٣٤٥٦٧٨٩';
function ar(n){
  if(n===null||n===undefined||n==='') return '٠';
  var neg = n<0; var v = Math.abs(Number(n));
  if(!isFinite(v)) return '٠';
  var s = (Math.round(v*10)/10).toString();
  var p = s.split('.');
  var out = p[0].replace(/\B(?=(\d{3})+(?!\d))/g,'٬').replace(/[0-9]/g,function(d){return AR[+d];});
  if(p[1]) out += '٫' + p[1].replace(/[0-9]/g,function(d){return AR[+d];});
  return (neg?'-':'')+out;
}
function rnd(){ return Math.random(); }
function ri(a,b){ return a + Math.floor(Math.random()*(b-a+1)); }
function pick(a){ return a[Math.floor(Math.random()*a.length)]; }
function clamp(v,a,b){ return v<a?a:(v>b?b:v); }
function poisson(l){
  var L=Math.exp(-l), k=0, p=1;
  do { k++; p*=Math.random(); } while(p>L && k<12);
  return k-1;
}
function shuffle(a){
  for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=a[i]; a[i]=a[j]; a[j]=t; }
  return a;
}

/* ---------------- الدوريات والأندية ----------------
   [الاسم, القوة, لون النادي]  القوة من ١٠٠ */
var LEAGUES=[
  {id:'eg', name:'الدوري المصري الممتاز', rep:70, clubs:[
    ['الأهلي',84,'#d0202f'],['الزمالك',82,'#e8e8e8'],['بيراميدز',80,'#2f6fd0'],
    ['المصري',72,'#1f9d6b'],['الإسماعيلي',70,'#f5b301'],['الاتحاد السكندري',69,'#d4a017'],
    ['سموحة',67,'#4f8ef7'],['إنبي',64,'#2b5ce6'],['فاركو',62,'#28b463'],['الجونة',60,'#25a8e0']
  ]},
  {id:'sa', name:'الدوري السعودي للمحترفين', rep:78, clubs:[
    ['الهلال',82,'#2f6fd0'],['النصر',80,'#f5c542'],['الاتحاد',79,'#17994f'],['الأهلي',78,'#22b573'],
    ['الشباب',74,'#c9d1d9'],['الاتفاق',72,'#2b5ce6'],['الفيحاء',70,'#f97316'],['الفتح',69,'#1f9d6b'],
    ['الخليج',68,'#25a8e0'],['ضمك',67,'#9acd32']
  ]},
  {id:'fr', name:'الدوري الفرنسي', rep:84, clubs:[
    ['باريس سان جيرمان',86,'#2b4fa0'],['مارسيليا',80,'#38bdf8'],['موناكو',79,'#ef4444'],['ليون',78,'#2b5ce6'],
    ['ليل',77,'#e11d48'],['لانس',76,'#f59e0b'],['رين',75,'#dc2626'],['نيس',74,'#8b93a1'],
    ['ستراسبورغ',73,'#3b82f6'],['تولوز',72,'#7c3aed']
  ]},
  {id:'de', name:'الدوري الألماني', rep:87, clubs:[
    ['بايرن ميونخ',88,'#dc2626'],['بوروسيا دورتموند',84,'#facc15'],['باير ليفركوزن',83,'#e11d48'],['لايبزيغ',81,'#ef4444'],
    ['فرانكفورت',79,'#4b5563'],['شتوتغارت',78,'#f43f5e'],['فولفسبورغ',76,'#65a30d'],['فريبورغ',75,'#b91c1c'],
    ['هوفنهايم',74,'#3b82f6'],['فيردر بريمن',73,'#1f9d6b']
  ]},
  {id:'it', name:'الدوري الإيطالي', rep:89, clubs:[
    ['إنتر',89,'#2b5ce6'],['ميلان',87,'#dc2626'],['يوفنتوس',86,'#c9d1d9'],['نابولي',84,'#25a8e0'],
    ['أتالانتا',82,'#1e40af'],['روما',81,'#b91c1c'],['لاتسيو',80,'#7dd3fc'],['فيورنتينا',79,'#7c3aed'],
    ['بولونيا',77,'#ef4444'],['تورينو',76,'#8b2b2b']
  ]},
  {id:'es', name:'الدوري الإسباني', rep:92, clubs:[
    ['ريال مدريد',91,'#e8e8e8'],['برشلونة',90,'#2b4fa0'],['أتلتيكو مدريد',87,'#dc2626'],['أتلتيك بلباو',83,'#ef4444'],
    ['ريال سوسيداد',82,'#3b82f6'],['فياريال',81,'#facc15'],['بيتيس',80,'#1f9d6b'],['إشبيلية',79,'#f43f5e'],
    ['فالنسيا',78,'#f97316'],['جيرونا',77,'#ef4444']
  ]},
  {id:'en', name:'الدوري الإنجليزي', rep:95, clubs:[
    ['مانشستر سيتي',92,'#7dd3fc'],['أرسنال',90,'#ef4444'],['ليفربول',89,'#dc2626'],['مانشستر يونايتد',87,'#b91c1c'],
    ['تشيلسي',86,'#2b5ce6'],['توتنهام',84,'#e8e8e8'],['نيوكاسل',83,'#4b5563'],['أستون فيلا',82,'#8b2b2b'],
    ['برايتون',81,'#25a8e0'],['وست هام',80,'#8b2b2b']
  ]}
];
function leagueById(id){
  for(var i=0;i<LEAGUES.length;i++) if(LEAGUES[i].id===id) return LEAGUES[i];
  return LEAGUES[0];
}
function leagueIndex(id){ for(var i=0;i<LEAGUES.length;i++) if(LEAGUES[i].id===id) return i; return 0; }

/* ---------------- أسماء اللاعبين (متولّدة) ---------------- */
var EG_F=['أحمد','محمود','مصطفى','كريم','عمر','يوسف','طارق','حسام','إسلام','شريف','زياد','رامي','هاني','أيمن','سيف','بلال','عمرو','فادي','مينا','معاذ'];
var EG_L=['عبد الله','الشرقاوي','الهواري','مرسي','سليم','فتحي','الشاذلي','عبد الرحمن','الغزالي','الديب','قنديل','الحلواني','السيد','رمضان','منصور','الشامي','بركات','عوض','صابر','توفيق'];
var FR_F=['ماركو','دييغو','لوكاس','آدم','نواه','ليو','إليوت','توماس','يانيس','بيدرو','أندريه','رافاييل','فيليكس','إيزاك','ماتيو','هوغو','نيكو','أوليفر','كايو','سامي'];
var FR_L=['سيلفا','مورينو','بيريز','دوبوا','شنايدر','روسي','نوفاك','لوران','هانسن','كاستيو','فيريرا','أوكافور','أندرسون','بيكر','دي ماركو','رومانو','بلانكو','فيشر','لوبيز','نغولو'];
function genName(lgId){
  if(lgId==='eg') return pick(EG_F)+' '+pick(EG_L);
  return pick(FR_F)+' '+pick(FR_L);
}

/* ---------------- قيم ومرتبات ---------------- */
function valueM(r, age){
  var base = Math.pow(Math.max(r-40,1)/10, 3) * 3;
  var f = age<=21 ? 1.25 : age<=26 ? 1.15 : age<=29 ? 0.95 : age<=32 ? 0.6 : 0.3;
  return Math.max(0.3, Math.round(base*f*10)/10);
}
function wageK(r, v){ return Math.round(v*1.4 + r*0.8); }
function initial(name){
  var s = String(name||'');
  if(s.indexOf('ال')===0 && s.length>3) s = s.slice(2);
  return s.charAt(0);
}
/* ---------------- الحالة والحفظ ---------------- */
var KEY='career_v1';
var st=null, view='start', tmp={};

function saveSt(){
  try { localStorage.setItem(KEY, JSON.stringify(st)); } catch(e){}
}
function loadSt(){
  try {
    var raw = localStorage.getItem(KEY);
    if(!raw) return null;
    var s = JSON.parse(raw);
    if(!s || !s.v) return null;
    return s;
  } catch(e){ return null; }
}
function wipe(){ try{ localStorage.removeItem(KEY); }catch(e){} st=null; }

function clubOf(s, idx){ return leagueById(s.lg).clubs[idx]; }
function clubName(s, idx){ return clubOf(s,idx)[0]; }
function clubColor(s, idx){ return clubOf(s,idx)[2]; }
function myClubName(){ return clubName(st, st.club); }

/* ---------------- الجدول والجولات ---------------- */
function freshTable(n){
  var t=[];
  for(var i=0;i<n;i++) t.push({p:0,w:0,d:0,l:0,gf:0,ga:0});
  return t;
}
function addRes(t, h, a, hg, ag){
  t[h].p++; t[a].p++;
  t[h].gf+=hg; t[h].ga+=ag; t[a].gf+=ag; t[a].ga+=hg;
  if(hg>ag){ t[h].w++; t[a].l++; }
  else if(hg<ag){ t[a].w++; t[h].l++; }
  else { t[h].d++; t[a].d++; }
}
function pts(r){ return r.w*3 + r.d; }
function standings(s){
  var t = s.tbl;
  var arr = [];
  for(var i=0;i<t.length;i++) arr.push({i:i, pts:pts(t[i]), gd:t[i].gf-t[i].ga, gf:t[i].gf, w:t[i].w, d:t[i].d, l:t[i].l, p:t[i].p, gf0:t[i].gf, ga:t[i].ga});
  arr.sort(function(a,b){
    if(b.pts!==a.pts) return b.pts-a.pts;
    if(b.gd!==a.gd) return b.gd-a.gd;
    if(b.gf!==a.gf) return b.gf-a.gf;
    return a.i-b.i;
  });
  for(var k=0;k<arr.length;k++) arr[k].pos=k+1;
  return arr;
}
function myPos(s){
  var a = standings(s);
  for(var i=0;i<a.length;i++) if(a[i].i===s.club) return a[i].pos;
  return 0;
}
function makeFixtures(n){
  var list=[];
  for(var i=1;i<n;i++) list.push(i);
  var rounds=[];
  for(var r=0;r<n-1;r++){
    var arr=[0].concat(list);
    var pairs=[];
    for(var i=0;i<n/2;i++){
      var a=arr[i], b=arr[n-1-i];
      pairs.push(r%2 ? [b,a] : [a,b]);
    }
    rounds.push(pairs);
    list.unshift(list.pop());
  }
  var second = rounds.map(function(rd){ return rd.map(function(p){ return [p[1],p[0]]; }); });
  return rounds.concat(second);
}
function fixtureOfRound(s, r){
  var rd = s.fx[r] || [];
  for(var i=0;i<rd.length;i++) if(rd[i][0]===s.club || rd[i][1]===s.club) return rd[i];
  return null;
}
function nextOpponent(s){
  if(s.round >= s.fx.length) return null;
  var f = fixtureOfRound(s, s.round);
  if(!f) return null;
  var home = f[0]===s.club;
  var oi = home ? f[1] : f[0];
  return {idx:oi, name:clubName(s,oi), str:clubOf(s,oi)[1], home:home};
}

/* ---------------- فرق اللاعبين ---------------- */
var POS_WEIGHT={
  'مهاجم':{sho:.4,dri:.25,phy:.2,pas:.15,def:0},
  'جناح':{sho:.25,dri:.3,pas:.25,phy:.1,def:.1},
  'وسط':{sho:.1,dri:.2,pas:.35,def:.2,phy:.15},
  'مدافع':{sho:.05,dri:.1,pas:.15,def:.4,phy:.3},
  'حارس':{sho:.05,dri:.05,pas:.15,def:.5,phy:.25}
};
function overallOf(p){
  var w = POS_WEIGHT[p.pos] || POS_WEIGHT['وسط'];
  var v = 0;
  for(var k in w) v += (p.att[k]||0) * w[k];
  return Math.round(clamp(v,30,99));
}
function genSquad(lgId, strength, n){
  n = n || 16;
  var roles=[['حارس',2],['مدافع',5],['وسط',5],['مهاجم',4]];
  var out=[];
  for(var i=0;i<roles.length;i++){
    for(var j=0;j<roles[i][1];j++){
      var r = clamp(Math.round(strength + ri(-8,9)), 42, 95);
      var a = ri(19,34);
      out.push({n:genName(lgId), p:roles[i][0], r:r, a:a, v:valueM(r,a)});
    }
  }
  return out.slice(0,n);
}
function squadStrength(sq){
  var rs = sq.map(function(x){ return x.r; }).sort(function(a,b){ return b-a; });
  var top = rs.slice(0,11);
  var sum=0; for(var i=0;i<top.length;i++) sum+=top[i];
  return top.length ? sum/top.length : 50;
}
function squadNames(sq, pos){
  var out=[];
  for(var i=0;i<sq.length;i++) if(!pos || sq[i].p===pos) out.push(sq[i].n);
  return out.length ? out : sq.map(function(x){ return x.n; });
}

/* ---------------- ماتش اللاعب ---------------- */
function xgFor(atk, def){
  var d = (atk-def)/12;
  return clamp(1.35*Math.exp(d*0.34), 0.15, 4.2);
}
function playPlayerMatch(){
  var p = st.p, opp = nextOpponent(st);
  var c = clubOf(st, st.club);
  var myStr = c[1] + (overallOf(p) - c[1])*0.45 + (p.form-60)*0.06 + (p.fit-90)*0.05;
  var oppStr = opp.str + (opp.home ? 2.2 : -2.2);
  var hg = poisson(xgFor(myStr + (opp.home?-1.5:1.5), oppStr));
  var ag = poisson(xgFor(oppStr, myStr + (opp.home?-1.5:1.5)));
  var w = { 'مهاجم':1.0,'جناح':0.62,'وسط':0.34,'مدافع':0.09,'حارس':0.01 }[p.pos] || 0.3;
  var shoot = 0.34 + (p.att.sho-50)/110;
  var goals=0, assists=0;
  for(var i=0;i<hg;i++){
    if(rnd() < clamp(w*shoot,0.01,0.78)) goals++;
  }
  for(var j=0;j<hg;j++){
    if(rnd() < clamp(w*0.55*(0.4+(p.att.pas-55)/140),0.01,0.5)) assists++;
  }
  if(assists+goals>hg){ var over = assists+goals-hg; while(over>0){ if(assists>0 && rnd()<0.6) assists--; else if(goals>0) goals--; over--; } }
  var rating = 6.2 + goals*1.05 + assists*0.55;
  rating += (hg-ag)>0 ? 0.35 : ((hg-ag)<0 ? -0.3 : 0);
  rating += (overallOf(p)-c[1])/30;
  if(p.pos==='حارس' || p.pos==='مدافع'){
    if(ag===0) rating += 0.6;
    if(ag>=3) rating -= 0.4;
  }
  rating += (Math.random()*0.9-0.45);
  rating = Math.round(clamp(rating,3.5,10)*10)/10;
  return {hg:hg, ag:ag, goals:goals, assists:assists, rating:rating, opp:opp, home:!opp.home};
}

/* ---------------- ماتش المدرب ---------------- */
function tacticMod(m){
  if(m==='هجومي') return {a:1.16, d:1.16};
  if(m==='دفاعي') return {a:0.86, d:0.86};
  return {a:1, d:1};
}
function playCoachMatch(){
  var c = st.c, opp = nextOpponent(st);
  var mod = tacticMod(c.tac.m);
  var myStr = squadStrength(c.squad) + (c.conf-60)*0.05;
  var oppStr = opp.str + (opp.home ? 2.2 : -2.2);
  var hg = poisson(xgFor((myStr + (opp.home?-1.5:1.5))*mod.a, oppStr/mod.d));
  var ag = poisson(xgFor(oppStr/(opp.home?1:1), (myStr + (opp.home?-1.5:1.5))/mod.d));
  return {hg:hg, ag:ag, opp:opp, home:!opp.home};
}

/* ---------------- تنفيذ الجولة ---------------- */
function playRound(res){
  var rd = st.fx[st.round] || [];
  for(var i=0;i<rd.length;i++){
    var h=rd[i][0], a=rd[i][1];
    if(h===st.club || a===st.club){
      addRes(st.tbl, h, a, h===st.club ? res.hg : res.ag, h===st.club ? res.ag : res.hg);
    } else {
      var hs = clubOf(st,h)[1] + 2.5 + ri(-5,5);
      var as = clubOf(st,a)[1] + ri(-5,5);
      addRes(st.tbl, h, a, poisson(xgFor(hs,as)), poisson(xgFor(as,hs)));
    }
  }
  st.round++;
}
function isSeasonOver(){ return st.round >= st.fx.length; }
/* ---------------- بداية مسيرة ---------------- */
function boardTarget(lgId, str){
  var lg = leagueById(lgId);
  var strs = lg.clubs.map(function(x){ return x[1]; }).sort(function(a,b){ return b-a; });
  var rank = strs.indexOf(str)+1;
  if(rank<=3) return {txt:'المنافسة على اللقب: أول أو تاني', expect:2};
  if(rank<=6) return {txt:'المراكز الأولى: من الرابع للسادس', expect:5};
  return {txt:'النجاة من الهبوط: تامن أو أحسن', expect:8};
}
function startCareer(mode, name, pos, clubIdx){
  st = {v:1, mode:mode, name:(name||'').trim() || 'اللاعب', pos:pos||'مهاجم',
        lg:'eg', club:clubIdx, season:1, round:0,
        tbl:freshTable(10), fx:makeFixtures(10),
        p:null, c:null, log:[], last:null, offerList:null, seasonDone:false, transferList:null, squad:null};
  var c = clubOf(st, st.club);
  if(mode==='player'){
    var b = 55;
    st.p = {pos:pos, age:19,
      att:{sho:clamp(b+ri(-3,7),30,99), pas:clamp(b+ri(-3,7),30,99), dri:clamp(b+ri(0,9),30,99),
           def:clamp(b+ri(-9,2),30,99), phy:clamp(b+ri(-4,5),30,99)},
      form:62, fit:100, inj:0, goals:0, assists:0, apps:0, rsum:0, train:'', hist:[]};
    st.squad = genSquad('eg', c[1]);
  } else {
    st.c = {rep:Math.round(c[1]-10), budget:Math.round(c[1]*0.4), squad:genSquad('eg', c[1]),
            tac:{f:'4-3-3', m:'متوازن'}, conf:60, target:boardTarget('eg', c[1]), hist:[]};
  }
  st.log.push({s:1, t:'بدأت في '+c[0]+' في '+(mode==='player'?'مسيرة لاعب':'مسيرة مدرب')});
  saveSt();
}
function myOvr(){ return st.mode==='player' ? overallOf(st.p) : Math.round(squadStrength(st.c.squad)); }

/* ---------------- جولة اللاعب ---------------- */
function simTeamOnly(){
  var c = clubOf(st, st.club), opp = nextOpponent(st);
  var myStr = c[1] + (opp.home?-1.5:1.5);
  var oppStr = opp.str + (opp.home?2.2:-2.2);
  return {hg:poisson(xgFor(myStr,oppStr)), ag:poisson(xgFor(oppStr,myStr))};
}
function doPlayMatch(){
  var opp = nextOpponent(st);
  if(!opp) return;
  var res = playPlayerMatch();
  var p = st.p;
  p.apps++; p.goals += res.goals; p.assists += res.assists; p.rsum += res.rating;
  p.form = clamp(p.form + (res.rating-6.6)*7, 20, 99);
  p.fit = clamp(p.fit - ri(4,9), 35, 100);
  if(p.inj===0 && rnd() < 0.045) p.inj = ri(1,3);
  st.last = {kind:'player', hg:res.hg, ag:res.ag, goals:res.goals, assists:res.assists,
             rating:res.rating, oppName:opp.name, home:!opp.home, season:st.season, round:st.round+1};
  playRound(res);
  saveSt();
  view = 'match';
}
function skipRound(){
  if(st.p.inj>0) st.p.inj--;
  var res = simTeamOnly();
  var opp = nextOpponent(st);
  st.last = {kind:'player', hg:res.hg, ag:res.ag, goals:0, assists:0, rating:0,
             oppName:opp.name, home:!opp.home, season:st.season, round:st.round+1, skipped:true};
  playRound(res);
  saveSt();
  view = 'match';
}
function doCoachMatch(){
  var opp = nextOpponent(st);
  if(!opp) return;
  var res = playCoachMatch();
  var c = st.c, diff = res.hg-res.ag;
  c.conf = clamp(c.conf + (diff>0?7:(diff<0?-6:1)), 0, 100);
  st.last = {kind:'coach', hg:res.hg, ag:res.ag, oppName:opp.name, home:!opp.home,
             season:st.season, round:st.round+1};
  playRound(res);
  saveSt();
  view = 'match';
}

/* ---------------- نهاية الموسم ---------------- */
function growPlayer(){
  var p = st.p;
  var avg = p.apps ? p.rsum/p.apps : 6.0;
  var g;
  if(p.age<=21) g = ri(2,3);
  else if(p.age<=25) g = ri(1,3);
  else if(p.age<=29) g = ri(0,1);
  else if(p.age<=32) g = -ri(1,2);
  else g = -ri(2,3);
  if(avg>=7.4) g += 1;
  else if(avg<6.0 && p.age<=29) g -= 1;
  var w = POS_WEIGHT[p.pos] || POS_WEIGHT['وسط'];
  var keys = [];
  for(var k in w) if(w[k]>=0.1) keys.push(k);
  for(var i=0;i<keys.length;i++){
    p.att[keys[i]] = clamp(p.att[keys[i]] + g + ri(-1,1), 30, 99);
  }
  if(p.train && p.att[p.train]!==undefined) p.att[p.train] = clamp(p.att[p.train]+3,30,99);
  p.age++;
}
function buildOffers(){
  var ovr = overallOf(st.p), out=[], cur = clubOf(st, st.club)[1];
  for(var li=0; li<LEAGUES.length; li++){
    var lg = LEAGUES[li];
    for(var ci=0; ci<lg.clubs.length; ci++){
      var s = lg.clubs[ci][1];
      if(lg.id===st.lg && ci===st.club) continue;
      if(s < ovr-3) continue;
      if(s > ovr+6) continue;
      if(s < cur+3) continue;
      out.push({lg:lg.id, ci:ci, name:lg.clubs[ci][0], str:s, league:lg.name, color:lg.clubs[ci][2]});
    }
  }
  out.sort(function(a,b){ return b.str-a.str; });
  var seen={}, res=[];
  for(var i=0;i<out.length && res.length<3;i++){
    var key=out[i].name;
    if(seen[key]) continue;
    seen[key]=1;
    var v = valueM(overallOf(st.p), st.p.age);
    out[i].value = Math.round(v*(0.9+out[i].str/300)*10)/10;
    out[i].wage = Math.round(wageK(overallOf(st.p), out[i].value)*1.1);
    res.push(out[i]);
  }
  return res;
}
function endSeason(){
  var pos = myPos(st), tbl = standings(st);
  st.seasonDone = true;
  st.offerList = null;
  if(st.mode==='player'){
    var p = st.p;
    var avg = p.apps ? Math.round(p.rsum/p.apps*10)/10 : 0;
    var ovrBefore = overallOf(p);
    growPlayer();
    var ovrAfter = overallOf(p);
    st.offerList = buildOffers();
    var champ = tbl[0].i;
    st.log.push({s:st.season, t:'خلص الموسم في المركز '+ar(pos)+' مع '+myClubName()+
      ' · '+ar(p.apps)+' ماتش · '+ar(p.goals)+' جون · '+ar(p.assists)+' صناعة · متوسط '+ar(avg)});
    tmp.season = {pos:pos, avg:avg, champ:clubName(st,champ), tbl:tbl, ovrBefore:ovrBefore, ovrAfter:ovrAfter};
  } else {
    var c = st.c;
    var myS = squadStrength(c.squad);
    var better = 0;
    leagueById(st.lg).clubs.forEach(function(x){ if(x[1] > myS) better++; });
    var expect = clamp(better+1, 1, 10);
    var delta = expect - pos;
    var ok = delta >= -1;
    c.target = {txt: expect<=3 ? 'المنافسة على اللقب: أول أو تاني' : (expect<=6 ? 'المراكز الأولى: من الرابع للسادس' : 'النجاة من الهبوط: تامن أو أحسن'), expect:expect};
    c.conf = clamp(c.conf + (delta>0 ? 8 + Math.min(delta,4)*2 : (delta===0 ? 2 : -6)), 0, 100);
    c.rep = clamp(c.rep + clamp(delta*2,-4,6) + (pos===1?6:0), 10, 99);
    st.log.push({s:st.season, t:'خلص الموسم في المركز '+ar(pos)+'. هدف الإدارة: '+c.target.txt+' · '+(ok?'الهدف اتحقق':'الهدف ضاع')});
    if(c.conf < 10){
      tmp.sacked = true;
      c.rep = clamp(c.rep-8, 10, 99);
      st.offerList = sackOffers();
      st.log.push({s:st.season, t:'الإدارة استغنت عنك بعد موسم صعب.'});
    } else {
      tmp.sacked = false;
      st.offerList = coachOffers(pos, ok);
    }
    st.transferList = transferMarket();
    tmp.season = {pos:pos, ok:ok, champ:clubName(st,tbl[0].i), tbl:tbl};
  }
  saveSt();
  view = 'season';
}
function coachOffers(pos, ok){
  var out=[], cur = clubOf(st, st.club)[1], rep = st.c.rep;
  if(!ok) return [];
  for(var li=0; li<LEAGUES.length; li++){
    var lg = LEAGUES[li];
    for(var ci=0; ci<lg.clubs.length; ci++){
      var s = lg.clubs[ci][1];
      if(lg.id===st.lg && ci===st.club) continue;
      if(s < cur+2) continue;
      if(s > rep+22) continue;
      out.push({lg:lg.id, ci:ci, name:lg.clubs[ci][0], str:s, league:lg.name, color:lg.clubs[ci][2]});
    }
  }
  out.sort(function(a,b){ return b.str-a.str; });
  return out.slice(0,3);
}
function sackOffers(){
  var out=[], cur = clubOf(st, st.club)[1];
  for(var li=0; li<LEAGUES.length; li++){
    var lg = LEAGUES[li];
    for(var ci=0; ci<lg.clubs.length; ci++){
      var s = lg.clubs[ci][1];
      if(lg.id===st.lg && ci===st.club) continue;
      if(s > cur-2) continue;
      out.push({lg:lg.id, ci:ci, name:lg.clubs[ci][0], str:s, league:lg.name, color:lg.clubs[ci][2]});
    }
  }
  out.sort(function(a,b){ return b.str-a.str; });
  return out.slice(0,3);
}
function transferMarket(){
  var list=[], base = Math.round(squadStrength(st.c.squad));
  for(var i=0;i<4;i++){
    var r = clamp(base + ri(-4,7), 42, 95), a = ri(20,31);
    list.push({n:genName('eg'), p:pick(['مدافع','وسط','مهاجم','جناح']), r:r, a:a,
               price:Math.round(valueM(r,a)*(0.7+Math.random()*0.5)*10)/10});
  }
  return list;
}
function newSeason(){
  st.season++;
  st.round = 0;
  st.tbl = freshTable(10);
  st.fx = makeFixtures(10);
  st.seasonDone = false;
  st.offerList = null;
  st.last = null;
  if(st.mode==='player'){
    st.p.goals=0; st.p.assists=0; st.p.apps=0; st.p.rsum=0; st.p.train='';
    st.p.fit = 100;
    st.p.inj = 0;
    st.squad = genSquad(st.lg, clubOf(st,st.club)[1]);
  } else {
    var c = st.c;
    var sq=[];
    for(var i=0;i<c.squad.length;i++){
      var pl = c.squad[i];
      pl.a++;
      if(pl.a>=37) continue;
      pl.r = clamp(pl.r + (pl.a<=23?ri(0,2):(pl.a>=31?-ri(0,2):ri(-1,1))), 40, 95);
      pl.v = valueM(pl.r, pl.a);
      sq.push(pl);
    }
    while(sq.length<14) { var r=clamp(Math.round(squadStrength(sq)) + ri(-6,4),42,90), a=ri(19,23); sq.push({n:genName('eg'),p:pick(['مدافع','وسط','مهاجم']),r:r,a:a,v:valueM(r,a)}); }
    c.squad = sq;
    c.budget = Math.round(c.budget*1.05 + 3);
    c.target = boardTarget(st.lg, clubOf(st,st.club)[1]);
    st.transferList = transferMarket();
  }
  st.log.push({s:st.season, t:'موسم جديد مع '+myClubName()});
  saveSt();
  view='home';
}
function acceptOffer(o){
  st.lg = o.lg; st.club = o.ci;
  st.log.push({s:st.season+1, t:'انتقلت إلى '+o.name+' ('+o.league+')'});
  if(st.mode==='player'){
    st.p.train='';
  } else {
    st.c.rep = clamp(st.c.rep + 6, 10, 99);
    st.c.conf = 62;
  }
  newSeason();
}
/* ---------------- عرض الواجهة ---------------- */
function esc(s){ return String(s===undefined||s===null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function el(id){ return document.getElementById(id); }
function go(v){ view=v; render(); try{ window.scrollTo(0,0); }catch(e){} }
function setClubColor(c){ try{ document.documentElement.style.setProperty('--club', c||'#3ddc97'); }catch(e){} }

function renderHdr(){
  var hd = el('hdr');
  if(!st){ hd.innerHTML=''; setClubColor('#3ddc97'); return; }
  setClubColor(clubColor(st, st.club));
  var sub = st.mode==='player'
    ? (st.p.pos+' · تقييم '+ar(overallOf(st.p)))
    : ('مدرب · سمعة '+ar(st.c.rep));
  hd.innerHTML =
    '<div class="crest">'+esc(initial(clubName(st,st.club)))+'</div>'+
    '<div class="who"><b>'+esc(clubName(st,st.club))+'</b><span>'+esc(leagueById(st.lg).name)+' · '+esc(sub)+'</span></div>'+
    '<button class="iconbtn" id="btnMenu">القائمة</button>';
  el('btnMenu').onclick = function(){ go('menu'); };
}

/* ---------- البداية ---------- */
function viewStart(){
  var has = loadSt();
  return ''+
  '<div class="hero fade">'+
    '<div class="k">مسيرة كورة كاملة</div>'+
    '<h1>أنت اللاعب<br>وأنت المدرب</h1>'+
    '<p>ابدأ من نادي صغير، والعب موسم ورا موسم. التقييم بيتحسن بأدائك، والأندية الكبيرة بتيجي تعرض عليك.</p>'+
    '<div class="badge">شغالة من غير نت · بتتحفظ على موبايلك</div>'+
  '</div>'+
  (has ? '<button class="btn primary" id="cont" style="margin-bottom:10px">كمّل مسيرتك</button>' : '')+
  '<div class="modegrid">'+
    '<button class="mode" id="mPlayer"><span class="ic">'+iconPlayer()+'</span><span><b>أنا اللاعب</b><span>تختار مركزك، تلعب ماتشاتك، وتستنى عروض الأندية الكبيرة.</span></span></button>'+
    '<button class="mode" id="mCoach"><span class="ic">'+iconCoach()+'</span><span><b>أنا المدرب</b><span>تختار الخطة والتشكيل، تشتري وتبيع، وتقود فريقك للقب.</span></span></button>'+
  '</div>'+
  '<p class="note">اللعبة غير رسمية وغير تابعة لأي نادي أو دوري. أسماء الأندية والدوريات مكتوبة كنص عادي من غير شعارات ولا صور، وأسماء اللاعبين كلها متولّدة.</p>';
}
function iconPlayer(){
  return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#3ddc97" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="7" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></svg>';
}
function iconCoach(){
  return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#f5c542" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16v12H4z"/><path d="M8 20h8M12 16v4M8 9h8M8 12h5"/></svg>';
}

/* ---------- إنشاء مسيرة ---------- */
function viewCreate(){
  var mode = tmp.create.mode;
  var clubs = [9,8,7];
  var posList = ['مهاجم','جناح','وسط','مدافع','حارس'];
  var h = '<div class="card fade"><h2><span class="dot"></span>'+ (mode==='player'?'ابدأ كلاعب':'ابدأ كمدرب') +'</h2>';
  h += '<div class="muted" style="margin-bottom:6px">اسمك في اللعبة</div>';
  h += '<input type="text" id="cName" maxlength="18" placeholder="اكتب اسمك" value="'+esc(tmp.create.name||'')+'">';
  if(mode==='player'){
    h += '<div class="muted" style="margin:12px 0 0">مركزك</div><div class="sel" id="posSel">';
    for(var i=0;i<posList.length;i++){
      h += '<button data-p="'+posList[i]+'" class="'+(tmp.create.pos===posList[i]?'on':'')+'">'+posList[i]+'</button>';
    }
    h += '</div>';
  }
  h += '<div class="muted" style="margin:12px 0 0">ناديك الأول (أصغر أندية الدوري المصري)</div><div class="sel" id="clubSel">';
  for(var j=0;j<clubs.length;j++){
    var c = leagueById('eg').clubs[clubs[j]];
    h += '<button data-c="'+clubs[j]+'" class="'+(tmp.create.club===clubs[j]?'on':'')+'">'+esc(c[0])+'</button>';
  }
  h += '</div>';
  h += '<button class="btn primary" id="cGo" style="margin-top:14px">يلا نبدأ</button>';
  h += '<div class="note">هتبدأ من أصغر نادي. الأهلي والزمالك وبيراميدز بعيدين عنك دلوقتي، وقوتهم في الجدول قدامك.</div>';
  h += '</div>';
  return h;
}

/* ---------- الرئيسية ---------- */
function viewHome(){
  var opp = nextOpponent(st);
  var s = standings(st), my = myPos(st);
  var h = '';
  if(!opp){
    h += '<div class="card"><h2><span class="dot"></span>الموسم خلص</h2><p class="muted">كل الجولات اتلعبت.</p><button class="btn primary" id="toEnd">شوف حصيلة الموسم</button></div>';
    return h;
  }
  h += '<div class="card fade"><h2><span class="dot"></span>الجولة '+ar(st.round+1)+' من '+ar(st.fx.length)+' · موسم '+ar(st.season)+'</h2>';
  h += '<div class="next">'+
       '<div class="side"><div class="crest" style="background:'+clubColor(st,st.club)+'">'+esc(initial(clubName(st,st.club)))+'</div><small>'+esc(clubName(st,st.club))+'</small></div>'+
       '<div class="vs"><b>'+ (opp.home?'على أرضك':'بره أرضك') +'</b><span>'+esc(opp.name)+' · قوة '+ar(opp.str)+'</span></div>'+
       '<div class="side"><div class="crest" style="background:'+clubColor(st,opp.idx)+'">'+esc(initial(opp.name))+'</div><small>'+esc(opp.name)+'</small></div>'+
       '</div>';
  if(st.mode==='player'){
    if(st.p.inj>0){
      h += '<div class="center" style="margin:10px 0 8px"><span class="chip r">مصاب · هتفوت '+ar(st.p.inj)+' ماتش</span></div>';
      h += '<button class="btn" id="skip">تخطى الجولة</button>';
    } else {
      h += '<button class="btn primary" id="play" style="margin-top:12px">العب الماتش</button>';
    }
  } else {
    h += '<div class="muted" style="margin-top:12px">خطة الماتش</div><div class="sel" id="ment">';
    var ms = ['دفاعي','متوازن','هجومي'];
    for(var i=0;i<ms.length;i++) h += '<button data-m="'+ms[i]+'" class="'+(st.c.tac.m===ms[i]?'on':'')+'">'+ms[i]+'</button>';
    h += '</div>';
    h += '<button class="btn primary" id="play" style="margin-top:12px">العب الماتش</button>';
  }
  h += '</div>';

  if(st.mode==='player'){
    var p = st.p, avg = p.apps ? Math.round(p.rsum/p.apps*10)/10 : 0;
    h += '<div class="card"><h2><span class="dot"></span>مستواك</h2><div class="stats">'+
      '<div class="stat"><b>'+ar(overallOf(p))+'</b><span>التقييم</span></div>'+
      '<div class="stat"><b>'+ar(p.goals)+'</b><span>جون</span></div>'+
      '<div class="stat"><b>'+ar(p.assists)+'</b><span>صناعة</span></div>'+
      '</div><div class="stats" style="margin-top:8px">'+
      '<div class="stat"><b>'+ar(avg)+'</b><span>متوسط الماتش</span></div>'+
      '<div class="stat"><b>'+ar(p.age)+'</b><span>السن</span></div>'+
      '<div class="stat"><b>'+ar(valueM(overallOf(p), p.age))+'</b><span>مليون جنيه</span></div>'+
      '</div>';
    h += '<div class="rating"><span class="tiny">اللياقة</span><div class="bar"><i style="width:'+clamp(p.fit,0,100)+'%"></i></div><span class="tiny">'+ar(p.fit)+'٪</span></div>';
    h += '</div>';
  } else {
    var c = st.c;
    h += '<div class="card"><h2><span class="dot"></span>فريقك</h2><div class="stats">'+
      '<div class="stat"><b>'+ar(squadStrength(c.squad))+'</b><span>قوة التشكيل</span></div>'+
      '<div class="stat"><b>'+ar(c.budget)+'</b><span>ميزانية (مليون)</span></div>'+
      '<div class="stat"><b>'+ar(c.conf)+'٪</b><span>ثقة الإدارة</span></div>'+
      '</div><div class="rating"><span class="tiny">هدف الإدارة</span></div><div class="muted">'+esc(c.target.txt)+'</div>';
    h += '<div class="row" style="margin-top:10px"><button class="btn small" id="toSquad">الفريق</button><button class="btn small" id="toTrans">سوق الانتقالات</button></div>';
    h += '</div>';
  }

  h += '<div class="card"><h2><span class="dot"></span>الجدول · أنت في المركز '+ar(my)+'</h2>'+miniTable(s)+
       '<button class="btn ghost small" id="toTable" style="margin-top:10px;width:100%">الجدول كامل</button></div>';
  h += '<div class="card tight"><div class="row"><button class="btn small" id="toLeagues">الدوريات</button><button class="btn small" id="toLog">السجل</button></div></div>';
  return h;
}
function miniTable(s){
  var h = '<table class="tbl"><tr><th>#</th><th style="text-align:right">الفريق</th><th>لعب</th><th>ف</th><th>خ</th><th>نقاط</th></tr>';
  var rows = s.slice(0,5);
  var mine = null;
  for(var i=0;i<s.length;i++) if(s[i].i===st.club) mine = s[i];
  if(mine && mine.pos>5) rows = rows.concat([mine]);
  for(var j=0;j<rows.length;j++){
    var r = rows[j];
    h += '<tr class="'+(r.i===st.club?'me':'')+'"><td>'+ar(r.pos)+'</td><td class="n">'+esc(clubName(st,r.i))+'</td><td>'+ar(r.p)+'</td><td>'+ar(r.w)+'</td><td>'+ar(r.l)+'</td><td class="pts">'+ar(r.pts)+'</td></tr>';
  }
  h += '</table>';
  return h;
}

/* ---------- الماتش ---------- */
function viewMatch(){
  var l = st.last;
  if(!l) return '<div class="card"><p class="muted">مفيش ماتش.</p></div>';
  var myName = clubName(st, st.club);
  var win = l.hg>l.ag, draw = l.hg===l.ag;
  var h = '<div class="card fade"><div class="matchbox">'+
    '<div class="tiny">الجولة '+ar(l.round)+' · '+ (l.home?'على أرضك':'بره أرضك') +'</div>'+
    '<div class="scoreline"><span class="t">'+esc(myName)+'</span>'+
      '<span class="sc"><b>'+ar(l.hg)+'</b><i>:</i><b>'+ar(l.ag)+'</b></span>'+
      '<span class="t">'+esc(l.oppName)+'</span></div>'+
    '<div style="margin-top:6px"><span class="chip '+(win?'g':(draw?'y':'r'))+'">'+(win?'فوز':(draw?'تعادل':'خسارة'))+'</span></div>'+
    '</div>';
  if(l.kind==='player'){
    if(l.skipped){
      h += '<div class="center" style="margin-top:10px"><span class="chip r">كنت مصاب، الماتش عدى من غيرك</span></div>';
    } else {
      h += '<div class="stats" style="margin-top:12px">'+
        '<div class="stat"><b>'+ar(l.rating)+'</b><span>تقييمك</span></div>'+
        '<div class="stat"><b>'+ar(l.goals)+'</b><span>جون</span></div>'+
        '<div class="stat"><b>'+ar(l.assists)+'</b><span>صناعة</span></div></div>';
    }
  }
  var feed = feedLines(l);
  if(feed.length){
    h += '<ul class="feed">';
    for(var i=0;i<feed.length;i++) h += '<li class="'+feed[i].cls+'"><span class="min">'+ar(feed[i].m)+'</span><span>'+esc(feed[i].t)+'</span></li>';
    h += '</ul>';
  }
  h += '<button class="btn primary" id="after" style="margin-top:12px">'+(isSeasonOver()?'حصيلة الموسم':'كمّل')+'</button>';
  h += '</div>';
  return h;
}
function feedLines(l){
  var out = [], used = {};
  function minute(){ var m, g=0; do { m=ri(1,90); g++; } while(used[m] && g<50); used[m]=1; return m; }
  function oppScorer(){ return pick(FR_F)+' '+pick(FR_L); }
  var sq = (st.mode==='player' ? st.squad : (st.c && st.c.squad)) || [];
  var mates = sq.map(function(x){ return x.n; });
  function mate(){ return mates.length ? pick(mates) : 'زميلك'; }
  var my = clubName(st, st.club);
  var i;
  if(l.kind==='player'){
    for(i=0;i<l.goals;i++) out.push({m:minute(), cls:'goal you', t:pick([
      'جون! '+st.name+' بياخدها على صدره ويحطها في الشبكة.',
      'جون! '+st.name+' بيستلم بين الخطوط ويسددها في الزاوية.',
      'جون! '+st.name+' بيسبق المدافع ويسجل من نص فرصة.',
      'جون! رأسية من '+st.name+' والكرة على يمين الحارس.',
      'جون! '+st.name+' بيسحبها من بره المنطقة وتدخل.'
    ])});
    for(i=0;i<l.assists;i++) out.push({m:minute(), cls:'you', t:pick([
      'صناعة! عرضية '+st.name+' بتوصل لـ'+mate()+' اللي بيحولها جون.',
      'صناعة! '+st.name+' بيمرر في العمق و'+mate()+' بيكملها في الشباك.',
      'صناعة! تمريرة بينية من '+st.name+' و'+mate()+' لوحده قدام المرمى.'
    ])});
    var others = l.hg - l.goals - l.assists;
    for(i=0;i<others;i++) out.push({m:minute(), cls:'goal', t:pick(['جون! '+my+' بيسجل من عرضية '+mate()+'.','جون لـ'+my+'! '+mate()+' بيستغل التشتيت ويسجل.'])});
    for(i=0;i<l.ag;i++) out.push({m:minute(), cls:'goal', t:pick([
      'جون لـ'+l.oppName+'! '+oppScorer()+' بيستغل المساحة ويسجل.',
      'جون لـ'+l.oppName+'! '+oppScorer()+' بيسجل من ضربة ثابتة.',
      'جون لـ'+l.oppName+'! '+oppScorer()+' بيستغل غلطة في التمرير.'
    ])});
    if(l.rating>=8) out.push({m:88, cls:'you', t:'الجمهور بيصفق لـ'+st.name+'، ده أحسن ماتش ليه من فترة.'});
    else if(l.rating>0 && l.rating<5.8) out.push({m:84, cls:'', t:'ماتش صعب لـ'+st.name+'، المدرب بيبص على البدلاء.'});
  } else {
    for(i=0;i<l.hg;i++) out.push({m:minute(), cls:'goal', t:pick(['جون! '+my+' بيسجل براسية من عرضية '+mate()+'.','جون لـ'+my+'! '+mate()+' بيحوّل العرضية براسه.'])});
    for(i=0;i<l.ag;i++) out.push({m:minute(), cls:'goal', t:'جون! '+l.oppName+' بيسجل عن طريق '+oppScorer()+'.'});
    if(l.hg===l.ag && l.hg===0) out.push({m:75, cls:'', t:'ماتش مقفول، فرص قليلة على المرميين.'});
  }
  out.sort(function(a,b){ return a.m-b.m; });
  var tail = l.hg>l.ag ? 'صافرة النهاية، '+my+' ياخد التلات نقاط.' :
             (l.hg<l.ag ? 'صافرة النهاية، خسارة صعبة.' : 'صافرة النهاية، نقطة لكل فريق.');
  out.push({m:90, cls:'', t:tail});
  return out;
}
/* ---------- الجدول ---------- */
function viewTable(){
  var s = standings(st);
  var h = '<div class="card fade"><h2><span class="dot"></span>'+esc(leagueById(st.lg).name)+' · موسم '+ar(st.season)+'</h2>';
  h += '<table class="tbl"><tr><th>#</th><th style="text-align:right">الفريق</th><th>لعب</th><th>ف</th><th>ت</th><th>خ</th><th>+/-</th><th>نقاط</th></tr>';
  for(var i=0;i<s.length;i++){
    var r = s[i];
    var cls = r.i===st.club ? 'me' : (r.pos>s.length-2 ? 'down' : '');
    h += '<tr class="'+cls+'"><td>'+ar(r.pos)+'</td><td class="n">'+esc(clubName(st,r.i))+'</td><td>'+ar(r.p)+'</td><td>'+ar(r.w)+'</td><td>'+ar(r.d)+'</td><td>'+ar(r.l)+'</td><td>'+ar(r.gd)+'</td><td class="pts">'+ar(r.pts)+'</td></tr>';
  }
  h += '</table><div class="note">آخر مركزين بينزلوا للدرجة اللي تحت.</div>';
  h += '<button class="btn ghost" id="back" style="margin-top:10px">رجوع</button></div>';
  return h;
}

/* ---------- نهاية الموسم ---------- */
function viewSeason(){
  var t = tmp.season || {};
  if(!t.tbl){
    t = {pos:myPos(st), avg:st.mode==='player' && st.p.apps ? Math.round(st.p.rsum/st.p.apps*10)/10 : 0,
         champ:clubName(st, standings(st)[0].i)};
    tmp.season = t;
  }
  var h = '<div class="card fade"><h2><span class="dot"></span>حصيلة موسم '+ar(st.season)+'</h2>';
  h += '<div class="center" style="margin:2px 0 10px"><div class="score" style="font-size:34px">'+ar(t.pos)+'</div>'+
       '<div class="muted">مركز '+esc(clubName(st,st.club))+' في الجدول · البطل: '+esc(t.champ)+'</div></div>';

  if(st.mode==='player'){
    var p = st.p;
    h += '<div class="stats">'+
      '<div class="stat"><b>'+ar(p.apps)+'</b><span>ماتش</span></div>'+
      '<div class="stat"><b>'+ar(p.goals)+'</b><span>جون</span></div>'+
      '<div class="stat"><b>'+ar(p.assists)+'</b><span>صناعة</span></div></div>';
    h += '<div class="stats" style="margin-top:8px">'+
      '<div class="stat"><b>'+ar(t.avg)+'</b><span>متوسط التقييم</span></div>'+
      '<div class="stat"><b>'+ar(t.ovrAfter!==undefined?t.ovrAfter:overallOf(p))+'</b><span>تقييمك دلوقتي</span></div>'+
      '<div class="stat"><b>'+ar(p.age)+'</b><span>السن</span></div></div>';
    if(t.ovrBefore!==undefined){
      var d = t.ovrAfter - t.ovrBefore;
      h += '<div class="center" style="margin-top:10px"><span class="delta '+(d>=0?'up':'down')+'">'+(d>=0?'+':'')+ar(d)+' تقييم عن الموسم اللي فات</span></div>';
    }
    h += '<div class="rule"></div><div class="muted">اختار تركيز التدريب في الصيف</div><div class="sel" id="trainSel">';
    var tr = [['sho','تسديد'],['pas','تمرير'],['dri','مهارة'],['def','دفاع'],['phy','بدني']];
    for(var i=0;i<tr.length;i++) h += '<button data-t="'+tr[i][0]+'" class="'+(p.train===tr[i][0]?'on':'')+'">'+tr[i][1]+'</button>';
    h += '</div><div class="tiny" style="margin-top:6px">التركيز بيزوّد +٣ في الصفة دي قبل الموسم الجديد.</div>';
  } else {
    var c = st.c;
    h += '<div class="stats">'+
      '<div class="stat"><b>'+ar(c.rep)+'</b><span>سمعتك</span></div>'+
      '<div class="stat"><b>'+ar(c.conf)+'٪</b><span>ثقة الإدارة</span></div>'+
      '<div class="stat"><b>'+ar(c.budget)+'</b><span>ميزانية (مليون)</span></div></div>';
    h += '<div style="margin-top:10px">'+(t.ok?'<span class="chip g">الهدف اتحقق</span>':'<span class="chip r">الهدف ضاع</span>')+
         ' <span class="tiny">'+esc(c.target.txt)+'</span></div>';
    if(tmp.sacked) h += '<div class="card tight" style="margin-top:10px;background:rgba(255,107,107,.08);border-color:rgba(255,107,107,.3)"><b>الإدارة استغنت عنك.</b><div class="tiny">اختار نادي جديد من العروض اللي تحت.</div></div>';
  }
  h += '</div>';

  var offs = st.offerList || [];
  if(offs.length){
    h += '<div class="card"><h2><span class="dot"></span>'+(st.mode==='player'?'عروض وصلتك':'عروض تدريب')+'</h2>';
    for(var k=0;k<offs.length;k++){
      var o = offs[k];
      h += '<div class="offer'+(k===0?' top':'')+'">'+
        '<div class="oh"><div class="crest" style="background:'+o.color+'">'+esc(initial(o.name))+'</div>'+
        '<b>'+esc(o.name)+'<small>'+esc(o.league)+' · قوة '+ar(o.str)+'</small></b></div>';
      if(st.mode==='player') h += '<div class="tiny">مرتب أسبوعي '+ar(o.wage)+' ألف · قيمة '+ar(o.value)+' مليون</div>';
      h += '<button class="btn small" data-off="'+k+'" style="width:100%;margin-top:8px">'+(st.mode==='player'?'انتقل للنادي ده':'اقبل التدريب')+'</button>';
      h += '</div>';
    }
    h += '</div>';
  } else {
    h += '<div class="card"><p class="muted" style="margin:0">'+(st.mode==='player'?'مفيش عروض المرة دي. كمّل مع ناديك وموسم أحسن هيفتحلك أبواب أكبر.':'مفيش عروض. كمّل مع ناديك.')+'</p></div>';
  }
  if(!tmp.sacked) h += '<button class="btn primary" id="newSeason">ابدأ موسم '+ar(st.season+1)+' مع '+esc(clubName(st,st.club))+'</button>';
  if(st.mode==='coach') h += '<button class="btn ghost" id="toTrans" style="margin-top:8px">سوق الانتقالات قبل الموسم</button>';
  return h;
}

/* ---------- القائمة ---------- */
function viewMenu(){
  var h = '<div class="card fade"><h2><span class="dot"></span>القائمة</h2>';
  h += '<div class="list"><li><span class="nm">الوضع</span><span class="flag">'+(st.mode==='player'?'لاعب':'مدرب')+'</span></li>';
  h += '<li><span class="nm">الموسم</span><span class="flag">'+ar(st.season)+'</span></li>';
  h += '<li><span class="nm">النادي</span><span class="flag">'+esc(clubName(st,st.club))+'</span></li></div>';
  h += '<button class="btn" id="toLeagues" style="margin-top:12px">الدوريات والأندية</button>';
  h += '<button class="btn" id="toLog" style="margin-top:8px">سجل المسيرة</button>';
  h += '<button class="btn ghost" id="toHome" style="margin-top:8px">رجوع</button>';
  h += '<button class="btn ghost" id="reset" style="margin-top:8px;color:#ff9b9b">ابدأ من الأول</button>';
  h += '<div class="note">اللعبة غير رسمية وغير تابعة لأي نادي أو دوري. أسماء الأندية والدوريات مكتوبة كنص عادي فقط، وأسماء اللاعبين كلها متولّدة، ومفيش أي شعارات أو صور.</div>';
  h += '</div>';
  return h;
}

/* ---------- الدوريات ---------- */
function viewLeagues(){
  var h = '<div class="card fade"><h2><span class="dot"></span>الدوريات</h2>';
  for(var i=0;i<LEAGUES.length;i++){
    var lg = LEAGUES[i];
    var me = lg.id===st.lg;
    h += '<div style="margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid rgba(255,255,255,.06)">'+
      '<div style="display:flex;align-items:center;gap:8px"><b style="font-family:CB;font-size:14px;flex:1">'+esc(lg.name)+'</b>'+
      (me?'<span class="chip g">دوريك</span>':'<span class="chip">سمعة '+ar(lg.rep)+'</span>')+'</div>'+
      '<div class="tiny" style="margin-top:4px">'+lg.clubs.map(function(c){ return esc(c[0]); }).join(' · ')+'</div></div>';
  }
  h += '<button class="btn ghost" id="back">رجوع</button></div>';
  return h;
}

/* ---------- السجل ---------- */
function viewLog(){
  var h = '<div class="card fade"><h2><span class="dot"></span>سجل المسيرة</h2><ul class="list">';
  for(var i=st.log.length-1;i>=0;i--){
    var l = st.log[i];
    h += '<li><span class="pos">م'+ar(l.s)+'</span><span class="nm" style="white-space:normal">'+esc(l.t)+'</span></li>';
  }
  h += '</ul><button class="btn ghost" id="back" style="margin-top:12px">رجوع</button></div>';
  return h;
}

/* ---------- فريق المدرب ---------- */
function viewSquad(){
  var c = st.c, sq = c.squad.slice().sort(function(a,b){ return b.r-a.r; });
  var h = '<div class="card fade"><h2><span class="dot"></span>الفريق · '+ar(sq.length)+' لاعب</h2>';
  h += '<div class="stats" style="margin-bottom:10px"><div class="stat"><b>'+ar(squadStrength(c.squad))+'</b><span>قوة التشكيل</span></div>'+
       '<div class="stat"><b>'+ar(c.budget)+'</b><span>ميزانية (مليون)</span></div>'+
       '<div class="stat"><b>'+ar(c.conf)+'٪</b><span>ثقة الإدارة</span></div></div>';
  h += '<ul class="list">';
  for(var i=0;i<sq.length;i++){
    var p = sq[i];
    h += '<li><span class="pos">'+esc(p.p)+'</span><span class="nm">'+esc(p.n)+' <span class="tiny">'+ar(p.a)+' سنة · '+ar(p.v)+' مليون</span></span>'+
         '<span class="rt">'+ar(p.r)+'</span>'+
         '<button class="btn small" data-sell="'+esc(p.n)+'" style="min-height:34px;font-size:11px;padding:0 8px">بيع</button></li>';
  }
  h += '</ul><button class="btn ghost" id="back" style="margin-top:12px">رجوع</button></div>';
  return h;
}

/* ---------- سوق الانتقالات ---------- */
function viewTransfers(){
  var c = st.c, list = st.transferList || [];
  var h = '<div class="card fade"><h2><span class="dot"></span>سوق الانتقالات</h2>';
  h += '<div class="muted" style="margin-bottom:8px">ميزانيتك: '+ar(c.budget)+' مليون · الفريق: '+ar(c.squad.length)+' لاعب</div>';
  if(!list.length) h += '<p class="muted">السوق فاضي دلوقتي. بيتملي في نهاية كل موسم.</p>';
  for(var i=0;i<list.length;i++){
    var p = list[i], can = c.budget >= p.price && c.squad.length < 20;
    h += '<div class="offer"><div class="oh"><div class="crest" style="background:#3ddc97">'+esc(p.n.charAt(0))+'</div>'+
      '<b>'+esc(p.n)+'<small>'+esc(p.p)+' · '+ar(p.a)+' سنة · تقييم '+ar(p.r)+'</small></b></div>'+
      '<div class="tiny">السعر: '+ar(p.price)+' مليون</div>'+
      '<button class="btn small" data-buy="'+i+'" style="width:100%;margin-top:8px"'+(can?'':' disabled')+'>اشتري</button></div>';
  }
  h += '<button class="btn ghost" id="back" style="margin-top:6px">رجوع</button></div>';
  return h;
}

/* ---------- الرسم ---------- */
function render(){
  renderHdr();
  var m = el('main');
  var html;
  if(view==='create' && tmp.create) html = viewCreate();
  else if(view==='start' || !st) html = viewStart();
  else if(view==='home') html = viewHome();
  else if(view==='match') html = viewMatch();
  else if(view==='table') html = viewTable();
  else if(view==='season') html = viewSeason();
  else if(view==='menu') html = viewMenu();
  else if(view==='leagues') html = viewLeagues();
  else if(view==='log') html = viewLog();
  else if(view==='squad') html = viewSquad();
  else if(view==='transfers') html = viewTransfers();
  else html = viewStart();
  m.innerHTML = html;
  bind();
}
function on(id, fn){ var e = el(id); if(e) e.onclick = fn; }

function bind(){
  on('mPlayer', function(){ tmp.create={mode:'player', pos:'مهاجم', club:9, name:''}; go('create'); });
  on('mCoach', function(){ tmp.create={mode:'coach', pos:'', club:9, name:''}; go('create'); });
  on('cont', function(){ st = loadSt(); if(st){ view = st.seasonDone ? 'season' : 'home'; render(); } });
  var ps = el('posSel');
  if(ps) ps.onclick = function(ev){
    var b = ev.target.closest('button'); if(!b) return;
    tmp.create.pos = b.getAttribute('data-p');
    [].forEach.call(ps.querySelectorAll('button'), function(x){ x.classList.toggle('on', x===b); });
  };
  var cs = el('clubSel');
  if(cs) cs.onclick = function(ev){
    var b = ev.target.closest('button'); if(!b) return;
    tmp.create.club = parseInt(b.getAttribute('data-c'),10);
    [].forEach.call(cs.querySelectorAll('button'), function(x){ x.classList.toggle('on', x===b); });
  };
  on('cGo', function(){
    var nm = el('cName') ? el('cName').value : '';
    startCareer(tmp.create.mode, nm, tmp.create.pos, tmp.create.club);
    view = 'home'; render();
  });
  on('play', function(){
    if(st.mode==='player') doPlayMatch(); else doCoachMatch();
    render();
  });
  on('skip', function(){ skipRound(); render(); });
  on('after', function(){
    if(isSeasonOver()) endSeason();
    else view = 'home';
    render();
  });
  on('toEnd', function(){ endSeason(); render(); });
  on('toTable', function(){ go('table'); });
  on('toLeagues', function(){ go('leagues'); });
  on('toLog', function(){ go('log'); });
  on('toSquad', function(){ go('squad'); });
  on('toTrans', function(){ go('transfers'); });
  on('toHome', function(){ go('home'); });
  on('back', function(){ go(st && !st.seasonDone ? 'home' : 'home'); });
  on('newSeason', function(){ tmp.sacked=false; newSeason(); render(); });
  on('reset', function(){
    if(confirm('هتمسح مسيرتك وتبدأ من الأول. متأكد؟')){ wipe(); tmp={}; view='start'; render(); }
  });
  var ment = el('ment');
  if(ment) ment.onclick = function(ev){
    var b = ev.target.closest('button'); if(!b) return;
    st.c.tac.m = b.getAttribute('data-m'); saveSt();
    [].forEach.call(ment.querySelectorAll('button'), function(x){ x.classList.toggle('on', x===b); });
  };
  var trs = el('trainSel');
  if(trs) trs.onclick = function(ev){
    var b = ev.target.closest('button'); if(!b) return;
    st.p.train = b.getAttribute('data-t'); saveSt();
    [].forEach.call(trs.querySelectorAll('button'), function(x){ x.classList.toggle('on', x===b); });
  };
  [].forEach.call(document.querySelectorAll('[data-off]'), function(b){
    b.onclick = function(){
      var o = (st.offerList||[])[parseInt(b.getAttribute('data-off'),10)];
      if(!o) return;
      tmp.sacked = false;
      acceptOffer(o); render();
    };
  });
  [].forEach.call(document.querySelectorAll('[data-buy]'), function(b){
    b.onclick = function(){
      var i = parseInt(b.getAttribute('data-buy'),10), p = (st.transferList||[])[i];
      if(!p) return;
      if(st.c.budget < p.price) return;
      st.c.budget = Math.round((st.c.budget - p.price)*10)/10;
      st.c.squad.push({n:p.n, p:p.p, r:p.r, a:p.a, v:valueM(p.r,p.a)});
      st.transferList.splice(i,1);
      saveSt(); render();
    };
  });
  [].forEach.call(document.querySelectorAll('[data-sell]'), function(b){
    b.onclick = function(){
      var nm = b.getAttribute('data-sell'), idx = -1;
      for(var i=0;i<st.c.squad.length;i++) if(st.c.squad[i].n===nm) { idx=i; break; }
      if(idx<0) return;
      if(st.c.squad.length<=12) { alert('مينفعش تقل عن ١٢ لاعب.'); return; }
      var p = st.c.squad[idx];
      if(!confirm('تبيع '+p.n+' بـ'+ar(Math.round(p.v*0.75))+' مليون؟')) return;
      st.c.budget = Math.round((st.c.budget + p.v*0.75)*10)/10;
      st.c.squad.splice(idx,1);
      saveSt(); render();
    };
  });
}

/* ---------- التشغيل ---------- */
function boot(){
  st = loadSt();
  if(st){
    if(st.seasonDone) view = 'season';
    else view = 'home';
  } else view = 'start';
  render();
  if('serviceWorker' in navigator){
    window.addEventListener('load', function(){ navigator.serviceWorker.register('sw.js').catch(function(){}); });
  }
}
if(typeof document !== 'undefined' && document.getElementById){
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}
if(typeof module !== 'undefined' && module.exports){
  module.exports = {LEAGUES:LEAGUES, makeFixtures:makeFixtures, startCareer:startCareer, doPlayMatch:doPlayMatch, skipRound:skipRound,
    doCoachMatch:doCoachMatch, endSeason:endSeason, newSeason:newSeason, acceptOffer:acceptOffer,
    standings:standings, myPos:myPos, overallOf:overallOf, squadStrength:squadStrength,
    get st(){ return st; }, set st(v){ st=v; }, ar:ar, isSeasonOver:isSeasonOver, nextOpponent:nextOpponent};
}
})();

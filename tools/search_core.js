// Exact copies of the studio's norm / SYN / LEX / qVariants / search (index.html v52), from msg_data-fc35461f.txt.
var AR=/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g;
function norm(s){
  return (s||"").toLowerCase().replace(AR,"")
    .replace(/[\u0660-\u0669]/g,function(c){return String(c.charCodeAt(0)-1632);})
    .replace(/[\u06F0-\u06F9]/g,function(c){return String(c.charCodeAt(0)-1776);})
    .replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه").replace(/ؤ/g,"و").replace(/ئ/g,"ي")
    .replace(/[^\p{L}\p{N}]+/gu," ").trim();
}
var SYN={"تخفيضات":"","تخفيض":"","خصومات":"","خصم":"","عروض":"","عرض":"","اوفر":"","ديال":"","ارخص":"","سيل":"","فلاش":"","اوكازيون":"","اوكازيونات":""};
function buildLex(j){
  var m=Object.create(null);
  if(j&&typeof j==="object"&&!Array.isArray(j)){
    Object.keys(j).forEach(function(k){
      var kk=norm(k);if(!kk)return;
      var arr=j[k];if(!Array.isArray(arr))return;
      var o=m[kk]||(m[kk]=[]);
      arr.forEach(function(v){var vv=norm(v);if(vv&&vv!==kk&&o.indexOf(vv)<0&&o.length<8)o.push(vv);});
    });
    Object.keys(m).forEach(function(k){
      m[k].slice(0,8).forEach(function(v){
        var t=m[v]||(m[v]=[]);
        if(t.indexOf(k)<0&&t.length<8)t.push(k);
      });
    });
  }
  return m;
}
function makeQV(LEX){
  return function qVariants(t){
    var out=[],seen=Object.create(null);
    if(t.length>=5&&t.indexOf("\u0627\u0644")===0){
      var s2=t.slice(2);
      if(s2.length>=4){out.push(s2);seen[s2]=1;}
    }
    if(!seen[t]){out.push(t);seen[t]=1;}
    var syn=LEX&&LEX[t];
    if(!syn&&LEX){syn=(t.indexOf("\u0627\u0644")===0)?LEX[t.slice(2)]:LEX["\u0627\u0644"+t];}
    if(syn){for(var i=0;i<syn.length&&out.length<9;i++){var v=syn[i];if(v&&!seen[v]){seen[v]=1;out.push(v);}}}
    return out;
  };
}
function queryToks(q){
  return norm(q).split(" ").filter(Boolean).map(function(t){return SYN[t]!==undefined?SYN[t]:t;}).filter(Boolean);
}
// reference: scan every row (the "current method" minus the word-index candidate step, which only narrows the set)
function refSearch(q,deals,catName,LEX,opts){
  var qVariants=makeQV(LEX);
  var toks=queryToks(q);
  if(!toks.length)return [];
  var V=toks.map(qVariants);
  var out=[],votes={},vtot=0;
  // candidate step as the app does it: word-substring per variant (union), AND across tokens
  var candOK=null;
  if(opts&&opts.words){
    var sets=V.map(function(vs){var st=new Set();
      deals.forEach(function(d,ix){var ws=opts.words[ix];
        for(var a=0;a<vs.length&&!st.has(ix);a++){for(var b=0;b<ws.length;b++){if(ws[b].indexOf(vs[a])>-1){st.add(ix);break;}}}});
      return st;});
    candOK=sets.reduce(function(a,b){var o=new Set();a.forEach(function(x){if(b.has(x))o.add(x);});return o;});
  }
  deals.forEach(function(d,ix){
    if(candOK&&!candOK.has(ix))return;
    var nm=norm(d.t), cat=norm(catName[d.c]||"");
    var score=0,ok=true,bj=0,bsc=0;
    for(var i=0;i<V.length;i++){
      var vs=V[i],best=-1,bj2=0;
      for(var j=0;j<vs.length;j++){
        var v=vs[j],sc=-1;
        var at=nm.indexOf(v);
        if(at===0)sc=(j>0?3:4.2);
        else if(at>0)sc=(j>0?1.5:2);
        else if(cat.indexOf(v)>-1)sc=(j>0?0.75:1);
        if(sc>best){best=sc;bj2=j;}
      }
      if(best<0){ok=false;break;}
      score+=best;
      if(i===0){bj=bj2;bsc=best;}
    }
    if(ok){
      if(bj>0&&bsc>=1.5){votes[d.c]=(votes[d.c]||0)+1;vtot++;}
      out.push([score+(d.pct/100),d,ix]);
    }
  });
  var qCat=null;
  if(vtot>=5){
    var tn=0;
    for(var cc in votes){if(votes[cc]>tn){tn=votes[cc];qCat=cc;}}
    if(qCat&&tn/vtot<0.6)qCat=null;
  }
  if(qCat)out.forEach(function(x){if(x[1].c===qCat)x[0]+=1.2;});
  out.sort(function(a,b){return b[0]-a[0];});
  return out.map(function(x){return x[2];});
}
// index-based: uses only match (word -> packed row*3+pos) and rows (pct,s,c,p)
function idxSearch(q,MATCH,ROWS,catIds,LEX){
  var qVariants=makeQV(LEX);
  var toks=queryToks(q);
  if(!toks.length)return [];
  var V=toks.map(qVariants);
  var words=Object.keys(MATCH);
  var perTok=[]; // Map row -> {best,bj}
  for(var i=0;i<V.length;i++){
    var vs=V[i], mp=new Map();
    for(var j=0;j<vs.length;j++){
      var v=vs[j];
      for(var w=0;w<words.length;w++){
        var k=words[w], at=k.indexOf(v);
        if(at<0)continue;
        var list=MATCH[k];
        for(var x=0;x<list.length;x++){
          var packed=list[x], row=(packed/3)|0, pos=packed%3, sc;
          if(pos===2)sc=(j>0?0.75:1);
          else if(pos===0&&at===0)sc=(j>0?3:4.2);
          else sc=(j>0?1.5:2);
          var cur=mp.get(row);
          if(!cur||sc>cur[0]){mp.set(row,[sc,j]);}
          else if(sc===cur[0]&&j<cur[1]){/* old code keeps first best j */ }
        }
      }
    }
    perTok.push(mp);
    if(!mp.size)return [];
  }
  var out=[],votes={},vtot=0;
  perTok[0].forEach(function(_,row){
    var score=0,ok=true,bj=0,bsc=0;
    for(var i=0;i<perTok.length;i++){
      var e=perTok[i].get(row);
      if(!e){ok=false;break;}
      score+=e[0];
      if(i===0){bj=e[1];bsc=e[0];}
    }
    if(ok){
      var c=catIds[ROWS[row][2]];
      if(bj>0&&bsc>=1.5){votes[c]=(votes[c]||0)+1;vtot++;}
      out.push([score+(ROWS[row][0]/100),row,c]);
    }
  });
  var qCat=null;
  if(vtot>=5){
    var tn=0;
    for(var cc in votes){if(votes[cc]>tn){tn=votes[cc];qCat=cc;}}
    if(qCat&&tn/vtot<0.6)qCat=null;
  }
  if(qCat)out.forEach(function(x){if(x[2]===qCat)x[0]+=1.2;});
  // stable sort by row order to mimic the original iteration order
  out.sort(function(a,b){return a[1]-b[1];});
  out.sort(function(a,b){return b[0]-a[0];});
  return out.map(function(x){return x[1];});
}
module.exports={norm,buildLex,refSearch,idxSearch,queryToks,makeQV};

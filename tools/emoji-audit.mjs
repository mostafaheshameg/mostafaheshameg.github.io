// عدّاد الإيموجي والأرقام اللاتينية في نص الواجهة + سترنجات الـJS
import fs from 'node:fs';
const BASE='https://mostafaheshameg.github.io/';
const APPS=['adhan','araba','fawateer','mayya','sarkilo','domino','ludo','match','penalty','aqsati','duyun','taqseet','bayt','tawaqqa','gamaeya','qisma','daftar','mouna','wasselha','sihha','zakat','qada','khatma','waraqi','azima','fatteh','english','kitabi','excel','daragat','numoo','sebha'];
const PAGES=(process.argv[2]==='hub')?['apps/','studio/']:['apps/','studio/','quran/',...APPS.map(a=>'apps/'+a+'/')];
const SKIP=new Set(['\u00A9','\u00AE','\u2122','\u2190','\u2192','\u2191','\u2193','\u2194','\u2195','\u2196','\u2197','\u2198','\u2199','\u2039','\u203A','\u2212','\u00B7','\u2022','\u00D7','\u2713','\u2714','\u2715','\u2716','\u2717','\u2718','\u25A0','\u25A1','\u25B2','\u25BC','\u25C6','\u2605','\u2606','\u2609','\u2032','\u2033','\u2044','\u00F7','\u00B1','\u2260','\u2264','\u2265','\u00AB','\u00BB','\u060C','\u061B','\u061F','\u066B','\u066C','\u0610','\u0611','\u0640']);
const EMOJI=/\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu;
const isEmoji=c=>!SKIP.has(c)&&!/[\u2190-\u21FF\u2B00-\u2BFF]/.test(c);
const strip=h=>h.replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ');
const text=h=>strip(h).replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ');
const ctx=(s,i,n=26)=>s.slice(Math.max(0,i-n),i+n).replace(/\s+/g,' ');
const out=[];
for(const p of PAGES){
  let h='';
  try{ const r=await fetch(BASE+p,{cache:'no-store'}); if(!r.ok){out.push({p,err:'HTTP '+r.status});continue;} h=await r.text(); }
  catch(e){ out.push({p,err:String(e).slice(0,40)}); continue; }
  const t=text(h);
  const vis=[...t.matchAll(EMOJI)].map(m=>m[0]).filter(isEmoji);
  const visDigits=(t.match(/[0-9]/g)||[]).length;
  // JS string literals with emoji
  const scripts=[...h.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]).join('\n');
  const jsEmoji=[...scripts.matchAll(EMOJI)].map(m=>m[0]).filter(isEmoji);
  // JS strings containing latin digits inside Arabic context (heuristic: '...' or "..." with arabic + digit)
  const strs=[...scripts.matchAll(/(['"`])((?:\\.|(?!\1)[^\\]){0,120})\1/g)].map(m=>m[2]);
  const digitStr=strs.filter(s=>!/[<>]|style=|class=|function|replace|charCode|\$\{/.test(s)&&/[0-9]/.test(s)&&/[\u0600-\u06FF]/.test(s));
  out.push({p,visEmoji:vis.length,visEmojiEx:vis.slice(0,4),visDigits,jsEmoji:jsEmoji.length,
    jsEmojiEx:[...new Set(jsEmoji)].slice(0,6),digitStrs:digitStr.length,digitEx:digitStr.slice(0,3).map(s=>s.slice(0,60))});
}
const bad=out.filter(r=>!r.err&&(r.visEmoji||r.visDigits||r.jsEmoji||r.digitStrs));
console.log('PAGES',out.length,'WITH-ISSUES',bad.length);
for(const r of out){
  if(r.err){console.log(' !',r.p,r.err);continue;}
  if(!r.visEmoji&&!r.visDigits&&!r.jsEmoji&&!r.digitStrs)continue;
  console.log(`${r.p}  visEmoji=${r.visEmoji} visDigits=${r.visDigits} jsEmoji=${r.jsEmoji} digitStrs=${r.digitStrs}`);
  if(r.visEmojiEx.length) console.log('    emoji:',r.visEmojiEx.join(' '));
  if(r.jsEmojiEx.length) console.log('    js:',r.jsEmojiEx.join(' '));
  if(r.digitEx.length) r.digitEx.forEach(d=>console.log('    str:',d));
}

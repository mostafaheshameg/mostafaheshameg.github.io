// ui-gate.mjs — بوابة الرفع: إيموجي في نص الصفحة + إيموجي في سترنجات JS + أرقام لاتينية
// exit 1 لو فيه أي مخالفة.
// usage:
//   node tools/ui-gate.mjs                 # يفحص الموقع الحقيقي (live)
//   node tools/ui-gate.mjs --local .       # يفحص ملفات الريبو قبل الرفع (اللي بيشغله الـAction)
//   node tools/ui-gate.mjs [--local DIR] [--json out.json] [--only numoo,domino]
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const localIdx = args.indexOf('--local');
const LOCAL = localIdx >= 0 ? (args[localIdx + 1] && !args[localIdx + 1].startsWith('--') ? args[localIdx + 1] : '.') : null;
const jsonIdx = args.indexOf('--json');
const OUT = jsonIdx >= 0 ? args[jsonIdx + 1] : null;
const onlyIdx = args.indexOf('--only');
const ONLY = onlyIdx >= 0 ? new Set(String(args[onlyIdx + 1] || '').split(',').map(s => s.trim()).filter(Boolean)) : null;

const BASE = 'https://mostafaheshameg.github.io/';
const APPS = 'adhan,araba,fawateer,mayya,sarkilo,domino,ludo,match,penalty,aqsati,duyun,taqseet,bayt,tawaqqa,gamaeya,qisma,daftar,mouna,wasselha,sihha,zakat,qada,khatma,waraqi,azima,fatteh,english,kitabi,excel,daragat,numoo,sebha,dawaya,sofra,nono'.split(',');
const PAGES = ['apps/', 'studio/', 'quran/', ...APPS.map(a => 'apps/' + a + '/')];
const SKIP = new Set(['\u00A9', '\u00AE', '\u2122', '\u2212', '\u00B7', '\u2022', '\u00D7', '\u00F7', '\u00B1', '\u2713', '\u2714', '\u2715', '\u2716', '\u2717', '\u2718', '\u2605', '\u2606', '\u25A0', '\u25A1', '\u25B2', '\u25BC', '\u25C6', '\u2032', '\u2033', '\u2260', '\u2264', '\u2265', '\u00AB', '\u00BB', '\u060C', '\u061B', '\u061F']);
const EMOJI = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu;
const keep = c => !SKIP.has(c) && !/[\u2190-\u21FF\u2B00-\u2BFF]/.test(c);
const strip = h => h.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
const label = p => p.replace('apps/', '').replace(/\/$/, '') || 'hub';

function localFile(root, p) {
  // 'apps/' -> index.html في الجذر | 'apps/numoo/' -> apps/numoo/index.html | 'quran/' -> مش في الريبو ده
  if (p === 'apps/') return path.join(root, 'apps', 'index.html');
  return path.join(root, p.replace(/\/$/, ''), 'index.html');
}

const rows = [];
for (const p of PAGES) {
  const name = label(p);
  if (ONLY && !ONLY.has(name)) continue;
  let h = '';
  if (LOCAL) {
    const f = localFile(LOCAL, p);
    if (!fs.existsSync(f)) { rows.push({ p: name, skip: 'NOT-IN-REPO' }); continue; }
    h = fs.readFileSync(f, 'utf8');
  } else {
    try { const r = await fetch(BASE + p, { cache: 'no-store' }); if (!r.ok) { rows.push({ p: name, err: 'HTTP ' + r.status }); continue; } h = await r.text(); }
    catch (e) { rows.push({ p: name, err: 'FETCH' }); continue; }
  }
  const t = strip(h).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
  const htmlEmoji = [...t.matchAll(EMOJI)].map(m => m[0]).filter(keep);
  const latinVis = (t.match(/[0-9]/g) || []).length;
  const scripts = [...h.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).join('\n');
  const jsEmoji = [...scripts.matchAll(EMOJI)].map(m => m[0]).filter(keep);
  const DASH = /[\u2014\u2013]/g;
  const htmlDash = [...t.matchAll(DASH)].length;   // نص الواجهة
  // كل اللي بره الستايل والتعليقات: سترنجات JS + أتريبيوتس زي وصف الميتا
  const htmlNoComments = h.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  const scriptsClean = scripts.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
  const srcDash = [...(htmlNoComments.replace(/<script[\s\S]*?<\/script>/gi, ' ') + ' ' + scriptsClean).matchAll(DASH)].length;
  const jsDash = Math.max(0, srcDash - 0);
  const dashCtx = (t.match(/.{0,25}[\u2014\u2013].{0,25}/g) || []).slice(0, 3);
  rows.push({ p: name, htmlEmoji: htmlEmoji.length, htmlList: [...new Set(htmlEmoji)].slice(0, 12), latinVis, jsEmoji: jsEmoji.length, jsList: [...new Set(jsEmoji)].slice(0, 12), htmlDash, jsDash, dashCtx });
}

const bad = rows.filter(r => !r.err && !r.skip && (r.htmlEmoji || r.jsEmoji || r.latinVis || r.htmlDash || r.jsDash));

// ملفات زيادة ممنوعة في الريبو: نسخ قديمة أو احتياطية أو ملفات محرر
const JUNK = /(^|\/)(\.DS_Store|Thumbs\.db)$|\.(orig|rej|bak|swp|swo|old|save|tmp)$|~$/i;
let junk = [];
if (LOCAL) {
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === '.git' || e.name === 'node_modules') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else { const rel = path.relative(LOCAL, p).replace(/\\/g, '/'); if (JUNK.test(rel)) junk.push(rel); }
    }
  };
  walk(LOCAL);
}
console.log('MODE', LOCAL ? 'local:' + LOCAL : 'live');
console.log('PAGE'.padEnd(12), 'HTML-EMOJI', 'JS-EMOJI', 'LATIN', 'HTML-DASH', 'JS-DASH');
for (const r of rows) {
  if (r.err) { console.log(r.p.padEnd(12), 'ERR', r.err); continue; }
  if (r.skip) { console.log(r.p.padEnd(12), r.skip); continue; }
  console.log(String(r.p).padEnd(12), String(r.htmlEmoji).padStart(10), String(r.jsEmoji).padStart(8), String(r.latinVis).padStart(6), String(r.htmlDash).padStart(9), String(r.jsDash).padStart(7),
    (r.htmlEmoji || r.jsEmoji) ? '  ' + [...new Set([...(r.htmlList || []), ...(r.jsList || [])])].join(' ') : '');
}
if (junk.length) { console.log('\nJUNK FILES:'); for (const j of junk) console.log('  ' + j); }
console.log('\nTOTAL', rows.length, 'BAD', bad.length, 'JUNK', junk.length);
if (OUT) fs.writeFileSync(OUT, JSON.stringify(rows, null, 1));
process.exit((bad.length || junk.length) ? 1 : 0);

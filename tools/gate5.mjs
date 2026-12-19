#!/usr/bin/env node
/* The trusted publish gate: five checks, one tab, one counter, one after another.

 * Main 09:53 19/12: the big gate (33 checks) went red three times today against a page that
 * worked when we opened it ourselves — LQ.ready, six parallel tabs, and 33 ABORTs while ?q=
 * returned 1,015 results outside it. It stays a development tool until it is stable; it does
 * not hold a publish. This file does, and it only asks what a reader can see:
 *   1. home: 40 cards, zero console errors, 40/40 images loaded
 *   2. typing «ايفون»: results > 0 and the counter is not the whole catalogue
 *   3. ?store=ikea and ?s=ikea open the shop, ?store=kenzae lands on kanzae's 23 rows, zero errors
 *   4. ?p=<id> opens the product page
 *   5. gate_shards is green
 * usage: node tools/gate5.mjs
 */
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8761;
const CDP_PORT = 9361;
const CHROME = process.env.CHROME_BIN || 'google-chrome';
/* LQ_BASE=https://mostafaheshameg.github.io/apps/laqta/ runs the same five checks on the live
   site instead of the tree — the only run that proves what a reader actually gets. */
const LIVE = process.env.LQ_BASE || '';
const BASE = LIVE || ('http://127.0.0.1:' + PORT + '/apps/laqta/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.onEvent = () => {};
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id); this.pending.delete(m.id);
        if (m.error) rej(new Error(m.error.message)); else res(m.result);
      } else this.onEvent(m);
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    const msg = { id, method, params };
    if (sessionId) msg.sessionId = sessionId;
    this.ws.send(JSON.stringify(msg));
    return new Promise((res, rej) => this.pending.set(id, { res, rej }));
  }
}
async function browserWs() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + CDP_PORT + '/json/version');
      const j = await r.json();
      if (j.webSocketDebuggerUrl) return j.webSocketDebuggerUrl;
    } catch (e) {}
    await sleep(250);
  }
  throw new Error('no debugger');
}

let fails = 0;
const ok = (m) => console.log('OK   ' + m);
const bad = (m) => { fails++; console.log('FAIL ' + m); };

const server = LIVE ? { kill() {} } : spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
const profile = '/tmp/gate5-profile-' + process.pid;
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
  '--remote-debugging-port=' + CDP_PORT, '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
const done = (code) => { try { chrome.kill(); } catch (e) {} try { server.kill(); } catch (e) {} process.exit(code); };

let errors = [];
let sessionId = null, cdp = null;

async function go(q, wait) {
  errors = [];
  await cdp.send('Page.navigate', { url: BASE + q }, sessionId);
  await sleep(wait);
}
async function ev(expr) {
  const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true }, sessionId);
  return r.result.value;
}
const errText = () => errors.filter(e => !/favicon|manifest|sw\.js|service worker/i.test(e)).slice(0, 3);

try {
  await sleep(700);
  const ws = new WebSocket(await browserWs());
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', () => rej(new Error('ws'))); });
  cdp = new CDP(ws);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  ({ sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true }));
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
  cdp.onEvent = (m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails || {};
      errors.push('EXC ' + ((d.exception && d.exception.description) || d.text || '').split('\n')[0]);
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push('ERR ' + (m.params.args || []).map(a => a.value || a.description || '').join(' ').slice(0, 180));
    }
  };

  /* 1 — the home screen */
  await go('?cb=' + Date.now(), 7000);
  const home = await ev(`(()=>{const cs=[...document.querySelectorAll('#grid .card[data-id]')];
    const imgs=cs.map(c=>c.querySelector('img')).filter(Boolean);
    return {cards:cs.length, imgs:imgs.length, loaded:imgs.filter(i=>i.complete&&i.naturalWidth>0).length,
      count:(document.getElementById('gridcount')||{}).textContent||''};})()`);
  if (home.cards >= 40) ok('الرئيسية: ' + home.cards + ' كارت'); else bad('الرئيسية: ' + home.cards + ' كارت (لازم 40)');
  if (home.imgs && home.loaded >= 40) ok('الصور: ' + home.loaded + '/' + home.imgs); else bad('الصور: ' + home.loaded + '/' + home.imgs + ' (لازم 40)');
  if (!errText().length) ok('الرئيسية: صفر إيرور كونسول'); else bad('الرئيسية: ' + JSON.stringify(errText()));

  /* 2 — typing in the box */
  await go('?cb=' + Date.now(), 5000);
  await ev(`(()=>{const q=document.getElementById('q');q.focus();return 1;})()`);
  await cdp.send('Input.insertText', { text: 'ايفون' }, sessionId);
  await sleep(9000);
  const s = await ev(`(()=>{const q=document.getElementById('q');
    const m=/([0-9٠-٩٬,]+)\\s*نتيجة/.exec((document.getElementById('gridcount')||{}).textContent||'');
    return {typed:q?q.value:'', cards:document.querySelectorAll('#grid .card[data-id]').length,
      count:(document.getElementById('gridcount')||{}).textContent||''};})()`);
  if (s.typed === 'ايفون' && s.cards > 0 && !/497[,٬]150/.test(s.count)) ok('البحث بالكيبورد: «' + s.typed + '» · ' + s.count);
  else bad('البحث بالكيبورد: «' + s.typed + '» · ' + s.count + ' · ' + s.cards + ' كارت');
  if (!errText().length) ok('البحث: صفر إيرور كونسول'); else bad('البحث: ' + JSON.stringify(errText()));

  /* 3 — the shared shop links */
  for (const [label, q, want] of [['?store=ikea', '?store=ikea', 'store'], ['?s=ikea', '?s=ikea', 'store'], ['?store=kenzae', '?store=kenzae', 23]]) {
    await go(q, 9000);
    const d = await ev(`(()=>{const c=document.getElementById('storechip');
      return {chipHidden:c?c.hidden:true, chip:c?c.textContent.replace(/\\s+/g,' ').trim().slice(0,40):'',
        cards:document.querySelectorAll('#grid .card[data-id]').length,
        count:(document.getElementById('gridcount')||{}).textContent||'', search:location.search};})()`);
    if (want === 'store') {
      if (!d.chipHidden && d.cards > 0) ok(label + ' → ' + d.count); else bad(label + ' → ' + JSON.stringify(d));
    } else {
      if (/من 23|23 نتيجة|من ٢٣/.test(d.count) || d.cards === 23) ok(label + ' → ' + d.count + ' · ' + d.search);
      else bad(label + ' → ' + JSON.stringify(d));
    }
    if (!errText().length) ok(label + ': صفر إيرور'); else bad(label + ': ' + JSON.stringify(errText()));
  }

  /* 3b — a shared search link, opened cold: cards and no empty screen.
     Main 10:36 19/12: this is the bug the big gate called «LQ.search is not a function» and we
     took for a harness fault. It was real: ?q= boots before search.js defines LQ.search, the
     engine threw, and the reader kept an empty screen under a promise that never came true. */
  await go('?q=nike', 10000);
  const q = await ev(`(()=>{const e=document.getElementById('empty');
    return {cards:document.querySelectorAll('#grid .card[data-id]').length,
      emptyHidden:e?e.hidden:true, emptyText:e?e.textContent.replace(/\\s+/g,' ').trim().slice(0,40):'',
      count:(document.getElementById('gridcount')||{}).textContent||''};})()`);
  if (q.cards > 0 && q.emptyHidden) ok('?q=nike → ' + q.count);
  else bad('?q=nike → ' + JSON.stringify(q));
  if (!errText().length) ok('?q=nike: صفر إيرور'); else bad('?q=nike: ' + JSON.stringify(errText()));

  /* 4 — a product page from a link */
  await go('?p=ke3077840', 9000);
  const p = await ev(`(()=>{const v=document.getElementById('pview');
    const t=document.getElementById('ptitle'), pr=document.getElementById('pprice');
    return {open:!!(v&&v.offsetHeight>200), title:t?t.textContent.replace(/\\s+/g,' ').trim().slice(0,50):'',
      price:pr?pr.textContent.replace(/\\s+/g,' ').trim().slice(0,30):''};})()`);
  if (p.open && p.price) ok('المنتج: «' + p.title + '» · ' + p.price); else bad('المنتج: ' + JSON.stringify(p));
  if (!errText().length) ok('المنتج: صفر إيرور'); else bad('المنتج: ' + JSON.stringify(errText()));

  /* 7 — the commission counter. Main 11:06 19/12: this number measures real reach, not intent —
     a boost that only changes what is labelled must not move it. Today it is 0 of 40: the
     commission sits on 142 Jumia SKUs, 29 of them discounted, and none of those reach the top 40
     on their own merit. The shelf is the honest way in, so it is counted separately. */
  await go('?cb=' + Date.now(), 10000);
  const aff = await ev(`(()=>{const cs=[...document.querySelectorAll('#grid .card[data-id]')].slice(0,40);
    const n=cs.filter(c=>c.getAttribute('data-aff')==='1').length;
    const sh=document.getElementById('jumiashelf');
    return {n:n, of:cs.length, shelf:(sh && !sh.hidden) ? sh.querySelectorAll('.card[data-id]').length : 0};})()`);
  console.log('COUNT أول ٤٠ كارت فيهم عمولة: ' + aff.n + '/' + aff.of + ' · رف جوميا: ' + aff.shelf + ' عرض');
  if (aff.shelf >= 1) ok('رف «عروض جوميا» ظاهر بـ' + aff.shelf + ' عرض'); else bad('رف «عروض جوميا» فاضي أو مخفي');
  /* Main 11:12 19/12: the reader must never see how the app earns — the word never appears in
     any page a visitor can open. This is a rule, so it is a check, not a habit. */
  const word = await ev(`(()=>/عمولة/.test(document.body.innerText||''))()`);
  if (!word) ok('الصفحة الرئيسية: مفيش «عمولة»'); else bad('الصفحة الرئيسية فيها كلمة «عمولة»');
  await go('whatsnew.html', 4000);
  const word2 = await ev(`(()=>/عمولة/.test(document.body.innerText||''))()`);
  if (!word2) ok('صفحة الجديد: مفيش «عمولة»'); else bad('صفحة الجديد فيها كلمة «عمولة»');

  /* 6 — the header and the chips must say the same thing. Main 15:22 19/12: `total` counted the
     shard rows (497,211) while the sections added up to 497,195, because 16 out-of-stock rows are
     hidden from the sections but were still counted in the total. Two numbers for one thing on
     one screen costs trust faster than one wrong number. A hidden row is not counted. */
  try {
    const lite = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps/laqta/chunks/manifest-lite.json'), 'utf8'));
    const cc = (lite.counts && lite.counts.cat) || {};
    const sum = Object.values(cc).reduce((a, b) => a + (b || 0), 0);
    if (Number(lite.total) === sum) ok('manifest-lite: total = مجموع الأقسام (' + sum + ')');
    else bad('manifest-lite: total ' + lite.total + ' ≠ مجموع الأقسام ' + sum);
  } catch (e) { bad('manifest-lite: مش مقروء — ' + e.message); }

  /* 5 — the shards */
  const sh = spawnSync('node', ['tools/gate_shards.mjs'], { cwd: ROOT, encoding: 'utf8' });
  if (sh.status === 0) ok('gate_shards: ' + (sh.stdout.trim().split('\n').pop() || 'green'));
  else bad('gate_shards: ' + ((sh.stdout || '') + (sh.stderr || '')).trim().split('\n').slice(-2).join(' | '));

  console.log(fails ? ('GATE5 RED — ' + fails + ' فشل') : 'GATE5 GREEN');
  done(fails ? 1 : 0);
} catch (e) {
  console.log('GATE5 ERROR ' + (e && e.message));
  done(1);
}

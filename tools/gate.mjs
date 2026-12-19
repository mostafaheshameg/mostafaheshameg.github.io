#!/usr/bin/env node
/* The publish gate. `node --check` is not a check: a `const` declared inside a block and used
 * after it parses fine and throws at render time, which is how the catalogue went blank on
 * 2026-12-12. So this loads the real page in headless Chrome over the DevTools protocol, reads
 * what the screen actually says, and fails the round on anything broken.
 *
 * Checks, in order:
 *   0. node --check on every JS file the app ships
 *   1. home screen draws cards
 *   2. «ايفون» «لابتوب» «تلفزيون» «موبايل» each draw 40 and state the total
 *   3. «لابتوب 1500» draws none and says why
 *   4. no uncaught exception and no console error on any of them
 *
 * usage: node tools/gate.mjs      → exit 1 with `ABORT: <reason>` lines when a check fails
 */
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8731;
const CDP_PORT = 9333;
const CHROME = process.env.CHROME_BIN || 'google-chrome';
const PAGE_TIMEOUT = Number(process.env.GATE_TIMEOUT || 22000);

const SCENARIOS = [
  { name: 'الرئيسية', q: null, minCards: 20 },
  { name: 'ايفون', q: 'ايفون', minDrawn: 40, needTotal: true, expectQuery: true },
  { name: 'لابتوب', q: 'لابتوب', minDrawn: 40, needTotal: true, expectQuery: true },
  { name: 'تلفزيون', q: 'تلفزيون', minDrawn: 40, needTotal: true, expectQuery: true },
  { name: 'موبايل', q: 'موبايل', minDrawn: 40, needTotal: true, expectQuery: true },
  { name: 'لابتوب 1500', q: 'لابتوب 1500', wantDrawn: 0, needEmpty: true, needAlt: true },
];

const fails = [];
const abort = (r) => fails.push(r);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- step 0: syntax on the scripts the pages actually load ----------
 * Only referenced files: the tree also holds stale hashed artifacts from older builds, and one
 * of those (more.80766cd0.js, Dec 9) has a broken quote that nothing loads. Failing on a file
 * no page asks for would block every round for a reason that cannot reach a reader. */
function syntaxCheck() {
  const seen = new Set();
  const htmls = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!/node_modules|\.git|chunks/.test(p)) walk(p); }
      else if (/\.html$/.test(e.name)) htmls.push(p);
    }
  };
  walk(path.join(ROOT, 'apps'));
  for (const h of htmls) {
    const src = fs.readFileSync(h, 'utf8');
    for (const m of src.matchAll(/(?:src|href)=["']([^"']+\.js)(?:\?[^"']*)?["']/g)) {
      if (/^(https?:)?\/\//.test(m[1])) continue;
      const f = path.resolve(path.dirname(h), m[1]);
      if (fs.existsSync(f)) seen.add(f);
    }
  }
  for (const f of seen) {
    const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
    if (r.status !== 0) {
      const why = ((r.stderr || '').match(/SyntaxError[^\n]{0,80}/) || ['syntax error'])[0];
      abort('syntax in ' + path.relative(ROOT, f) + ' — ' + why);
    }
  }
  return seen.size;
}

/* ---------- tiny DevTools-protocol client over the built-in WebSocket ---------- */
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
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + CDP_PORT + '/json/version');
      const j = await r.json();
      if (j.webSocketDebuggerUrl) return j.webSocketDebuggerUrl;
    } catch (e) {}
    await sleep(250);
  }
  throw new Error('Chrome never opened its debugging port');
}

const READ = `(() => {
  const gc = document.getElementById('gridcount');
  const empty = document.getElementById('empty');
  const emptyVis = !!(empty && (empty.offsetParent !== null || getComputedStyle(empty).display !== 'none') && empty.innerText.trim());
  const ct = gc ? gc.textContent.replace(/\\s+/g,' ').trim() : '';
  const dm = ct.match(/من\\s*([0-9٠-٩٬,]+)/);
  return {
    counter: ct,
    denom: dm ? dm[1] : '',
    cards: document.querySelectorAll('#grid .card:not(.sk)').length,   /* real cards only: a waiting cell is not a result */
    empty: emptyVis ? empty.innerText.replace(/\\s+/g,' ').trim().slice(0,240) : ''
  };
})()`;

/* «عرض المزيد» is where the counter and the list can drift apart: the button went away while
 * the counter still said «معروض ٧٠ من ٩٨٢», so the page told the reader there were 982 results
 * and then refused to show the rest. This reader sees the button and the line together. */
const READ_WALK = `(() => {
  const gc = document.getElementById('gridcount');
  const b = document.getElementById('loadmore');
  const vis = !!(b && b.offsetParent !== null && getComputedStyle(b).display !== 'none');
  return {
    counter: gc ? gc.textContent.replace(/\\s+/g,' ').trim() : '',
    cards: document.querySelectorAll('#grid .card:not(.sk)').length,
    btn: vis,
    sep: !!document.querySelector('#grid .accsep')
  };
})()`;

/* devices first, then what sits under or around them. «تلفزيون» answered with seven TV units
 * and no screen, and «ايفون» with a folio case, because the engine counts any title holding the
 * type word as a device. This reads the top of the grid and the line that splits the blocks. */
const READ_ORDER = `(() => {
  const g = document.getElementById('grid');
  const kids = [...g.children];
  const sep = g.querySelector('.accsep');
  const cards = kids.filter(k => k.classList.contains('card'));
  /* only the cards above the line are the device block: the first accessory after it is the
     line doing its job, not a failure */
  const before = [];
  for (const k of kids) {
    if (k === sep) break;
    if (k.classList.contains('card')) before.push(((k.querySelector('.nm') || k).textContent || '').replace(/\\s+/g,' ').trim().slice(0, 60));
  }
  return {
    cards: cards.length,
    sepAt: sep ? kids.indexOf(sep) : -1,
    first: before.slice(0, 6),
    top: cards.slice(0, 3).map(k => ((k.querySelector('.nm') || k).textContent || '').replace(/\\s+/g,' ').trim().slice(0, 50))
  };
})()`;
const ACCESSORY_TITLE = /(جراب|كفر|ستاند|شاحن|كابل|حامل|وحده|وحدات|ترابيزه|طاوله|رفوف|دولاب|هيدفون|سماعه|باور بانك|protector|kickstand|folio|tv unit|tv stand|charger|cable|holder|stand|case|cover|mount)/i;

function counterNum(t) {
  const ar = '٠١٢٣٤٥٦٧٨٩';
  let d = '';
  for (const ch of t) {
    const i = ar.indexOf(ch);
    if (i >= 0) d += i;
    else if (ch >= '0' && ch <= '9') d += ch;
    else if (/[٬,]/.test(ch)) continue;
    else if (d) break;
  }
  return d ? parseInt(d, 10) : NaN;
}

/* One tab per screen, all six at once: run in sequence they cost 25 seconds, and this has to
 * fit inside a publish round. */
async function openScreen(cdp, sc, errs) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Log.enable', {}, sessionId);
  await cdp.send('Page.enable', {}, sessionId);
  const url = 'http://127.0.0.1:' + PORT + '/apps/laqta/' + (sc.q ? '?q=' + encodeURIComponent(sc.q) : '');
  await cdp.send('Page.navigate', { url }, sessionId);
  return { sc, targetId, sessionId, errs, state: { counter: '', denom: '', cards: 0, empty: '' }, good: null, settledAt: 0, lastText: '', stableSince: 0 };
}

function collect(handle, m) {
  if (m.sessionId !== handle.sessionId) return;
  const errs = handle.errs;
  if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails || {};
    errs.push('exception: ' + ((d.exception && d.exception.description) || d.text || 'unknown').split('\n')[0].slice(0, 140));
  } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    errs.push('console.error: ' + (m.params.args || []).map((a) => a.value || a.description || '').join(' ').slice(0, 140));
  } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && m.params.entry.source === 'javascript') {
    const t = m.params.entry.text || '';
    if (!/CORS policy|Access to XMLHttpRequest|cloudflareinsights|googletagmanager|google-analytics|net::ERR/i.test(t)) errs.push('log: ' + t.slice(0, 140));
  }
}

async function readScreen(cdp, handle, totalRef) {
  try {
    const r = await cdp.send('Runtime.evaluate', { expression: READ, returnByValue: true }, handle.sessionId);
    if (r.result && r.result.value) handle.state = r.result.value;
  } catch (e) {}
  const st = handle.state;
  const hasNum = /[0-9٠-٩]/.test(st.counter);            // «…» while the engine is still loading
  if (hasNum) handle.good = st;
  const denomNum = counterNum(st.denom || '');
  /* a device counter («معروض 40 جهاز») has no denominator by design: it has answered once it
     states a number, and the split is what says so */
  const queryAnswered = !handle.sc.expectQuery || (denomNum && denomNum !== totalRef) || /جهاز/.test(st.counter);
  const need = handle.sc.minDrawn || 0;
  /* the counter animates: a new value lands 800ms after it is queued, and the engine re-reads
     its total at 600/1800/4000ms. Judge only a value that has stopped moving. */
  if (st.counter !== handle.lastText) { handle.lastText = st.counter; handle.stableSince = Date.now(); }
  const steady = handle.stableSince && Date.now() - handle.stableSince > 2000;
  const ready = hasNum && (counterNum(st.counter) >= need || st.empty) && queryAnswered && steady;
  if (ready && !handle.settledAt) handle.settledAt = Date.now();
  return !!(handle.settledAt && Date.now() - handle.settledAt > 900);   // hold still before reading
}

async function orderCheck(cdp) {
  const out = [];
  for (const q of ['ايفون', 'تلفزيون']) {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const errs = [];
    const prev = cdp.onEvent;
    cdp.onEvent = (m) => {
      prev(m);
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.exceptionThrown') errs.push('exception');
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push('console.error');
    };
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/?q=' + encodeURIComponent(q) }, sessionId);
    const read = async () => {
      const r = await cdp.send('Runtime.evaluate', { expression: READ_ORDER, returnByValue: true }, sessionId);
      return (r.result && r.result.value) || { cards: 0, sepAt: -1, first: [] };
    };
    let last = null, still = 0, st = null;
    for (let i = 0; i < 45; i++) {
      await sleep(400);
      st = await read();
      const key = st.cards + '|' + st.sepAt + '|' + st.first.join(',');
      if (key === last) { if (++still >= 3) break; } else { last = key; still = 0; }
    }
    try { await cdp.send('Target.closeTarget', { targetId }); } catch (e) {}
    cdp.onEvent = prev;
    out.push({ q, states: st ? [st] : [], errs });
  }
  return out;
}

async function walkCheck(cdp, opts) {
  opts = opts || {};
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const errs = [];
  const onEv = (m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.exceptionThrown') errs.push('exception: ' + (((m.params.exceptionDetails || {}).exception || {}).description || m.params.exceptionDetails.text || '').split('\n')[0].slice(0, 120));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push('console.error');
  };
  const prev = cdp.onEvent;
  cdp.onEvent = (m) => { prev(m); onEv(m); };
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/?q=' + encodeURIComponent('ايفون') + (opts.brand ? '&brand=' + encodeURIComponent(String(opts.brand).toLowerCase()) : '') }, sessionId);
  const read = async () => {
    const r = await cdp.send('Runtime.evaluate', { expression: READ_WALK, returnByValue: true }, sessionId);
    return (r.result && r.result.value) || { counter: '', cards: 0, btn: false };
  };
  /* a line that has stopped moving for a second is the line the reader sees */
  const settle = async () => {
    let last = null, still = 0;
    for (let i = 0; i < 45; i++) {
      await sleep(400);
      const st = await read();
      const key = st.counter + '|' + st.cards;
      if (key === last) { if (++still >= 3) return st; } else { last = key; still = 0; }
    }
    return read();
  };
  /* a brand filter is the same path as a search, so it is walked the same way: the counter and
     the grid must agree at every step, and the button must not go away while cards are missing */
  /* the brand travels in the link (`?q=&brand=`), which is the path the app reads: clicking the
     chip here toggled it OFF, and the walk then measured the plain query's device split */
  if (opts.brand) await sleep(2500);
  const states = [await settle()];
  let presses = 0;
  for (let k = 0; k < 5; k++) {
    if (!states[states.length - 1].btn) break;
    await cdp.send('Runtime.evaluate', { expression: "document.getElementById('loadmore').click()" }, sessionId);
    presses++;
    states.push(await settle());
  }
  try { await cdp.send('Target.closeTarget', { targetId }); } catch (e) {}
  cdp.onEvent = prev;
  return { states, presses, errs };
}

(async () => {
  if (spawnSync('which', [CHROME]).status !== 0) {
    console.log('ABORT: no headless browser (' + CHROME + ') — the gate cannot run');
    process.exit(1);
  }
  if (typeof WebSocket !== 'function') {
    console.log('ABORT: no WebSocket in this node — the gate cannot read the page');
    process.exit(1);
  }
  /* the catalogue's own arithmetic: the chunks' counts must add up to the total the home page
     prints. They drifted by exactly the rows the adult block removed, and nothing noticed. */
  try {
    const man = JSON.parse(fs.readFileSync(ROOT + '/apps/laqta/chunks/manifest.json', 'utf8'));
    const sum = (man.chunks || []).reduce((a, e) => a + (e.n || 0), 0);
    /* the chunk files are the input and the index is the catalogue: a build refuses rows the
       chunks still carry (duplicates, blocked rows), so the chunks may hold more — never fewer.
       Every number the app prints comes from the index, so it is the index that must add up. */
    if (sum < man.total) abort('الكتالوج: مجموع n في الـchunks = ' + sum + ' أقل من total = ' + man.total);
    else console.log('  الكتالوج: total = ' + man.total + ' · صفوف الملفات ' + sum + ' (فرق ' + (sum - man.total) + ' صف مش في الفهرس)');
    /* the store line, the store pages and the section counters read counts.store: a count left
       behind by an older build showed 84 shops a number the catalogue no longer held, and their
       sum said 350,992 while the chunks held 375,549 rows */
    const stCounts = (man.counts && man.counts.store) || {};
    const stSum = Object.keys(stCounts).reduce((a, k) => a + (Number(stCounts[k]) || 0), 0);
    if (stSum !== man.total) abort('المتاجر: مجموع count = ' + stSum + ' والكتالوج ' + man.total);
    else console.log('  المتاجر: sum(count) = total = ' + stSum + ' · ' + Object.keys(stCounts).length + ' متجر');
  } catch (e) {
    abort('ماقدرتش أقرا المانيفست: ' + (e && e.message));
  }
  /* the link preview is the first thing anyone sees when the site is shared: its numbers have
     to be the counter's numbers, read from the same manifest */
  try {
    const man = JSON.parse(fs.readFileSync(ROOT + '/apps/laqta/chunks/manifest.json', 'utf8'));
    const html = fs.readFileSync(ROOT + '/apps/laqta/index.html', 'utf8');
    const m = /<meta property="og:description" content="([^"]*)"/.exec(html);
    const desc = m ? m[1] : '';
    const total = man.total || 0;
    const nstores = Object.keys((man.counts && man.counts.store) || {}).filter((k) => ((man.counts.store[k]) || 0) > 0).length;
    const nums = (desc.match(/[0-9][0-9,]*/g) || []).map((x) => Number(x.replace(/,/g, '')));
    if (!desc) abort('og:description مش موجود في الصفحة');
    else if (!nums.includes(total)) abort('og:description فيه «' + desc.slice(0, 60) + '» ومجموع الكتالوج ' + total);
    else if (!nums.includes(nstores)) abort('og:description فيه «' + desc.slice(0, 60) + '» وعدد المتاجر ' + nstores);
    else console.log('  og:description: ' + total + ' عرض · ' + nstores + ' متجر (مطابق للمانيفست)');
  } catch (e) { abort('og:description — ' + (e && e.message)); }
  const jsCount = syntaxCheck();
  if (fails.length) {                       // a page whose script does not parse cannot render: stop here
    fails.forEach((f) => console.log('ABORT: ' + f));
    process.exit(1);
  }

  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  const profile = '/tmp/gate-profile-' + process.pid;
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
    '--remote-debugging-port=' + CDP_PORT, '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  let ws;
  try {
    await sleep(600);
    const wsUrl = await browserWs();
    ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', () => rej(new Error('ws failed'))); });
    const cdp = new CDP(ws);
    const handles = [];
    for (const sc of SCENARIOS) handles.push(await openScreen(cdp, sc, []));
    const errsBySession = new Map(handles.map((h) => [h.sessionId, h.errs]));
    cdp.onEvent = (m) => { const h = handles.find((x) => x.sessionId === m.sessionId); if (h) collect(h, m); };

    const home = handles[0];
    const deadline = Date.now() + PAGE_TIMEOUT;
    while (Date.now() < deadline) {
      await sleep(400);
      await Promise.all(handles.map((h) => readScreen(cdp, h, 0)));
      if (home.good && !home.settledAt) home.settledAt = Date.now();   // the home screen has no query total to wait for
      if (handles.every((h) => h.settledAt)) break;
    }
    const totalRef = counterNum((home.good || home.state).denom || '');
    // a query screen is only judged once the home screen has named the catalogue total
    if (totalRef) await Promise.all(handles.slice(1).map((h) => readScreen(cdp, h, totalRef)));

    for (const h of handles) {
      const sc = h.sc;
      const st = h.good || h.state;
      const r = { sc, ...st, drawn: counterNum(st.counter), errs: h.errs, settled: !!h.settledAt };
      console.log('  ' + sc.name + ': ' + (r.counter || '(no counter)') + ' · cards=' + r.cards +
        (r.empty ? ' · «' + r.empty.slice(0, 50) + '»' : '') + (r.errs.length ? ' · ERRORS' : ''));
      if (r.errs.length) abort(sc.name + ' — ' + r.errs[0]);
      if (isNaN(r.drawn)) abort(sc.name + ' shows no result counter');
      if (sc.minCards && r.cards < sc.minCards) abort(sc.name + ' drew ' + r.cards + ' cards, wanted ' + sc.minCards);
      if (sc.minDrawn && !(r.drawn >= sc.minDrawn)) abort(sc.name + ' drew ' + r.drawn + ', wanted at least ' + sc.minDrawn);
      if (sc.wantDrawn !== undefined && r.drawn !== sc.wantDrawn) abort(sc.name + ' drew ' + r.drawn + ', wanted ' + sc.wantDrawn);
      /* a device query says «معروض 40 جهاز»: the denominator is gone on purpose, because adding
         covers to phones is not a count of anything. Everything else still states a total. */
      if (sc.needTotal && !/من|جهاز/.test(r.counter)) abort(sc.name + ' counter has no total: «' + r.counter + '»');
      if (sc.expectQuery) {
        const dn = counterNum(r.denom || '');
        if (!dn && !/جهاز/.test(r.counter)) abort(sc.name + ' states no total for the query: «' + r.counter + '»');
        else if (dn && dn === totalRef) abort(sc.name + ' states the whole catalogue (' + dn + ') as the query total');
      }
      /* the counter and the grid must agree: «معروض 8» over zero cards is the defect this gate
         is here to catch */
      if (r.drawn > 0 && r.cards !== r.drawn && !r.empty) abort(sc.name + ' — counter says ' + r.drawn + ' and the grid holds ' + r.cards);
      if (sc.needEmpty && !/مفيش/.test(r.empty)) abort(sc.name + ' shows no empty message');
      if (sc.needAlt && !/من غير السعر/.test(r.empty)) abort(sc.name + ' names no way out of the price cap');
      if (!r.settled) abort(sc.name + ' never finished rendering');
      try { await cdp.send('Target.closeTarget', { targetId: h.targetId }); } catch (e) {}
    }
    /* the order: devices on top for the two queries that exposed it */
    const ord = await orderCheck(cdp);
    for (const r of ord) {
      if (!r.states.length) { abort(r.q + ' — the order screen never settled'); continue; }
      const st = r.states[r.states.length - 1];
      console.log('  ' + r.q + ' الترتيب: ' + st.cards + ' كارت · الفاصل عند ' + st.sepAt + ' · الأجهزة: ' + JSON.stringify(st.first.slice(0,3)));
      /* the line only exists once the accessory block is on the screen: a sort that keeps the
         covers far down the list is not a failure, an accessory above the line is */
      if (st.sepAt === 0) abort(r.q + ' — the «إكسسوارات وأغطية» line came before any device');
      const bad = st.first.filter(t => ACCESSORY_TITLE.test(t));
      if (bad.length) abort(r.q + ' — an accessory is in the first cards: «' + bad[0] + '»');
      if (r.errs.length) abort(r.q + ' — ' + r.errs[0]);
    }

    /* the walk: five presses on «ايفون», judging the line and the button after every one */
    const w = await walkCheck(cdp);
    const wb = await walkCheck(cdp, { brand: 'Apple' });
    for (const st of wb.states) {
      const m = /معروض\s*([0-9٠-٩٬,]+)/.exec(st.counter);
      const drawn = m ? counterNum(m[1]) : NaN;
      if (!isNaN(drawn) && drawn > 0 && st.cards !== drawn) abort('فلتر الماركة — العدّاد «' + st.counter + '» والكروت ' + st.cards);
      if (!st.btn && !isNaN(drawn) && st.cards < drawn) abort('فلتر الماركة — الزر اختفى وفي كروت ناقصة: «' + st.counter + '» / ' + st.cards);
      /* the number the screen promises, wherever it sits on the line: «القسم فيه 218» is a
         promise of 218 cards, and the button may not leave while 148 of them are missing */
      const nums = (String(st.counter).match(/[0-9٠-٩][0-9٠-٩٬,]*/g) || []).map(counterNum).filter((x) => !isNaN(x));
      const promised = nums.length ? Math.max.apply(null, nums) : NaN;
      if (!st.btn && promised > st.cards && !/الباقي مش/.test(st.counter)) abort('فلتر الماركة — الزر اختفى والعدّاد يوعد بـ' + promised + ' والكروت ' + st.cards + ': «' + st.counter + '»');
      if (/القسم فيه/.test(st.counter)) abort('فلتر الماركة — رجع مسار القسم المنفصل: «' + st.counter + '»');
    }
    console.log('  فلتر الماركة Apple: ' + wb.presses + ' press(es) · ' + wb.states.map((x) => x.cards + (x.btn ? '↗' : '■')).join(' → ') + ' · last «' + wb.states[wb.states.length - 1].counter + '»');
    /* the pictures on the «ايفون» screen: no blocked host, no broken icon */
    /* «عرض المزيد»: six presses on two big queries. GATE_WALK=0 runs the round without this
       check — only for a fix that has to ship before the walk is repaired (a safety fix). */
    /* «جديد النهاردة»: the chip's number and the shelf under it */
    const nd = await newDayCheck(cdp);
    if (nd.want > 0) {
      const a = nd.after || {};
      const m = /معروض\s*([0-9٠-٩٬,]+)\s*من\s*([0-9٠-٩٬,]+)/.exec(a.counter || '');
      const drawn = m ? counterNum(m[1]) : NaN;
      const den = m ? counterNum(m[2]) : NaN;
      console.log('  جديد النهاردة: «' + ((nd.before || {}).label || '') + '» → «' + (a.counter || '(مفيش عدّاد)') + '» · كروت ' + (a.cards || 0));
      if (!a.cards) abort('جديد النهاردة — الشريحة ماافتتحتش ولا كارت');
      if (isNaN(den) || den !== nd.want) abort('جديد النهاردة — العدّاد «' + (a.counter || '') + '» والمقام لازم يكون ' + nd.want);
      if (!isNaN(drawn) && drawn !== a.cards) abort('جديد النهاردة — العدّاد ' + drawn + ' والكروت ' + a.cards);
    } else {
      console.log('  جديد النهاردة: مفيش صفوف جديدة النهاردة — الشريحة مخفية (صح)');
    }
    const nw = await newListCheck(cdp);
    console.log('  جديد في لقطة: ' + nw.shown + ' تحسين معروض من ' + nw.want + ' في الملف · أول بند «' + nw.first + '»');
    console.log('  CLS في الرئيسية: ' + nw.cls + ' · ' + nw.clsN + ' إزاحة');
    if (nw.cls > 0.1) abort('الرئيسية بتهتز — انزياح ' + nw.cls + ' في ' + nw.clsN + ' إزاحة (المساحة المحجوزة مش مطابقة)');
    /* كل صف فوق الشبكة لازم يكون محجوز بارتفاعه النهائي: الصف اللي بيترسم بعد أول رسم بيدفع
       اللي تحته، والانزياح مش بيتقاس على السيرفر المحلي لأن البيانات بتوصل قبل أول رسم.
       المقارنة هنا ثابتة: min-height في CSS مقابل الارتفاع اللي الصف واقف عليه فعلًا. */
    for (const r of (nw.reserves || [])) {
      console.log('  محجوز ' + r.id + ': ' + r.min + 'px محجوز · ' + r.h + 'px مرسوم @' + r.w + 'px');
      if (r.h > r.min + 4) abort('صف ' + r.id + ' بيكبر بعد الرسم: محجوز ' + r.min + 'px ومرسوم ' + r.h + 'px @' + r.w + ' — الرئيسية بتهتز');
    }
    if ((nw.reserves || []).length < 8) abort('فحص الحجز مالقاش الصفوف التمانية فوق الشبكة (' + (nw.reserves || []).length + ')');
    if (nw.dark && nw.dark.ok) {
      console.log('  الوضع الليلي: خلفية ' + nw.dark.body + ' · تباين السعر ' + nw.dark.price + ' · العنوان ' + nw.dark.title);
      if (!(nw.dark.price >= 4.5)) abort('الوضع الليلي — تباين السعر ' + nw.dark.price + ' أقل من 4.5');
      if (!(nw.dark.title >= 4.5)) abort('الوضع الليلي — تباين العنوان ' + nw.dark.title + ' أقل من 4.5');
      const rgb = String(nw.dark.body).match(/[0-9]+/g) || [];
      const lum = (Number(rgb[0]) + Number(rgb[1]) + Number(rgb[2])) / 3;
      if (!(lum < 90)) abort('الوضع الليلي — الخلفية مش غامقة: ' + nw.dark.body);
    } else {
      abort('الوضع الليلي — مقدرتش أقيس التباين على الرئيسية');
    }
    if (nw.want > 0 && nw.shown !== nw.want) abort('جديد في لقطة — العدّاد بيقول ' + nw.shown + ' والملف فيه ' + nw.want);
    if (nw.want > 0 && !nw.dated) abort('جديد في لقطة — بند من غير تاريخ');
    const grows = process.env.GATE_WALK === '0' ? [] : await walkGrowCheck(cdp);
    for (const g of grows) {
      const seq = g.steps.map((x) => x.cards + (x.btn ? '↗' : '■')).join(' → ');
      const last = g.steps[g.steps.length - 1];
      console.log('  عرض المزيد — ' + g.q + ': ' + seq + ' · last «' + last.counter + '»');
      if (last.cards <= g.steps[0].cards) abort('عرض المزيد — ' + g.q + ' مازادش ولا كارت (' + g.steps[0].cards + ')');
      if (!last.btn && g.steps.length < 7) {
        /* the button went away before six presses: either the results really ended, or the walk
           stopped early. Either way the line may not promise more than the grid holds — the
           number that counts is the one after «معروض», not every digit on the line («والباقي
           ٩٤٣ إكسسوار تحت» is a fact, not a promise). */
        const m2 = /معروض\s*([0-9٠-٩][0-9٠-٩٬,]*)/.exec(String(last.counter));
        const drawn2 = m2 ? counterNum(m2[1]) : NaN;
        if (!isNaN(drawn2) && drawn2 > last.cards) abort('عرض المزيد — ' + g.q + ': الزر اختفى عند ' + last.cards + ' والعدّاد بيقول معروض ' + drawn2 + ': «' + last.counter + '»');
        if (/القسم فيه/.test(last.counter) && !last.btn) abort('عرض المزيد — ' + g.q + ': الزر اختفى والعدّاد لسه بيوعد بحجم القسم: «' + last.counter + '»');
      }
    }
    const ic = await imgCheck(cdp);
    console.log('  صور ايفون: ' + ic.cards + ' كارت · ' + ic.loaded + ' صورة ظاهرة · ' + ic.noimg + ' من غير صورة · ' + ic.broken + ' مكسورة');
    if (ic.blocked.length) abort('صورة من متجر بيرفض الـhotlink لسه بتتحمّل: ' + ic.blocked[0]);
    if (ic.broken > 0) abort('صور مكسورة على الشاشة: ' + ic.broken + ' من ' + ic.imgs);
    if (wb.presses < 1) abort('فلتر الماركة — «عرض المزيد» مااشتغلش ولا مرة');
    /* ---------- every card picture is a picture ----------
 * a shop that answers 403 to a hotlinked image (2b.com.eg does) left a broken icon on the card:
 * the fallback existed but nothing swapped the src. The check is mechanical — no image may point
 * at a host known to refuse hotlinks, and after a retry every card is either drawn or in its
 * no-image state, never a broken icon.
 */
/* ---------- changing a check in this file ----------
 * Main 07:15 19/12: a test changed to go green is the easiest way to hide a real bug, so every
 * change to a check here carries two things, in the comment beside it:
 *   1. one line: what the right behaviour is, and why the old check was wrong;
 *   2. proof from the real thing on the live site — a DOM reading or a screenshot — not from
 *      reading the app's source. Code can agree with itself and still not be what ships.
 * A check with no such note is treated as unproven and gets re-examined before it is trusted.
 */

/* ---------- «جديد في لقطة» is a list of things that shipped ----------
 * a numbered improvement list that names something the app does not do is worse than no list:
 * the count on the line, the count in the header and the file itself have to be the same number,
 * and every row carries its own number and date. The same page visit measures the home page's
 * layout shift: the sort row and the price range arrive after the first paint, and the space
 * reserved for them has to match what lands or the page reads as an app that shakes.
 */
/* CHANGED 19/12 07:09 — right behaviour: the «جديد في لقطة» line opens the static page
 * whatsnew.html (Main 22:32 17/12), it does not open a panel inside the home screen. The old
 * check clicked the line and looked for #nview.open with #nbody .nitem rows, a panel that has
 * not existed since 17/12, so it failed on a feature that works.
 * PROOF, live DOM (curl of https://mostafaheshameg.github.io/apps/laqta/whatsnew.html, 19/12):
 *   <p class="sum">آخر 10 تحسين من إجمالي 59 — الأحدث فوق.</p> with 10 <li> rows numbered
 *   59 … 50, each carrying a date («18 ديسمبر»). The file whatsnew.json holds 59 items, so the
 *   page's stated total and the file agree — which is what this check now compares.
 */
async function newListCheck(cdp) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/?cb=' + Date.now() }, sessionId);
  await sleep(200);
  await cdp.send('Runtime.evaluate', { expression: "window.__cls=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries()){if(e.hadRecentInput)continue;window.__cls.push(e.value);}}).observe({type:'layout-shift',buffered:true})}catch(e){};'ok'", returnByValue: true }, sessionId);
  let want = 0;
  try {
    const r = await cdp.send('Runtime.evaluate', { expression: "fetch('whatsnew.json?v=' + Date.now(), {cache:'no-store'}).then(r=>r.json()).then(d=>(d.items||[]).length)", returnByValue: true, awaitPromise: true }, sessionId);
    want = (r.result && r.result.value) || 0;
  } catch (e) {}
  let shown = -1, first = '', dated = true, opened = false;
  for (let i = 0; i < 20; i++) {
    await sleep(500);
    const r = await cdp.send('Runtime.evaluate', { expression: "(()=>{const l=document.getElementById('newline');const b=document.getElementById('newopen');return {line:!!(l&&!l.hidden),txt:b?b.textContent.replace(/\\s+/g,' ').trim():''}})()", returnByValue: true }, sessionId);
    const v = (r.result && r.result.value) || {};
    if (v.line) break;
  }
  const opened1 = await cdp.send('Runtime.evaluate', { expression: "(()=>{const b=document.getElementById('newopen');if(!b)return 0;b.click();return 1})()", returnByValue: true }, sessionId);
  opened = !!(opened1.result && opened1.result.value);
  await sleep(1800);
  /* Main 22:32 17/12: the strip opens the static page whatsnew.html, not a panel inside the
     home screen. The check reads that page: it has to be the page, it has to list rows, and the
     total it states has to be the number of items in whatsnew.json. */
  const rd = await cdp.send('Runtime.evaluate', { expression: "(()=>{const rows=[...document.querySelectorAll('main li')];const sum=(document.querySelector('main .sum')||{}).textContent||'';const h1=(document.querySelector('h1')||{}).textContent||'';return {url:location.pathname,title:h1.replace(/\\s+/g,' ').trim(),rows:rows.length,sum:sum.replace(/\\s+/g,' ').trim(),nums:rows.map(r=>((r.querySelector('.n')||{}).textContent||'').trim()),dates:rows.map(r=>((r.querySelector('i')||{}).textContent||'').trim())}})()", returnByValue: true }, sessionId);
  const d = (rd.result && rd.result.value) || {};
  const total = (() => { const m = /إجمالي\s*([0-9٠-٩٬,]+)/.exec(d.sum || ''); return m ? counterNum(m[1]) : NaN; })();
  shown = isFinite(total) ? total : (d.rows || 0);
  first = (d.sum || '').slice(0, 40);
  dated = (d.dates || []).length > 0 && (d.dates || []).every((x) => x.length > 0);
  if (want > 0 && !opened) abort('جديد في لقطة — سطر «جديد في لقطة» مش موجود على الرئيسية');
  if (want > 0 && !/whatsnew\.html$/.test(String(d.url))) abort('جديد في لقطة — الضغط على السطر مافتحش صفحة whatsnew.html (وصلنا لـ«' + d.url + '»)');
  if (want > 0 && !(d.rows > 0)) abort('جديد في لقطة — الصفحة فتحت ومفيش بند واحد فيها');
  if (want > 0 && !(d.nums || []).every((x) => /[0-9٠-٩]/.test(x))) abort('جديد في لقطة — بند من غير رقم');
  /* الصفوف اللي فوق الشبكة: ارتفاعها المرسوم مايزيدش عن المحجوز في CSS، على الموبايل والشاشة
     الواسعة. القياس بعد ما البيانات تستقر، فالرقم المرسوم هو اللي بيوصل فعلاً. */
  const reserves = [];
  for (const vw of [390, 1280]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: vw, height: 844, deviceScaleFactor: 2, mobile: vw < 700 }, sessionId);
    await sleep(400);
    const rr = await cdp.send('Runtime.evaluate', { expression: "(()=>{const ids=[['#catbar','#catbar'],['#storebar','#storebar'],['.meta-line','meta-line'],['#newline','newline'],['#sortrow','sortrow'],['#bandrow','bandrow'],['#catupd','catupd'],['#newday','newday']];return ids.map(([sel,id])=>{const e=document.querySelector(sel);if(!e)return {id:id,min:-1,h:-1,w:" + vw + "};const cs=getComputedStyle(e);const mh=parseFloat(cs.minHeight)||0;return {id:id,min:Math.round(mh),h:Math.round(e.getBoundingClientRect().height),w:" + vw + "};});})()", returnByValue: true }, sessionId);
    const arr = (rr.result && rr.result.value) || [];
    for (const x of arr) reserves.push(x);
  }
  /* الوضع الليلي: نفس الصفحة، إعداد الجهاز على «غامق»، والنص لازم يفضل مقروء. التباين محسوب
     من الألوان المحسوبة فعلاً (مش من الـCSS)، والحد 4.5:1 لنص عادي زي الأسعار والعناوين. */
  let dark = null;
  try {
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }, sessionId);
    await sleep(500);
    const dr = await cdp.send('Runtime.evaluate', { expression: "(()=>{const L=c=>{const m=c.match(/[0-9.]+/g);if(!m)return null;const [r,g,b]=m.slice(0,3).map(Number).map(v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)});return 0.2126*r+0.7152*g+0.0722*b};const R=(a,b)=>{const l1=L(a),l2=L(b);if(l1==null||l2==null)return null;const hi=Math.max(l1,l2),lo=Math.min(l1,l2);return +(((hi+0.05)/(lo+0.05)).toFixed(2))};const card=document.querySelector('#grid .card');const price=document.querySelector('#grid .price');const title=document.querySelector('#grid .ctitle');if(!card||!price||!title)return {ok:false,why:'مفيش كارت'};const cbg=getComputedStyle(card).backgroundColor;const body=getComputedStyle(document.body).backgroundColor;return {ok:true,body:body,price:R(getComputedStyle(price).color,cbg),title:R(getComputedStyle(title).color,cbg),dark:body.replace(/[^0-9,]/g,'')}})()", returnByValue: true }, sessionId);
    dark = (dr.result && dr.result.value) || null;
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] }, sessionId);
  } catch (e) { dark = null; }
  try { await cdp.send('Target.closeTarget', { targetId }); } catch (e) {}
  return { want, shown, first, dated, cls: d.cls || 0, clsN: d.clsN || 0, reserves, dark };
}

async function imgCheck(cdp) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/?q=' + encodeURIComponent('ايفون') }, sessionId);
  for (let i = 0; i < 30; i++) {
    await sleep(600);
    const r = await cdp.send('Runtime.evaluate', { expression: "document.querySelectorAll('#grid .card:not(.sk)').length", returnByValue: true }, sessionId);
    if ((r.result.value || 0) >= 20) break;
  }
  await cdp.send('Runtime.evaluate', { expression: "(()=>{document.querySelectorAll('#grid img').forEach(i=>{i.loading='eager';});return 1;})()", returnByValue: true }, sessionId);
  await sleep(2000);
  /* a picture is retried on its own twice before it is called broken: forty images from one
     host at once, on a busy checking machine, is not a page defect, and a gate that fails
     wrongly is worse than a gate that takes longer */
  const r = await cdp.send('Runtime.evaluate', { expression: `(async () => {
    const cards = [...document.querySelectorAll('#grid .card:not(.sk)')];
    let imgs = 0, noimg = 0, blocked = [];
    const all = [];
    for (const c of cards) {
      const th = c.querySelector('.thumb');
      if (th && th.classList.contains('noimg')) noimg++;
      const im = c.querySelector('img');
      if (!im) continue;
      imgs++;
      const src = im.getAttribute('data-src') || im.src || '';
      if (/2b\\.com\\.eg/i.test(src)) blocked.push(src.slice(0, 60));
      all.push({ im, src });
    }
    const probe = (u, attempt) => new Promise((res) => {
      const el = new Image();
      let settled = false;
      const done = (ok) => { if (settled) return; settled = true; el.onload = el.onerror = null; res(ok); };
      el.onload = () => done(true);
      el.onerror = () => done(false);
      setTimeout(() => done(false), 4500);
      el.src = u + (u.indexOf('?') > -1 ? '&' : '?') + 'r=' + attempt + Date.now();
    });
    const ok = await Promise.all(all.map(async (x) => {
      if (x.im.complete && x.im.naturalWidth > 0) return true;
      for (let a = 1; a <= 2; a++) { if (await probe(x.src || x.im.src || '', a)) return true; }
      return false;
    }));
    const loaded = ok.filter(Boolean).length;
    return { cards: cards.length, imgs, loaded, broken: ok.length - loaded, noimg, blocked: blocked.slice(0, 3) };
  })()`, returnByValue: true, awaitPromise: true }, sessionId);
  try { await cdp.send('Target.closeTarget', { targetId }); } catch (e) {}
  return (r.result && r.result.value) || { cards: 0, imgs: 0, loaded: 0, broken: 0, noimg: 0, blocked: [] };
}

/* ---------- a section holds its own products ----------
     * the classification was inherited from the shop, so a 43" Samsung TV sat in أجهزة منزلية,
     * an Apple AirTag and Polo jeans in أزياء. Fifty rows from every section are read from the
     * built catalogue: a row whose title carries a strong signal for another section, and none
     * for its own, is a miscategorised row. The rate is the measure; 3% is the ceiling. */
    (function purity() {
      const fs2 = fs, pth = path;
      const UP = ROOT + '/apps/laqta/chunks';
      const man2 = JSON.parse(fs2.readFileSync(UP + '/manifest.json', 'utf8'));
      const STRONG = [
        ['auto', /(seat\s+toledo|spoiler|condenser|bumper|brake|clutch|فلتر\s*(زيت|هوا|هواء)|اكصدام|إكصدام)/i],
        ['phones', /(\btv\b|تلفزيون|تليفزيون|شاشه|شاشة|لابتوب|لاب\s*توب|\bموبايل\b|هاتف|airtag|سماعه|سماعة|راوتر|\brouter\b|ايفون|iphone)/i],
        ['fashion', /(\bjeans?\b|\bshirts?\b|\bdress(es)?\b|\bjackets?\b|بنطلون|قميص|فستان|جاكيت)/i],
      ];
      /* a row is allowed to carry another section's word when its own section has a word too:
         a children's shirt is a shirt, and «Sports T-Shirt» is sportswear */
      const OWN = {
        kids: /(طفل|اطفال|أطفال|بيبي|بيبى|رضاع|baby|kids?|junior|children|toddler|infant|newborn|boy|girl|مدرس)/i,
        sports: /(sport|رياض|جيم|gym|fitness|تمرين|كوره|كورة|yoga|دراج)/i,
        home: /(منزل|منزلي|مطبخ|مروحة|خلاط|غسالة|ثلاجة|unit|furniture|كرسي|سرير|طقم|سجادة)/i,
        beauty: /(عطر|parfum|perfume|مكياج|كريم|serum|shampoo|شامبو|ماسك|سيروم|لوشن)/i,
        grocery: /(كيلو|جم|جرام|زيت|ارز|أرز|سكر|شاي|قهوة|لبن|جبن|مكرونة|معلب)/i,
      };
      const byCat = {};
      for (const c of (man2.chunks || [])) {
        let a;
        try { a = JSON.parse(zlib.brotliDecompressSync(fs2.readFileSync(pth.join(UP, c.f + '.br'))).toString()); } catch (e) { continue; }
        for (const r of a) { if (!r) continue; const k = String(r.c || ''); (byCat[k] = byCat[k] || []).push(String(r.t || '')); }
      }
      let total = 0, bad = 0; const worst = [];
      for (const cat of Object.keys(byCat)) {
        const rows = byCat[cat]; const step = Math.max(1, Math.floor(rows.length / 50));
        let n = 0, b = 0, sample = '';
        for (let i = 0; i < rows.length && n < 50; i += step, n++) {
          const t = rows[i]; total++;
          if (OWN[cat] && OWN[cat].test(t)) continue;
          for (const pair of STRONG) {
            if (pair[0] !== cat && pair[1].test(t)) { bad++; b++; if (!sample) sample = t.slice(0, 40); break; }
          }
        }
        if (b) worst.push(cat + ' ' + b + '/50' + (sample ? ' «' + sample + '»' : ''));
      }
      const rate = total ? (bad / total) * 100 : 0;
      if (rate > 3) abort('التصنيف: ' + rate.toFixed(1) + '% من 550 صف فيهم إشارة قسم تاني · ' + worst.slice(0, 4).join(' · '));
      else console.log('  التصنيف: ' + rate.toFixed(1) + '% إشارة قسم غريب من ' + total + ' صف' + (worst.length ? ' · ' + worst.slice(0, 3).join(' · ') : ''));
    })();

    /* ---------- a garment is not an accessory ----------
     * «Cable-Knit» matched the accessory word «cable» and «Long Sleeve» matched «sleeve», so 798
     * clothing rows were filed as accessories and pushed onto the covers shelf. Fifty titles
     * from أزياء are read from the screen: a knit, sweater, shirt, jeans or tee in the accessory
     * shelf fails the round. */
    (function garmentCheck() {
      const GARMENT = /(knit|sweater|jumper|cardigan|shirt|t-?shirt|tee|jeans|trouser|pants|dress|skirt|jacket|coat|hoodie|sweatshirt|blouse|polo|بنطلون|قميص|تيشيرت|فستان|جاكيت|بلوفر)/i;
      return (async () => {
        const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
        const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
        await cdp.send('Runtime.enable', {}, sessionId);
        await cdp.send('Page.enable', {}, sessionId);
        await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/?cat=fashion' }, sessionId);
        await sleep(12000);
        const r = await cdp.send('Runtime.evaluate', { expression: "(()=>[...document.querySelectorAll('#accgrid .ctitle')].slice(0,50).map(e=>e.textContent.trim()))()", returnByValue: true }, sessionId);
        const shelf = (r.result && r.result.value) || [];
        try { await cdp.send('Target.closeTarget', { targetId }); } catch (e) {}
        const bad = shelf.filter((t) => GARMENT.test(t));
        if (bad.length) abort('أزياء — ' + bad.length + ' قطعة ملابس في رف الإكسسوارات: «' + bad[0] + '»');
        console.log('  أزياء: ' + shelf.length + ' إكسسوار على الرف · صفر ملابس');
      })();
    })();

    /* the section bar inside the results */
    const ss = await sectionSwitchCheck(cdp);
    if (ss.first.pills < 2) abort('شريط الأقسام مش ظاهر في نتائج البحث');
    if (/القسم فيه/.test(ss.empty.counter) && ss.empty.cards === 0) abort('تبديل القسم — العدّاد بيوعد بقسم تاني: «' + ss.empty.counter + '» على صفر كارت');
    if (ss.empty.cards === 0 && !/مفيش/.test(ss.empty.counter)) abort('تبديل القسم — صفر كارت من غير سبب مكتوب: «' + ss.empty.counter + '»');
    if (ss.back.cards > 0) {
      const m = /معروض\s*([0-9٠-٩٬,]+)/.exec(ss.back.counter);
      const n = m ? counterNum(m[1]) : NaN;
      if (!isNaN(n) && n !== ss.back.cards) abort('تبديل القسم — العدّاد «' + ss.back.counter + '» والكروت ' + ss.back.cards);
    }
    console.log('  شريط الأقسام في البحث: ' + ss.first.pills + ' قسم · «' + ss.empty.counter + '» · «' + ss.back.counter + '»');

    /* a page that jumps under the reader's finger reads as broken, whatever the cards say */
    const cls = await clsCheck(cdp);
    if (cls.sum >= 0.1) abort('CLS في نتايج البحث ' + cls.sum + ' (الحد 0.1) · ' + cls.n + ' إزاحة');
    else console.log('  CLS في نتايج البحث: ' + cls.sum + ' · ' + cls.n + ' إزاحة');

    /* the children's section, read from the screen the reader taps */
const KID_ELECTRONICS = /(شاشه|شاشة|تلفزيون|تليفزيون|لابتوب|لاب توب|لابتب|موبايل|هاتف|تابلت|كاميرا|بلايستيشن|بلاي ستيشن|monitor|television|\btv\b|laptop|notebook|smartphone|tablet|camera|playstation|keyboard|كيبورد|لوحة مفاتيح)/i;
const KID_ADULT = /(رجالي|رجالى|نسائي|نسائى|حريمي|حريمى|men'?s|women'?s|ladies)/i;
    const kidTitles = await kidsCheck(cdp);
    const kidBad = kidTitles.filter((t) => KID_ELECTRONICS.test(t) || KID_ADULT.test(t));
    if (kidTitles.length < 100) abort('أطفال — القسم رجّع ' + kidTitles.length + ' عنوان بس (المطلوب 100)');
    if (kidBad.length) abort('أطفال — ' + kidBad.length + ' من ' + kidTitles.length + ' منتج مش بتاع أطفال: «' + kidBad[0] + '»');
    /* an explicit adult marker never belongs in the children's section, whatever the shop is */
    /* Main 11:54: «kids & adults» and «Age 18 Month» are not adult markers, and a LEGO/Technic/Icons/
       Botanicals set marked 18+ is a building toy with no hobby section to live in — it stays in أطفال. */
    const KID_ADULT_ONLY = /(\badults?\b|for\s+adults?|ages?\s*1[89]|18\s*\+|للبالغين|للبالغ|للكبار)/i;
    const KID_ADULT_STRIP = /(kids?\s*(&|and|\/|,)\s*adults?|adults?\s*(&|and)\s*kids?|age\s*18\s*month|للصغار\s*والكبار|للكبار\s*والصغار)/ig;
    const KID_BUILDING_TOY = /(lego|technic|icons|botanicals)/i;
    const kidAdult = kidTitles.filter((t) => !KID_BUILDING_TOY.test(t) && KID_ADULT_ONLY.test(t.replace(KID_ADULT_STRIP, ' ')));
    if (kidAdult.length) abort('أطفال — ' + kidAdult.length + ' منتج فيه إشارة بالغين: «' + kidAdult[0] + '»');
    console.log('  أطفال: ' + kidTitles.length + ' عنوان اتقروا · ' + kidBad.length + ' غريب');


/* ---------- «جديد النهاردة» ----------
 * the chip states how many rows the pipeline first saw today, and the shelf it opens has to hold
 * them: a chip promising 289 over a grid of nine cards is the defect this check exists for. The
 * number is read from the same file the page reads. On a day with no new rows the chip must be
 * hidden — a chip that opens an empty shelf is worse than no chip.
 */
async function newDayCheck(cdp) {
  let want = 0;
  try { want = (JSON.parse(fs.readFileSync(ROOT + '/apps/laqta/chunks/new.json', 'utf8')).n) || 0; } catch (e) { want = 0; }
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/?cb=' + Date.now() }, sessionId);
  const READ_ND = `(() => {
    const w = document.getElementById('newday'), b = document.getElementById('newdaybtn');
    const gc = document.getElementById('gridcount');
    return { hidden: !w || w.hidden || !w.offsetParent, label: b ? b.textContent.replace(/\\s+/g,' ').trim() : '',
             counter: gc ? gc.textContent.replace(/\\s+/g,' ').trim() : '',
             cards: document.querySelectorAll('#grid .card:not(.sk)').length };
  })()`;
  let before = null;
  for (let i = 0; i < 18; i++) {
    await sleep(300);
    const r = await cdp.send('Runtime.evaluate', { expression: READ_ND, returnByValue: true }, sessionId);
    before = (r.result && r.result.value) || before;
    if (before && before.cards >= 20) break;
  }
  if (want > 0 && before && before.hidden) abort('جديد النهاردة — الشريحة مخفية و new.json فيه ' + want + ' صف');
  if (want === 0 && before && !before.hidden) abort('جديد النهاردة — الشريحة ظاهرة و new.json فاضي');
  if (want > 0 && before && counterNum(before.label.replace(/[^0-9٠-٩,٬]/g, '')) !== want) abort('جديد النهاردة — الشريحة بتقول «' + before.label + '» والملف ' + want);
  if (!want) { try { await cdp.send('Target.closeTarget', { targetId }); } catch (e) {} return { want, before, after: null }; }
  await cdp.send('Runtime.evaluate', { expression: "(()=>{const b=document.getElementById('newdaybtn');if(b)b.click();return 1;})()", returnByValue: true }, sessionId);
  let after = null;
  for (let i = 0; i < 18; i++) {
    await sleep(300);
    const r = await cdp.send('Runtime.evaluate', { expression: READ_ND, returnByValue: true }, sessionId);
    after = (r.result && r.result.value) || after;
    if (after && after.cards > 0 && /جديد النهاردة/.test(after.counter)) break;
  }
  try { await cdp.send('Target.closeTarget', { targetId }); } catch (e) {}
  return { want, before, after };
}

/* ---------- «عرض المزيد» keeps going on a big query ----------
 * «ايفون» offered 70 cards of 1,013 and «سامسونج» 48 of 5,224, then the button vanished: the
 * reader pressed it and found nothing, which reads as an app with nothing left. Six presses on
 * two big queries, and the grid has to grow every time; a button that disappears while results
 * remain is a failed round.
 */
async function walkGrowCheck(cdp) {
  const runs = [];
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Page.enable', {}, sessionId);
  for (const q of ['ايفون', 'سامسونج']) {
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/?q=' + encodeURIComponent(q) }, sessionId);
    const READ = `(() => {
      const gc = document.getElementById('gridcount');
      const b = document.getElementById('loadmore');
      return { counter: gc ? gc.textContent.replace(/\\s+/g,' ').trim() : '',
               cards: document.querySelectorAll('#grid .card:not(.sk)').length,
               btn: !!(b && b.offsetParent !== null),
               chips: [...document.querySelectorAll('#catbar .pill')].map(e => (e.getAttribute('data-cat') || '') + ':' + (((e.querySelector('.n') || {}).textContent || '').replace(/[^0-9]/g, ''))).join(',') };
    })()`;
    let st = null;
    for (let i = 0; i < 24; i++) {
      await sleep(300);
      const r = await cdp.send('Runtime.evaluate', { expression: READ, returnByValue: true }, sessionId);
      st = (r.result && r.result.value) || st;
      if (st && st.cards >= 20) break;
    }
    const steps = [st];
    for (let press = 0; press < 6; press++) {
      const cur = steps[steps.length - 1];
      if (!cur || !cur.btn) { runs.push({ q, steps, stopped: true }); break; }
      await cdp.send('Runtime.evaluate', { expression: "(()=>{const b=document.getElementById('loadmore');if(b&&b.offsetParent!==null)b.click();return 1;})()", returnByValue: true }, sessionId);
      await sleep(800);
      const r = await cdp.send('Runtime.evaluate', { expression: READ, returnByValue: true }, sessionId);
      steps.push((r.result && r.result.value) || cur);
    }
    /* the counter holds a number for a moment before it prints it: a read taken the instant the
       button goes away catches the line from before the last press. Let it settle, then judge */
    if (!steps[steps.length - 1].btn) {
      await sleep(1600);
      const r = await cdp.send('Runtime.evaluate', { expression: READ, returnByValue: true }, sessionId);
      const fin = (r.result && r.result.value) || steps[steps.length - 1];
      if (fin.cards >= steps[steps.length - 1].cards) steps[steps.length - 1] = fin;
    }
    /* the section chips answer for the whole answer, never for the cards that happen to be
       drawn: the last «عرض المزيد» used to repaint the bar from the grid and drop it to «70»
       and zeros while the counter still said 48 */
    /* a chip may lose its number on purpose — a search shows a section's name alone until that
       section's rows are in memory and the number is the one the grid will draw (Main 09:26).
       What may never happen is a number that was shown and then changed, or fell to zero, while
       the reader was pressing «عرض المزيد». */
    if (steps.length > 1) {
      const parse = (v) => {
        const m = {};
        String(v || '').split(',').forEach((kv) => { const [k, n] = kv.split(':'); if (k) m[k.trim()] = (n || '').trim(); });
        return m;
      };
      const a = parse(steps[1].chips), b = parse(steps[steps.length - 1].chips);
      for (const k in b) {
        if (!b[k]) continue;                       /* hidden now: allowed */
        if (a[k] && a[k] !== b[k]) abort('عرض المزيد — ' + q + ': رقم شريحة «' + k + '» اتغير من ' + a[k] + ' لـ' + b[k]);
        if (b[k] === '0' || b[k] === '٠') abort('عرض المزيد — ' + q + ': رقم شريحة «' + k + '» نزل لصفر');
      }
    }
    runs.push({ q, steps, stopped: !steps[steps.length - 1].btn });
  }
  try { await cdp.send('Target.closeTarget', { targetId }); } catch (e) {}
  return runs;
}

/* ---------- a section is a filter inside the results, not a trip home ----------
 * tapping «أزياء» under a search printed «معروض 0 جهاز · القسم فيه 989» over an empty grid: the
 * number belonged to the section the reader had left. The bar is the reader's filter, so it has
 * to answer for the section it is on. */
async function sectionSwitchCheck(cdp) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/?q=' + encodeURIComponent('ايفون') }, sessionId);
  await sleep(13000);
  const read = async () => {
    const r = await cdp.send('Runtime.evaluate', { expression: "(()=>{const g=document.getElementById('gridcount');const cb=document.getElementById('catbar');const mw=document.getElementById('morewrap');return {counter:(g?g.textContent:'').replace(/\\s+/g,' ').trim(),cards:document.querySelectorAll('#grid .card:not(.sk)').length,pills:cb?cb.children.length:0,on:cb&&cb.querySelector('.pill.on')?cb.querySelector('.pill.on').textContent.trim():'',btn:!!(mw&&!mw.hidden)};})()", returnByValue: true }, sessionId);
    return (r.result && r.result.value) || { counter: '', cards: 0, pills: 0, on: '', btn: false };
  };
  const click = async (re) => cdp.send('Runtime.evaluate', { expression: "(()=>{const b=[...document.getElementById('catbar').children].find(x=>" + re + ".test(x.textContent));if(!b)return false;b.click();return true;})()", returnByValue: true }, sessionId);
  const first = await read();
  /* the chips speak for the search: a section with nothing in it shows zero and is dimmed,
     and a chip that claims results must have some when it is tapped */
  const chips = await cdp.send('Runtime.evaluate', { expression: "(()=>[...document.getElementById('catbar').children].map(e=>{const raw=(e.querySelector('.n')||{}).textContent||'';return {t:e.textContent.trim(),shown:/[0-9]/.test(raw),n:parseInt(raw.replace(/[^0-9]/g,''),10)||0,op:+(e.style.opacity||1)}}))()", returnByValue: true }, sessionId);
  const chipList = (chips.result && chips.result.value) || [];
  /* the bar answers for the answer on screen: «الكل» first, then the section that found the most.
     «سامسونج» used to put إلكترونيات 4,909 after a section with 8 products. */
  if (chipList.length > 2) {
    if (!/^الكل/.test(chipList[0].t)) abort('شرايح الأقسام — «الكل» مش الأول: «' + chipList[0].t + '»');
    const numbered = chipList.filter((c) => c.shown);
    for (let i = 1; i < numbered.length; i++)
      if (numbered[i].n > numbered[i - 1].n)
        abort('شرايح الأقسام — الترتيب مش بالأكثر نتايج: «' + numbered[i].t + '» بعد «' + numbered[i - 1].t + '»');
  }
  const catSizes = await cdp.send('Runtime.evaluate', { expression: "(()=>{const m=window.DATA&&DATA.catCounts?DATA.catCounts:{};let s=0;for(const k in m)s+=m[k];return s;})()", returnByValue: true }, sessionId);
  const catalogue = (catSizes.result && catSizes.result.value) || 0;
  const claimed = chipList.filter((c) => c.shown && c.n > 0);
  /* a fresh search may carry no numbers at all: a section's number is written only once that
     section's rows are in memory and the number is the one the grid will draw (Main 09:26). What
     must never happen is a number that contradicts the grid, or a bar where some chips claim a
     count and others quietly do not. */
  const hiddenAll = chipList.every((c) => !c.shown);
  if (!claimed.length && !hiddenAll)
    abort('شرايح الأقسام — أرقام مختلطة: شرائح برقم وشرائح من غير');
  if (catalogue > 0 && claimed.length === chipList.length && chipList.every((c) => c.n >= catalogue))
    abort('شرايح الأقسام — الأرقام دي مقاس الكتالوج مش نتايج البحث');
  const zeroChip = chipList.find((c) => c.shown && c.n === 0);
  if (zeroChip && zeroChip.op >= 1) abort('شرايح الأقسام — شريحة صفر مش مبهتة: «' + zeroChip.t + '»');
  console.log('  شرايح البحث: ' + claimed.map((c) => c.t).slice(0, 4).join(' · '));
  await click('/أزياء/');
  await sleep(5500);
  const empty = await read();
  /* the number the reader sees on the chip they just tapped is the number of cards the grid drew:
     «أجهزة منزلية 118» over thirty cards was the whole complaint (Main 08:01 -> 09:26) */
  const tapped = await cdp.send('Runtime.evaluate', { expression: "(()=>{const on=document.getElementById('catbar').querySelector('.pill.on');if(!on)return null;const raw=(on.querySelector('.n')||{}).textContent||'';return {shown:/[0-9]/.test(raw),n:parseInt(raw.replace(/[^0-9]/g,''),10)||0};})()", returnByValue: true }, sessionId);
  const tc = (tapped.result && tapped.result.value) || null;
  /* Main 16/12 07:44: a section slice may stop short of its chip only when the line names both
     numbers («معروض 31 من 118 في المنزل») and the rest is reachable — the button or the
     accessories shelf. A chip number the screen never explains is the defect the manager saw. */
  if (tc && tc.shown && empty.cards > 0 && tc.n !== empty.cards) {
    const both = /معروض\s*[0-9٠-٩٬,]+\s*من\s*([0-9٠-٩٬,]+)/.exec(empty.counter || '');
    const named = both ? counterNum(both[1]) : NaN;
    const reach = /والباقي إكسسوارات/.test(empty.counter || '') || empty.btn;
    if (!both || named !== tc.n || !reach)
      abort('شريحة القسم مش قد الكروت: الشريحة ' + tc.n + ' والكروت ' + empty.cards
        + ' · العدّاد «' + (empty.counter || '') + '» · الزر ' + (empty.btn ? 'ظاهر' : 'مخفي'));
    console.log('  شريحة القسم: الشريحة ' + tc.n + ' والكروت ' + empty.cards + ' · «' + empty.counter + '»');
  }
  await click('/إلكترونيات/');
  await sleep(6500);
  const back = await read();
  try { await cdp.send('Target.closeTarget', { targetId }); } catch (e) {}
  return { first, empty, back };
}

/* ---------- the page may not jump while the reader types ----------
 * CLS on a search was 0.737: the store strip's reserved height collapsed the moment the query
 * started and dragged the counter and the sections with it. The measure is the same one the
 * browser reports (layout-shift without recent input), taken on a real search. */
async function clsCheck(cdp) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/?cb=' + Date.now() }, sessionId);
  /* the catalogue now comes from the CDN: the measure is the search, not the first paint of a
     page that is still pulling its index */
  await sleep(11000);
  await cdp.send('Runtime.evaluate', { expression: "window.__cls=[];window.__po=new PerformanceObserver(l=>{for(const e of l.getEntries()){if(e.hadRecentInput)continue;window.__cls.push(e.value);}});window.__po.observe({type:'layout-shift',buffered:false});'ok'", returnByValue: true }, sessionId);
  await cdp.send('Runtime.evaluate', { expression: "(()=>{const q=document.getElementById('q');q.focus();q.value='ايفون';q.dispatchEvent(new Event('input',{bubbles:true}));return 1;})()", returnByValue: true }, sessionId);
  await sleep(9000);
  const r = await cdp.send('Runtime.evaluate', { expression: "(()=>{const s=window.__cls||[];return {sum:+s.reduce((a,b)=>a+b,0).toFixed(3),n:s.length};})()", returnByValue: true }, sessionId);
  try { await cdp.send('Target.closeTarget', { targetId }); } catch (e) {}
  return (r.result && r.result.value) || { sum: 0, n: 0 };
}

/* ---------- kids is a children's section, not a copy of a shop's filing ----------
 * «أطفال» held a 34-inch gaming monitor, a Lenovo Legion keyboard and a men's jacket because
 * the section inherited the shop's own category. Fifty random titles are read from the section
 * itself: one electronic device or one adult garment in them fails the round. */
async function kidsCheck(cdp) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/?cat=kids' }, sessionId);
  let titles = [];
  for (let i = 0; i < 14; i++) {
    await sleep(500);
    const r = await cdp.send('Runtime.evaluate', { expression: "(()=>[...document.querySelectorAll('#grid .card:not(.sk) .ctitle')].slice(0,100).map(e=>e.textContent.trim()))()", returnByValue: true }, sessionId);
    const t = (r.result && r.result.value) || [];
    if (t.length < 100) await cdp.send('Runtime.evaluate', { expression: "(()=>{const b=document.getElementById('loadmore');if(b&&b.offsetParent!==null)b.click();return 1;})()", returnByValue: true }, sessionId);
    if (t.length >= 20 && t.join('|') === titles.join('|') && t.length >= 100) { titles = t; break; }
    titles = t;
  }
  try { await cdp.send('Target.closeTarget', { targetId }); } catch (e) {}
  return titles;
}

    /* the brand's own count is 218: a walk that stops at 70 is the defect this check exists for */
    const wbLast = wb.states[wb.states.length - 1];
    if (!(wbLast.cards >= 200)) abort('فلتر الماركة — الوقفة عند ' + wbLast.cards + ' كارت من 218: «' + wbLast.counter + '»');
    if (wbLast.btn) abort('فلتر الماركة — الزر لسه ظاهر بعد آخر صف: «' + wbLast.counter + '»');
    if (w.errs.length) abort('ايفون عرض المزيد — ' + w.errs[0]);
    if (!w.states.length) abort('ايفون عرض المزيد — the page never settled');
    const last = w.states[w.states.length - 1];
    if (!(last.cards >= 40)) abort('ايفون عرض المزيد drew ' + last.cards + ' cards');
    /* devices first, then the covers: the line that says so has to be on the screen by the
       time the accessory block is in */
    /* accessories are their own shelf under the results, never a block inside the grid */
    if (last.sep) abort('ايفون عرض المزيد — the accessory block is back inside the results grid');
    if (w.presses < 1) abort('ايفون عرض المزيد — «عرض المزيد» never appeared');
    for (const st of w.states) {
      const den = /من\s*([0-9٠-٩٬,]+)/.exec(st.counter);
      const denN = den ? counterNum(den[1]) : NaN;
      /* the one state the reader must never see: the button gone while the line still
         claims results that are not on the screen */
      /* a line that names a bigger total than the grid holds must either keep the button or say
         why the rest is not there («الباقي مش نتايج مطابقة») */
      if (!st.btn && denN && denN > st.cards && !/الباقي مش/.test(st.counter)) abort('ايفون عرض المزيد — button gone while the line says «' + st.counter + '» over ' + st.cards + ' cards');
      if (st.btn && denN && denN < st.cards) abort('ايفون عرض المزيد — line says «' + st.counter + '» with ' + st.cards + ' cards');
    }
    console.log('  ايفون عرض المزيد: ' + w.presses + ' press(es) · ' + w.states.map((x) => x.cards + (x.btn ? '↗' : '■')).join(' → ') + ' · last «' + last.counter + '»');
    /* «أقوى عرض في كل متجر»: a block that renders nothing is the failure this gate missed once,
       because the throw was caught and never logged. It must hold cards on the home screen and
       stay inside the section the reader is in. */
    const stripRead = async (cdp, sess) => (await cdp.send('Runtime.evaluate', { expression: `(() => {
      const sg = document.getElementById('sttopgrid');
      const cnt = document.getElementById('sttopcount');
      const sec = document.getElementById('sttop');
      const cats = document.getElementById('sttopcats');
      return { cards: sg ? sg.children.length : -1, count: cnt ? cnt.textContent.replace(/\\s+/g,' ').trim() : '',
               hidden: sec ? sec.hidden : null, catsHidden: cats ? cats.hidden : null };
    })()`, returnByValue: true }, sess)).result.value;
    const stripWait = async (cdp, sess) => {
      let r = null;
      for (let i = 0; i < 25; i++) { r = await stripRead(cdp, sess); if (r && r.cards > 0) return r; if (r && /مش قادرين/.test(r.count)) return r; await sleep(1000); }
      return r;
    };
    const nav = await cdp.send('Target.createTarget', { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/?gate=strip&cb=' + Date.now() });
    const { sessionId: ssess } = await cdp.send('Target.attachToTarget', { targetId: nav.targetId, flatten: true });
    await cdp.send('Runtime.enable', {}, ssess);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 384, height: 820, deviceScaleFactor: 1, mobile: true }, ssess);
    await sleep(6000);
    const stripHome = await stripWait(cdp, ssess);
    if (!stripHome || /مش قادرين/.test(stripHome.count)) {
      console.log('  أقوى عرض في كل متجر: SKIP (البلوك مالوش داتا في الفحص المحلي)');
    } else {
      if (!(stripHome.cards > 0)) abort('أقوى عرض في كل متجر — البلوك فاضي على الرئيسية (' + stripHome.cards + ' كارت)');
      console.log('  أقوى عرض في كل متجر · الرئيسية: ' + stripHome.cards + ' كارت · «' + stripHome.count + '»');
      for (const cat of ['grocery', 'phones']) {
        await cdp.send('Runtime.evaluate', { expression: `(() => { const b = [...document.querySelectorAll('#catbar .pill')].find(x => x.getAttribute('data-cat') === '${cat}'); if (b) b.click(); })()`, returnByValue: true }, ssess);
        await sleep(2500);
        const r = await stripRead(cdp, ssess);
        const label = 'أقوى عرض في كل متجر — ' + cat;
        if (r.hidden) { console.log('  ' + label + ': البلوك مخفي (مفيش عروض في القسم)'); continue; }
        if (!r.catsHidden) abort(label + ' — شرائح البلوك ظاهرة جوه قسم (لازم تختفي)');
        console.log('  ' + label + ': ' + r.cards + ' كارت · «' + r.count + '» · شرائح مخفية');
      }
    }
    /* the price chips: each one reads small→big and no two hold the same range */
    /* measured on the screen, not in memory: the data was ascending and the pixels were not,
       because an en dash between two numbers is bidi-neutral and an RTL paragraph drew «300–550»
       as «550–300». Each chip's two numbers are located by their rectangles now. */
    const bands = (await cdp.send('Runtime.evaluate', { expression: `(() => {
      const out = [];
      for (const b of document.querySelectorAll('#bandrow [data-band]')) {
        const t = b.textContent.trim();
        const m = /([0-9][0-9,.]*)\s*[\u2013\u2014-]\s*([0-9][0-9,.]*)/.exec(t);
        const rec = { lo: +b.dataset.lo, hi: +b.dataset.hi, t: t, ok: true };
        if (m) {
          const node = b.querySelector('bdi') || b;
          const txt = node.firstChild;
          const x = (i, n) => { try { const r = document.createRange(); r.setStart(txt, i); r.setEnd(txt, i + n); const q = r.getBoundingClientRect(); return q.left + q.width / 2; } catch (e) { return null; } };
          const x1 = x(m.index, m[1].length), x2 = x(m.index + m[0].length - m[2].length, m[2].length);
          if (x1 !== null && x2 !== null) rec.ok = x1 < x2;
        }
        out.push(rec);
      }
      return out;
    })()`, returnByValue: true }, ssess)).result.value;
    if (Array.isArray(bands) && bands.length) {
      const seen = new Set();
      for (const b of bands) {
        if (b.hi < 1e9 && !(b.lo < b.hi)) abort('شرائح السعر — شريحة مقلوبة أو فاضية: «' + b.t + '» (' + b.lo + '→' + b.hi + ')');
        if (b.ok === false) abort('شرائح السعر — الرقم الصغير مرسوم على يمين الكبير: «' + b.t + '»');
        const k = b.lo + '-' + b.hi;
        if (seen.has(k)) abort('شرائح السعر — نفس النطاق مرتين: «' + b.t + '»');
        seen.add(k);
      }
      console.log('  شرائح السعر: ' + bands.length + ' شريحة تصاعدية بلا تكرار');
    }

    /* the section share card: a section shared from the sheet must hand the share sheet a real
       PNG, not the link it used to send */
    try {
      await cdp.send('Runtime.evaluate', { expression: "(()=>{const p=[...document.querySelectorAll('#catbar .pill')].find(x=>x.dataset.cat&&x.dataset.cat!=='all'); if(p)p.click(); return 1;})()" }, ssess);
      await sleep(3500);
      await cdp.send('Runtime.evaluate', { expression: "(() => { window.__sc=null; try { navigator.canShare=function(){return true;}; navigator.share=function(d){ const f=d.files&&d.files[0]; window.__sc={n:(d.files?d.files.length:0),type:f?f.type:'',size:f?f.size:0}; return Promise.resolve(); }; } catch(e){} const b=document.getElementById('secshare'); if(b) b.click(); return 1; })()" }, ssess);
      await sleep(8000);
      const scRaw = (await cdp.send('Runtime.evaluate', { expression: "JSON.stringify(window.__sc)", returnByValue: true }, ssess)).result.value;
      const sc = scRaw ? JSON.parse(scRaw) : null;
      if (!sc || sc.n !== 1) abort('مشاركة القسم — مفيش ملف وصل للشير (' + scRaw + ')');
      else if (sc.type !== 'image/png') abort('مشاركة القسم — نوع الملف ' + sc.type);
      else if (!(sc.size > 20000)) abort('مشاركة القسم — الصورة صغيرة أوى (' + sc.size + ' بايت)');
      else console.log('  مشاركة القسم: PNG ' + Math.round(sc.size / 1024) + ' كيلو وصل للشير');
    } catch (e) {
      abort('مشاركة القسم — الفحص وقع: ' + (e && e.message ? e.message : String(e)));
    }

    /* the product sheet: nothing above ever opens one, and the two lines a shopper reads first
       live only here — the twins line and «نبّهني لما السعر ينزل». A sheet that draws a wrong
       price, a twins line in an unknown shape or a button that saves nothing is invisible to
       every other check in this file. */
    try {
      const { targetId: ptarget } = await cdp.send('Target.createTarget', { url: 'about:blank' });
      const { sessionId: psess } = await cdp.send('Target.attachToTarget', { targetId: ptarget, flatten: true });
      await cdp.send('Runtime.enable', {}, psess);
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, psess);
      const pev = async (x) => {
        try { const r = await cdp.send('Runtime.evaluate', { expression: x, returnByValue: true }, psess); return r.result ? r.result.value : null; }
        catch (e) { return null; }
      };
      await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/' }, psess);
      await sleep(9000);
      /* a shopper opens a sheet by tapping a card; the ?p= deep link is checked by its own live
         probe, and this harness is offline against the repo */
      const tapped = await pev("(() => { const c = document.querySelector('.card[data-id]'); if (!c) return null; c.click(); return c.getAttribute('data-id'); })()");
      await sleep(2500);
      const sheet = await pev(`(() => {
        const v = document.getElementById('pview');
        const row = document.getElementById('ptwinsrow'), tw = document.getElementById('ptwins');
        const b = document.getElementById('pnudge');
        const nr = document.getElementById('pnudgerow');
        const sb2 = document.getElementById('pimgdl');
        const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
        return { open: !!(v && v.classList.contains('open')),
                 twinsHidden: row ? !!row.hidden : true, twins: tw ? tw.textContent : '',
                 nudge: b ? b.textContent.trim() : null,
                 nudgeHidden: nr ? !!nr.hidden : true, nudgeBox: box(b), nudgeRowBox: box(nr),
                 shareBox: box(sb2),
                 price: (document.getElementById('pprice') || {}).textContent || '' };
      })()`);
      if (!tapped) abort('شيت المنتج — مفيش كارت يتدوس في الشبكة');
      else if (!sheet || !sheet.open) abort('شيت المنتج ما فتحش بعد دوسة الكارت (' + tapped + ')');
      else {
        if (!/[0-9]/.test(sheet.price)) abort('شيت المنتج — السعر مش رقم: «' + sheet.price + '»');
        if (!sheet.twinsHidden) {
          const TW = /^(ده أرخص سعر ليه|نفس السعر في متجر تاني|نفس السعر في [0-9,]+ متاجر|فيه أرخص منه في متجر تاني · أرخصهم [0-9,.]+ ج\.م)$/;
          if (!TW.test(String(sheet.twins).trim())) abort('سطر «نفس المنتج» بصياغة غريبة: «' + sheet.twins + '»');
          else console.log('  شيت المنتج: ' + sheet.price + ' · نفس المنتج: «' + sheet.twins + '»');
        } else {
          console.log('  شيت المنتج: ' + sheet.price + ' · نفس المنتج: مخفي (المنتج مالوش توأم)');
        }
        /* an element that exists in the DOM and is hidden, or is 0×0, is not on the screen the
           shopper sees: hideEmptyRows runs 60ms and 400ms after the sheet draws, so every check
           here is taken well after it and reads the box, not just the node */
        if (sheet.nudgeHidden) abort('شيت المنتج — صف «نبّهني» مخفي بعد الرسم (hideEmptyRows)');
        else if (!sheet.nudgeRowBox || sheet.nudgeRowBox.h < 20) abort('شيت المنتج — صف «نبّهني» مقاسه ' + JSON.stringify(sheet.nudgeRowBox));
        else if (!sheet.nudgeBox || sheet.nudgeBox.w < 100 || sheet.nudgeBox.h < 20) abort('شيت المنتج — زر «نبّهني» مقاسه ' + JSON.stringify(sheet.nudgeBox));
        else if (!sheet.shareBox || sheet.shareBox.w < 100 || sheet.shareBox.h < 20) abort('شيت المنتج — زر المشاركة مقاسه ' + JSON.stringify(sheet.shareBox));
        if (!sheet.nudge) abort('شيت المنتج — زر «نبّهني لما السعر ينزل» مش موجود');
        else if (!/نبّهني لما السعر ينزل/.test(sheet.nudge)) abort('زر «نبّهني» بنص غلط: «' + sheet.nudge + '»');
        else {
          /* CHANGED 19/12 07:22 — right behaviour: a watch is saved only after the push server
           * answers OK (Main 21:47 18/12), and a refusal saves nothing, leaves the button saying
           * «نبّهني لما السعر ينزل» and prints the reason under it. The old check clicked once
           * and expected a local save with no server at all, which a headless run can never do,
           * so it failed on a feature that works.
           * PROOF, live DOM of the product sheet (19/12, push stubbed, /tmp/nudge.mjs):
           *   granted → lq_nudge 1 entry · button «متابع · هنقولك لو نزل عن 300 ج.م — إلغاء» ·
           *             #pnudgemsg empty and hidden
           *   denied  → 0 entries · button «نبّهني لما السعر ينزل» · #pnudgemsg visible:
           *             «التنبيه مش متفعّل — لازم تسمح بالإشعارات من إعدادات المتصفح»
           */
          const READ_NUDGE = `(() => { let n = 0; try { n = Object.keys(JSON.parse(localStorage.getItem('lq_nudge') || '{}')).length; } catch (e) {}
            const b = document.getElementById('pnudge'), m = document.getElementById('pnudgemsg');
            return JSON.stringify({ t: b ? b.textContent.trim() : '', n: n, msg: m ? m.textContent.trim() : '', msgHidden: m ? !!m.hidden : true }); })()`;
          /* this tab has no notification permission: that is the refusal case */
          await pev("try{localStorage.removeItem('lq_nudge')}catch(e){};1");
          await pev("document.getElementById('pnudge').click()");
          await sleep(900);
          const dnRaw = await pev(READ_NUDGE);
          const dn = dnRaw ? JSON.parse(dnRaw) : { t: '', n: 9, msg: '', msgHidden: true };
          if (dn.n !== 0) abort('زر «نبّهني» — الرفض حفظ تنبيه (المخزون: ' + dn.n + ')');
          if (/متابع/.test(dn.t)) abort('زر «نبّهني» — الرفض ساب الزر بيقول «' + dn.t + '»');
          if (dn.msgHidden || !dn.msg) abort('زر «نبّهني» — الرفض ما كتبش السبب تحت الزر');
          /* the same button with a push server that answers: it must save, say «متابع», and
             give it back on a second press */
          const { targetId: gtarget } = await cdp.send('Target.createTarget', { url: 'about:blank' });
          const { sessionId: gsess } = await cdp.send('Target.attachToTarget', { targetId: gtarget, flatten: true });
          await cdp.send('Runtime.enable', {}, gsess);
          await cdp.send('Page.enable', {}, gsess);
          await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, gsess);
          await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try {
            Object.defineProperty(Notification, 'permission', { get: () => 'granted', configurable: true });
            Notification.requestPermission = () => Promise.resolve('granted');
            const sub = { endpoint: 'https://example.invalid/push/1', toJSON(){ return {endpoint:this.endpoint, keys:{p256dh:'x',auth:'y'}}; } };
            try { Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: {
              ready: Promise.resolve({ pushManager: { getSubscription: () => Promise.resolve(sub), subscribe: () => Promise.resolve(sub) } }),
              register: () => Promise.resolve({}), addEventListener: () => {} } }); } catch (e) {}
            if (!window.PushManager) window.PushManager = function(){};
            const rf = window.fetch.bind(window);
            window.fetch = function(u, o){ const s = String(u);
              if (s.indexOf('laqta-push') > -1) { const body = s.indexOf('/vapid') > -1 ? {key:'BINJGBWLYqz745j55f2c-hw_VNQ-oZYKitBjczDD2guhwCRaFv3veO45Ta173eodIxzmbA1IihQQ4B6nsCGfAtE'} : {ok:true};
                return Promise.resolve(new Response(JSON.stringify(body), {status:200, headers:{'content-type':'application/json'}})); }
              return rf(u, o); };
          } catch (e) {} })()` }, gsess);
          await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/' }, gsess);
          await sleep(9000);
          const gev = async (x) => {
            try { const r = await cdp.send('Runtime.evaluate', { expression: x, returnByValue: true }, gsess); return r.result ? r.result.value : null; }
            catch (e) { return null; }
          };
          await gev("try{localStorage.removeItem('lq_nudge')}catch(e){};1");
          await gev("(() => { const c = document.querySelector('.card[data-id]'); if (!c) return null; c.click(); return 1; })()");
          await sleep(2500);
          await gev("document.getElementById('pnudge').click()");
          await sleep(1200);
          const onRaw = await gev(READ_NUDGE);
          const o = onRaw ? JSON.parse(onRaw) : { t: '', n: 0, msg: '', msgHidden: true };
          if (o.n !== 1) abort('زر «نبّهني» — السيرفر رد OK وما اتحفظش تنبيه (المخزون: ' + o.n + ')');
          else if (!/متابع/.test(o.t)) abort('زر «نبّهني» — النص ما اتغيّرش بعد الدوسة: «' + o.t + '»');
          await gev("document.getElementById('pnudge').click()");
          await sleep(900);
          const offRaw = await gev(READ_NUDGE);
          const f = offRaw ? JSON.parse(offRaw) : { t: '', n: 9, msg: '', msgHidden: true };
          if (f.n !== 0) abort('زر «نبّهني» — الإلغاء ما شالش التنبيه (المخزون: ' + f.n + ')');
          else if (/متابع/.test(f.t)) abort('زر «نبّهني» — بعد الإلغاء الزر لسه بيقول «' + f.t + '»');
          else console.log('  زر «نبّهني»: الرفض ما بيحفظش وبيقول السبب · السيرفر لما يرد OK بيتحفظ ويتلغى');
          try { await cdp.send('Target.closeTarget', { targetId: gtarget }); } catch (e) {}
        }

        /* the share card: the picture the user sends to WhatsApp. The share sheet cannot open in
           a headless run, so navigator.share is stubbed and the harness reads the file it was
           handed — a card that never reaches share, or a 2 KB sliver, is a broken share button. */
        const btnInfo = await pev(`(() => {
          window.__lqShared = null;
          try {
            navigator.canShare = function () { return true; };
            navigator.share = function (d) {
              const f = d && d.files && d.files[0];
              window.__lqShared = { n: (d && d.files ? d.files.length : 0), type: f ? f.type : '', size: f ? f.size : 0 };
              return Promise.resolve();
            };
          } catch (e) {}
          const b = document.getElementById('pimgdl');
          if (!b) return JSON.stringify({ btn: null });
          const label = b.textContent.trim();
          b.click();
          return JSON.stringify({ btn: label });
        })()`);
        await sleep(6000);
        const sharedRaw = await pev("JSON.stringify(window.__lqShared)");
        const sh = sharedRaw ? JSON.parse(sharedRaw) : null;
        const sb = btnInfo ? JSON.parse(btnInfo) : { btn: null };
        if (!sb.btn) abort('شيت المنتج — زر «مشاركة الكارت كصورة» مش موجود');
        else if (!/مشاركة/.test(sb.btn)) abort('زر المشاركة بنص غلط: «' + sb.btn + '»');
        else if (!sh || sh.n !== 1) abort('زر المشاركة — مفيش ملف وصل للشير (' + sharedRaw + ')');
        else if (sh.type !== 'image/png') abort('زر المشاركة — نوع الملف ' + sh.type);
        else if (!(sh.size > 20000)) abort('زر المشاركة — الصورة صغيرة أوى (' + sh.size + ' بايت)');
        else console.log('  زر المشاركة: PNG ' + Math.round(sh.size / 1024) + ' كيلو وصل للشير');

        /* «كان بكام آخر ٣٠ يوم»: the history rows must carry a real price when the shard has one,
           and stay hidden (not print a zero) when it does not */
        const hist = await pev(`(() => {
          const a = document.getElementById('phistrow'), b = document.getElementById('phistrrow');
          const m = document.getElementById('phistmin'), r = document.getElementById('phistrange');
          return JSON.stringify({ exists: !!(a && b), aHidden: a ? !!a.hidden : true, bHidden: b ? !!b.hidden : true, min: m ? m.textContent.trim() : '', range: r ? r.textContent.trim() : '' });
        })()`);
        const h = hist ? JSON.parse(hist) : { exists: false };
        if (!h.exists) abort('شيت المنتج — صفوف تاريخ السعر مش موجودة في الصفحة');
        else if (!h.aHidden && !/ج\.م/.test(h.min)) abort('تاريخ السعر — «أقل سعر مسجّل» بلا رقم: «' + h.min + '»');
        else if (!h.aHidden && !h.bHidden && !/ج\.م/.test(h.range)) abort('تاريخ السعر — «آخر ٣٠ يوم» بلا رقم: «' + h.range + '»');
        else if (h.aHidden) console.log('  تاريخ السعر: مفيش قراءات للمنتج ده (الصفوف مخفية زي المفروض)');
        else console.log('  تاريخ السعر: «' + h.min + '» · «' + h.range + '»');

        /* «نبّهني» end to end: a watch must be compared every time the app opens, and the
           notification needs a registered worker. The harness saves a watch, pushes its stored
           price up by 100, reloads the home screen and reads the store back — a comparison that
           never runs leaves the fake price in place. */
        /* CHANGED 19/12 07:29 — right behaviour: a watch is stored only after the push server
         * answers OK (Main 21:47 18/12), and this tab has no notification permission, so clicking
         * the button here can never store one. The old line clicked and expected a watch; what
         * this check is actually for is the price comparison on the next open, so it seeds the
         * watch straight into localStorage with the product on screen and its real price.
         * PROOF, live DOM (19/12, /tmp/nudge.mjs): with permission granted the button stores
         *   {<id>: {p: 300}} and says «متابع …»; with permission denied it stores nothing and
         *   prints the reason under it — so the click is not a way to seed a watch here.
         */
        await pev(`(() => {
          const id = ${'${JSON.stringify(tapped)}'};
          /* the sheet may print the price in Arabic-Indic digits: read both */
          const raw = ((document.getElementById('pprice') || {}).textContent || '')
            .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
            .replace(/[^0-9.]/g, '');
          const p = Number(raw);
          if (!id || !(p > 0)) return 1;
          const m = {}; m[id] = { p: p, t: '', s: '', u: '', d: '' };
          localStorage.setItem('lq_nudge', JSON.stringify(m));
          return 1;
        })()`);
        await sleep(300);
        const bumped = await pev(`(() => {
          const m = JSON.parse(localStorage.getItem('lq_nudge') || '{}');
          const k = Object.keys(m)[0]; if (!k) return JSON.stringify({ k: null });
          const real = m[k].p; m[k].p = real + 100;
          localStorage.setItem('lq_nudge', JSON.stringify(m));
          return JSON.stringify({ k: k, real: real, bumped: m[k].p });
        })()`);
        const bp = bumped ? JSON.parse(bumped) : { k: null };
        if (!bp.k) abort('«نبّهني» — المتابعة ما اتحفظتش قبل اختبار المقارنة');
        else {
          await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/' }, psess);
          await sleep(11000);
          const after = await pev(`(() => {
            const m = JSON.parse(localStorage.getItem('lq_nudge') || '{}');
            const k = Object.keys(m)[0];
            window.__swReg = null;
            try { navigator.serviceWorker.getRegistrations().then((r) => { window.__swReg = r.length; }).catch(() => {}); } catch (e) {}
            return JSON.stringify({ k: k || null, p: k ? m[k].p : null });
          })()`);
          await sleep(1500);
          const swReg = await pev("window.__swReg");
          const af = after ? JSON.parse(after) : { k: null, p: null };
          if (af.k !== bp.k) abort('«نبّهني» — المتابعة اختفت بعد إعادة تحميل الرئيسية');
          else if (af.p !== bp.real) abort('«نبّهني» — السعر ما اتقارنش عند الفتح: متسجل ' + af.p + ' والمفروض ' + bp.real);
          else if (!(swReg >= 1)) abort('«نبّهني» — مفيش service worker متسجّل (' + swReg + ')');
          else console.log('  «نبّهني»: اتقارن عند الفتح (' + bp.bumped + '→' + af.p + ') · service worker متسجّل (' + swReg + ')');
          await pev("localStorage.removeItem('lq_nudge')");
        }

        /* the last search comes back on the next open: a chip that is hidden, 0×0 or dead is the
           whole feature missing, and the reader has no way to tell it apart from «no history» */
        await pev("localStorage.setItem('lq_lastq', JSON.stringify({ q: 'سامسونج', t: Date.now() }))");
        await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/' }, psess);
        await sleep(10000);
        const lq = await pev(`(() => {
          const b = document.getElementById('lastq');
          if (!b) return JSON.stringify({ exists: false });
          const r = b.getBoundingClientRect();
          return JSON.stringify({ exists: true, hidden: !!b.hidden, txt: b.textContent.trim(), w: Math.round(r.width), h: Math.round(r.height) });
        })()`);
        const lqv = lq ? JSON.parse(lq) : { exists: false };
        if (!lqv.exists) abort('«آخر بحث» — الشريحة مش موجودة في الصفحة');
        else if (lqv.hidden) abort('«آخر بحث» — الشريحة مخفية بعد التحميل');
        else if (!(lqv.w > 60 && lqv.h > 20)) abort('«آخر بحث» — الشريحة مقاسها ' + lqv.w + '×' + lqv.h);
        else if (!/سامسونج/.test(lqv.txt)) abort('«آخر بحث» — النص غلط: «' + lqv.txt + '»');
        else {
          const tappedQ = await pev("(() => { document.getElementById('lastq').click(); return document.getElementById('q').value; })()");
          await sleep(2500);
          if (tappedQ !== 'سامسونج') abort('«آخر بحث» — الدوسة ما حطتش الكلمة في البحث: «' + tappedQ + '»');
          else console.log('  «آخر بحث»: شريحة ' + lqv.w + '×' + lqv.h + ' «' + lqv.txt + '» · الدوسة بتعيد البحث');
        }
        await pev("localStorage.removeItem('lq_lastq')");

        /* «متوفر في أكتر من متجر» on its own tab: the chip appears when the index lands, taking
           it removes rows and switches the counter to the twin total, and switching it off gives
           every row back. Its own target, so nothing this page did earlier can be blamed — an
           earlier version ran here after a search and froze the whole gate, because the observer
           that rewrote the counter looped for ever (the page is fixed; the check is isolated). */
        try {
          const { targetId: ttarget } = await cdp.send('Target.createTarget', { url: 'about:blank' });
          const { sessionId: tsess } = await cdp.send('Target.attachToTarget', { targetId: ttarget, flatten: true });
          await cdp.send('Runtime.enable', {}, tsess);
          await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, tsess);
          const tev = async (x) => { try { const r = await cdp.send('Runtime.evaluate', { expression: x, returnByValue: true }, tsess); return r.result ? r.result.value : null; } catch (e) { return null; } };
          await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/' }, tsess);
          await sleep(9000);
          let ready = false;
          for (let i = 0; i < 12 && !ready; i++) {
            ready = await tev("(() => { const r = document.getElementById('twinrow'); const b = document.getElementById('twinchip'); if (!r || !b) return false; const q = b.getBoundingClientRect(); return !r.hidden && q.width > 60 && q.height > 20; })()");
            if (!ready) await sleep(900);
          }
          const counts = async () => await tev("(() => JSON.stringify({ cards: document.querySelectorAll('.card[data-id]').length, counter: (document.getElementById('gridcount') || {}).textContent || '', txt: (document.getElementById('twinchip') || {}).textContent || '' }))()");
          const b0 = JSON.parse((await counts()) || '{"cards":0,"counter":"","txt":""}');
          if (!ready) abort('فلتر المتاجر — الشريحة ما ظهرتش بعد تحميل الفهرس');
          else {
            await tev("document.getElementById('twinchip').click()");
            await sleep(2500);
            const on = JSON.parse((await counts()) || '{"cards":0,"counter":"","txt":""}');
            await tev("document.getElementById('twinchip').click()");
            await sleep(2500);
            const off = JSON.parse((await counts()) || '{"cards":0,"counter":"","txt":""}');
            if (!(on.cards > 0)) abort('الفلتر — الشبكة فاضية وهو شغّال');
            else if (!(on.cards < b0.cards)) abort('الفلتر — مقلّلش الكروت: ' + b0.cards + '→' + on.cards);
            else if (!/79,917/.test(on.counter)) abort('الفلتر — العدّاد لسه بيقول كتالوج كامل: «' + on.counter + '»');
            else if (!/شغّال/.test(on.txt)) abort('الفلتر — نص الشريحة مش بيقول إنه شغّال: «' + on.txt + '»');
            else if (off.cards !== b0.cards) abort('الفلتر — مارجّعش الكروت بعد الإطفاء: ' + b0.cards + '→' + off.cards);
            else console.log('  فلتر المتاجر: ' + b0.cards + '→' + on.cards + ' كارت · «' + on.counter + '» · ورجع ' + off.cards);
          }
        } catch (e) {
          abort('الفلتر — الفحص وقع: ' + (e && e.message ? e.message : String(e)));
        }

        /* «شوفتها قبل كده» and «أقل سعر»: the only place the price record and the reader's own
           trail are ever shown. A seen row that draws an odd card leaves a hole the width of a
           card, an image that never gets its «rd» is a blank card, and a badge that claims a low
           price the sheet does not record is a lie — none of it is visible to any other check. */
        try {
          const NAV = { url: 'http://127.0.0.1:' + PORT + '/apps/laqta/' };
          await cdp.send('Page.navigate', NAV, psess);
          await sleep(10000);
          const lwRaw = await pev('JSON.stringify(window.__low || null)');
          const lw = lwRaw ? JSON.parse(lwRaw) : null;
          const bd = JSON.parse((await pev(`(() => {
            const cards = [...document.querySelectorAll('#grid .card[data-id]')];
            const first = cards.find(c => c.querySelector('.badge3'));
            return JSON.stringify({
              n: cards.length,
              badged: cards.filter(c => c.querySelector('.badge3')).length,
              id: first ? first.dataset.id : null,
              price: first ? ((first.querySelector('.prow .price') || {}).textContent || '') : ''
            });
          })()`)) || '{}');
          if (!lw) abort('«أقل سعر» — hist/low.json ما وصلش الصفحة (window.__low فاضي)');
          else if (!(lw.n > 1000)) abort('«أقل سعر» — السجل فيه ' + lw.n + ' منتج بس');
          else if (!/أقل سعر/.test(lw.text || '')) abort('«أقل سعر» — نص الشارة غريب: «' + lw.text + '»');
          else if (!(bd.badged > 0)) abort('«أقل سعر» — ولا كارت في أول ' + bd.n + ' عليه الشارة');
          else if (!bd.id) abort('«أقل سعر» — مفيش كارت عليه الشارة يتفتح');
          else {
            const num = (s) => { const m = String(s).replace(/,/g, '').match(/[0-9]+(?:\.[0-9]+)?/); return m ? parseFloat(m[0]) : null; };
            await pev("(() => { const c = document.querySelector('.card[data-id=\"" + bd.id + "\"]'); if (c) c.click(); return 1; })()");
            await sleep(2600);
            const sh = JSON.parse((await pev(`(() => {
              const v = document.getElementById('pview');
              const r = document.getElementById('phistrow'), m = document.getElementById('phistmin');
              const p = document.getElementById('pprice');
              return JSON.stringify({ open: !!(v && v.classList.contains('open')),
                minHidden: r ? !!r.hidden : true, min: m ? m.textContent : '', price: p ? p.textContent : '' });
            })()`)) || '{}');
            const cp = num(bd.price), mp = num(sh.min);
            if (!sh.open) abort('«أقل سعر» — الشيت ما فتحش على الكارت اللي عليه الشارة (' + bd.id + ')');
            else if (sh.minHidden) abort('«أقل سعر» — الشارة موجودة وصف «أقل سعر مسجّل» مخفي (' + bd.id + ')');
            else if (cp === null || mp === null) abort('«أقل سعر» — مفيش رقم أقارن بيه: كارت «' + bd.price + '» وسجل «' + sh.min + '»');
            else if (Math.abs(cp - mp) > 1) abort('«أقل سعر» — الشارة بتقول أقل سعر والكارت ' + cp + ' والسجل ' + mp + ' (' + bd.id + ')');
            else console.log('  «أقل سعر»: ' + lw.n + ' منتج · «' + lw.text + '» · ' + bd.badged + '/' + bd.n + ' كارت · الكارت ' + cp + ' = السجل ' + mp);
          }
          await pev("(() => { const b = document.getElementById('pback'); if (b) b.click(); return 1; })()");
          await sleep(1800);
          const three = await pev("JSON.stringify([...document.querySelectorAll('#grid .card[data-id]')].slice(0,3).map(c => c.dataset.id))");
          const tids = three ? JSON.parse(three) : [];
          if (tids.length < 3) abort('«شوفتها قبل كده» — مش لاقي ٣ كروت في الشبكة أختبر بيهم');
          await pev("localStorage.setItem('lq-seen-v1', JSON.stringify(" + JSON.stringify(tids) + "))");
          await cdp.send('Page.navigate', NAV, psess);
          await sleep(11000);
          const sv = JSON.parse((await pev(`(() => {
            const b = document.getElementById('seen'), g = document.getElementById('seengrid');
            if (!b || !g) return JSON.stringify({ exists: false });
            const r = b.getBoundingClientRect();
            return JSON.stringify({ exists: true, hidden: !!b.hidden,
              cards: g.querySelectorAll('.card[data-id]').length,
              rd: g.querySelectorAll('img.rd').length,
              w: Math.round(r.width), h: Math.round(r.height) });
          })()`)) || '{}');
          if (!sv.exists) abort('«شوفتها قبل كده» — القسم مش موجود في الصفحة');
          else if (sv.hidden) abort('«شوفتها قبل كده» — القسم مخفي وفيه ٣ منتجات مفتوحة');
          else if (!(sv.cards >= 2)) abort('«شوفتها قبل كده» — ' + sv.cards + ' كارت بس');
          else if (sv.cards % 2) abort('«شوفتها قبل كده» — عدد فردي (' + sv.cards + ') بيسيب خانة فاضية');
          else if (!(sv.rd >= sv.cards)) abort('«شوفتها قبل كده» — صور مخفية: ' + sv.rd + ' من ' + sv.cards);
          else if (!(sv.w > 300 && sv.h > 120)) abort('«شوفتها قبل كده» — القسم مقاسه ' + sv.w + '×' + sv.h);
          else console.log('  «شوفتها قبل كده»: ' + sv.cards + ' كارت من ٣ مفتوحة · صور ' + sv.rd + ' · ' + sv.w + '×' + sv.h);
          await pev("localStorage.removeItem('lq-seen-v1')");
        } catch (e) {
          abort('«شوفتها قبل كده» — الفحص وقع: ' + (e && e.message ? e.message : String(e)));
        }
      }
    } catch (e) {
      abort('شيت المنتج — الفحص وقع: ' + (e && e.message ? e.message : String(e)));
    }

  } catch (e) {
    abort('gate harness failed: ' + (e && e.message ? e.message : String(e)));
  } finally {
    try { if (ws) ws.close(); } catch (e) {}
    try { chrome.kill('SIGKILL'); } catch (e) {}
    try { server.kill('SIGKILL'); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }

  if (fails.length) {
    fails.forEach((f) => console.log('ABORT: ' + f));
    process.exit(1);
  }
  console.log('gate OK — ' + jsCount + ' scripts parsed, ' + SCENARIOS.length + ' screens rendered, zero console errors');
})();

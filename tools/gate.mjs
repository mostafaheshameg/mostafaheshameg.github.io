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
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8731;
const CDP_PORT = 9333;
const CHROME = process.env.CHROME_BIN || 'google-chrome';
const PAGE_TIMEOUT = Number(process.env.GATE_TIMEOUT || 22000);

const SCENARIOS = [
  { name: 'الرئيسية', q: null, minCards: 20 },
  { name: 'ايفون', q: 'ايفون', wantDrawn: 40, needTotal: true, expectQuery: true },
  { name: 'لابتوب', q: 'لابتوب', wantDrawn: 40, needTotal: true, expectQuery: true },
  { name: 'تلفزيون', q: 'تلفزيون', wantDrawn: 40, needTotal: true, expectQuery: true },
  { name: 'موبايل', q: 'موبايل', wantDrawn: 40, needTotal: true, expectQuery: true },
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
    cards: document.querySelectorAll('.card').length,
    empty: emptyVis ? empty.innerText.replace(/\\s+/g,' ').trim().slice(0,240) : ''
  };
})()`;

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

async function scenario(cdp, sc, totalRef) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const errs = [];
  const prev = cdp.onEvent;
  cdp.onEvent = (m) => {
    prev(m);
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails || {};
      errs.push('exception: ' + ((d.exception && d.exception.description) || d.text || 'unknown').split('\n')[0].slice(0, 140));
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errs.push('console.error: ' + (m.params.args || []).map((a) => a.value || a.description || '').join(' ').slice(0, 140));
    } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && m.params.entry.source === 'javascript') {
      // real JS errors only: the analytics beacon blocked by CORS from localhost is not a broken screen
      const t = m.params.entry.text || '';
      if (!/CORS policy|Access to XMLHttpRequest|cloudflareinsights|googletagmanager|google-analytics|net::ERR/i.test(t)) errs.push('log: ' + t.slice(0, 140));
    }
  };
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Log.enable', {}, sessionId);
  await cdp.send('Page.enable', {}, sessionId);
  const url = 'http://127.0.0.1:' + PORT + '/apps/laqta/' + (sc.q ? '?q=' + encodeURIComponent(sc.q) : '');
  await cdp.send('Page.navigate', { url }, sessionId);

  const deadline = Date.now() + PAGE_TIMEOUT;
  let state = { counter: '', cards: 0, empty: '' };
  let good = null;              // the counter flickers back to «…» while the walk re-reads its total
  let settledAt = 0;
  while (Date.now() < deadline) {
    await sleep(400);
    try {
      const r = await cdp.send('Runtime.evaluate', { expression: READ, returnByValue: true }, sessionId);
      state = r.result.value || state;
    } catch (e) {}
    const hasNum = /[0-9٠-٩]/.test(state.counter);          // «…» while the engine is still loading
    if (hasNum) good = state;
    /* a query screen is not ready while the counter still carries the catalogue's own total:
       that is the home screen's answer, and latching onto it hid the query's real one */
    const denomNum = counterNum(state.denom || '');
    const queryAnswered = !sc.expectQuery || (denomNum && denomNum !== totalRef);
    const ready = hasNum && (state.cards >= 20 || state.empty) && queryAnswered;
    if (ready && !settledAt) settledAt = Date.now();
    if (settledAt && Date.now() - settledAt > 1500) break;   // hold still for a moment before reading
  }
  if (good) state = good;
  cdp.onEvent = prev;
  await cdp.send('Target.closeTarget', { targetId });
  return { sc, ...state, drawn: counterNum(state.counter), errs, settled: !!settledAt };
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
    let totalRef = 0;
    for (const sc of SCENARIOS) {
      const r = await scenario(cdp, sc, totalRef);
      if (!sc.q && !totalRef) totalRef = counterNum(r.denom || '');
      console.log('  ' + sc.name + ': ' + (r.counter || '(no counter)') + ' · cards=' + r.cards +
        (r.empty ? ' · «' + r.empty.slice(0, 50) + '»' : '') + (r.errs.length ? ' · ERRORS' : ''));
      if (r.errs.length) abort(sc.name + ' — ' + r.errs[0]);
      if (isNaN(r.drawn)) abort(sc.name + ' shows no result counter');
      if (sc.minCards && r.cards < sc.minCards) abort(sc.name + ' drew ' + r.cards + ' cards, wanted ' + sc.minCards);
      if (sc.wantDrawn !== undefined && r.drawn !== sc.wantDrawn) abort(sc.name + ' drew ' + r.drawn + ', wanted ' + sc.wantDrawn);
      if (sc.needTotal && !/من/.test(r.counter)) abort(sc.name + ' counter has no total: «' + r.counter + '»');
      if (sc.expectQuery) {
        const dn = counterNum(r.denom || '');
        if (!dn) abort(sc.name + ' states no total for the query: «' + r.counter + '»');
        else if (dn === totalRef) abort(sc.name + ' states the whole catalogue (' + dn + ') as the query total');
      }
      if (sc.needEmpty && !/مفيش/.test(r.empty)) abort(sc.name + ' shows no empty message');
      if (sc.needAlt && !/بسعر أعلى/.test(r.empty)) abort(sc.name + ' names no way out of the price cap');
      /* a screen that never settled is the outage shape: stop here instead of waiting out the
         clock on the other five */
      if (!r.settled) { abort(sc.name + ' never finished rendering'); break; }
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

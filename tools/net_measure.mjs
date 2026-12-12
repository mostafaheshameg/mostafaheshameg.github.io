#!/usr/bin/env node
/* What the app actually asks the network for on a cold first visit: how many requests, how many
   bytes, and which folders they come from. The plan for a faster cold search needs this number
   before anything changes, and afterwards it is the before/after.
   usage: node tools/net_measure.mjs [url]   (default: the live app) */
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';

const URL_ = process.argv[2] || 'https://mostafaheshameg.github.io/apps/laqta/';
const PORT = 9341;
const CHROME = process.env.CHROME_BIN || 'google-chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.p = new Map(); this.on = () => {};
    ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data);
      if (m.id && this.p.has(m.id)) { const { res, rej } = this.p.get(m.id); this.p.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
      else this.on(m); }); }
  send(method, params = {}, sessionId) { const id = ++this.id; const msg = { id, method, params };
    if (sessionId) msg.sessionId = sessionId; this.ws.send(JSON.stringify(msg));
    return new Promise((res, rej) => this.p.set(id, { res, rej })); }
}

const profile = '/tmp/netm-' + process.pid;
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
  '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
let ws;
try {
  let wsUrl = null;
  for (let i = 0; i < 60 && !wsUrl; i++) {
    try { const r = await fetch('http://127.0.0.1:' + PORT + '/json/version'); const j = await r.json(); wsUrl = j.webSocketDebuggerUrl; } catch (e) { await sleep(250); }
  }
  if (!wsUrl) throw new Error('no debugging port');
  ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', () => rej(new Error('ws'))); });
  const cdp = new CDP(ws);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const req = new Map();
  const done = [];
  cdp.on = (m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Network.requestWillBeSent') req.set(m.params.requestId, { url: m.params.request.url, t: m.params.timestamp });
    else if (m.method === 'Network.responseReceived') { const r = req.get(m.params.requestId); if (r) r.type = m.params.type, r.mime = m.params.response.mimeType; }
    else if (m.method === 'Network.loadingFinished') { const r = req.get(m.params.requestId); if (r) done.push({ ...r, bytes: m.params.encodedDataLength }); }
    else if (m.method === 'Network.loadingFailed') { const r = req.get(m.params.requestId); if (r) done.push({ ...r, bytes: 0, failed: true }); }
  };
  await cdp.send('Network.enable', {}, sessionId);
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Page.navigate', { url: URL_ }, sessionId);
  // a cold search too: type into the box the way a reader would
  await sleep(12000);
  await cdp.send('Runtime.evaluate', { expression: `(()=>{const i=document.getElementById('q');if(i){i.value='ايفون';i.dispatchEvent(new Event('input',{bubbles:true}));}return 1})()`, returnByValue: true }, sessionId);
  await sleep(12000);
  const by = {}, byType = {};
  let total = 0;
  for (const d of done) {
    const ty = d.type || 'Other';
    byType[ty] = byType[ty] || { n: 0, bytes: 0 };
    byType[ty].n++; byType[ty].bytes += d.bytes;
    const u = new URL(d.url);
    let k = u.host + u.pathname.replace(/\/[^/]*$/, '/');
    if (u.host.includes('mostafaheshameg')) {
      if (/\/chunks\/mp\/cp\//.test(u.pathname)) k = 'app: chunks/mp/cp/';
      else if (/\/chunks\/mp\//.test(u.pathname)) k = 'app: chunks/mp/';
      else if (/\/chunks\/p\//.test(u.pathname)) k = 'app: chunks/p/';
      else if (/\/chunks\//.test(u.pathname)) k = 'app: chunks/ (other)';
      else k = 'app: ' + u.pathname.replace(/\/[^/]*$/, '/');
    }
    by[k] = by[k] || { n: 0, bytes: 0 };
    by[k].n++; by[k].bytes += d.bytes; total += d.bytes;
  }
  console.log('cold visit to', URL_);
  console.log('requests:', done.length, '· bytes:', (total / 1048576).toFixed(2), 'MB');
  console.log('by type:');
  Object.entries(byType).sort((a, b) => b[1].bytes - a[1].bytes)
    .forEach(([k, v]) => console.log('  ' + k.padEnd(10) + String(v.n).padStart(5) + ' req  ' + (v.bytes / 1048576).toFixed(2) + ' MB  ' + (100 * v.bytes / total).toFixed(0) + '%'));
  console.log('by folder:');
  Object.entries(by).sort((a, b) => b[1].bytes - a[1].bytes).slice(0, 8)
    .forEach(([k, v]) => console.log('  ' + k.padEnd(38) + String(v.n).padStart(5) + ' req  ' + (v.bytes / 1048576).toFixed(2) + ' MB'));
  try { await cdp.send('Target.closeTarget', { targetId }); } catch (e) {}
} finally {
  try { if (ws) ws.close(); } catch (e) {}
  try { chrome.kill('SIGKILL'); } catch (e) {}
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
}

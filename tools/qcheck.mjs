import { spawn } from 'child_process';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const server = spawn('python3', ['-m', 'http.server', '8999', '--bind', '127.0.0.1'], { cwd: '/home/sandbox/repo', stdio: 'ignore' });
const CDP = 9533;
const chrome = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
  '--remote-debugging-port=' + CDP, '--user-data-dir=/tmp/qs-' + process.pid, 'about:blank'], { stdio: 'ignore' });
let ws;
try {
  let u = null;
  for (let i = 0; i < 40 && !u; i++) {
    try { u = (await (await fetch('http://127.0.0.1:' + CDP + '/json/version')).json()).webSocketDebuggerUrl; } catch (e) { await sleep(250); }
  }
  ws = new WebSocket(u);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', () => j(new Error('ws'))); });
  let id = 0; const pend = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const { res, rej } = pend.get(m.id); pend.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); } });
  const send = (method, params = {}, sessionId) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params, sessionId })); return new Promise((res, rej) => pend.set(i, { res, rej })); };
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Runtime.enable', {}, sessionId);
  await send('Page.enable', {}, sessionId);
  const R = async (ex) => { const r = await send('Runtime.evaluate', { expression: ex, returnByValue: true, awaitPromise: true }, sessionId); return r.result && r.result.value; };
  for (const q of ['iphone', 'ايفون', 'samsung', 'لاب توب']) {
    await send('Page.navigate', { url: 'http://127.0.0.1:8999/apps/laqta/?q=' + encodeURIComponent(q) + '&cb=' + Date.now() }, sessionId);
    await sleep(7000);
    const out = await R(`(()=>{const g=document.getElementById('gridcount');return (g?g.textContent.trim():'')+' | cards '+document.querySelectorAll('#grid .card[data-id]').length})()`);
    console.log(q, '->', out);
  }
} catch (e) { console.log('ERR', e.message); }
finally { try { server.kill('SIGKILL'); } catch (e) {} try { ws && ws.close(); } catch (e) {} try { chrome.kill('SIGKILL'); } catch (e) {} }

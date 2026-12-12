#!/usr/bin/env node
/* mkacc.mjs — build chunks/mp/acc.bin, the accessory-row bitset the search engine reads.

   The engine marks accessory rows by looking up ~50 words in the word index, one shard request
   per word on a cold first search. acc.bin answers the same question for every row in one 43 KB
   request. It must be generated in the same round as rows.bin: the file carries the row count it
   was built on, and the engine ignores any file whose count differs from pmap.rows.

   usage:
     node mkacc.mjs --root <chunks dir | https base> --engine <search.js> --out <mp/acc.bin>

   inputs
     --root    the built index directory (the one that holds mp/, s2/, s3/), or its https base
     --engine  the search.js being shipped; its QACCW list is the source of truth for the words
     --out     where to write the file, normally <root>/mp/acc.bin
     --only    optional comma list of words, for debugging only

   output
     the file, plus one JSON line on stdout:
     {"rows":N,"accRows":M,"pct":"12.0%","bytes":B,"md5":"…","words":K,"empty":[…]}
     exit 1 if any word never resolved (a missing shard would otherwise be written as "no rows")

   file layout
     "LQC1" (4 bytes) | rows as uint32 LE (4 bytes) | one bit per row, LSB first, ceil(rows/8) bytes
*/
import fs from 'fs';
import crypto from 'crypto';
import path from 'path';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const root = opt('root'), engine = opt('engine'), out = opt('out'), only = opt('only');
/* the id list and round this file was built on: verify_prices hands both in and refuses to
   publish when the echo disagrees with the index it just wrote */
const idmd5 = opt('idmd5', ''), round = opt('round', '');
if (!root || !engine || !out) {
  console.error('usage: mkacc.mjs --root <chunks dir|url> --engine <search.js> --out <acc.bin> [--only w1,w2]');
  process.exit(2);
}
const isURL = /^https?:/.test(root);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* the engine fetches zn + "/mp/<file>"; give it the same paths over http or from disk */
async function shim(url) {
  const u = String(url);
  try {
    if (isURL) {
      const r = await fetch(u);
      if (!r.ok) return { ok: false, status: r.status, json: async () => null, arrayBuffer: async () => null };
      const ab = await r.arrayBuffer(); const buf = Buffer.from(ab);
      return { ok: true, status: 200, json: async () => JSON.parse(buf.toString('utf8')), arrayBuffer: async () => ab };
    }
    /* the engine appends a cache-busting ?v=<build>: a file path must lose it */
    const p = u.split('?')[0];
    if (!fs.existsSync(p)) return { ok: false, status: 404, json: async () => null, arrayBuffer: async () => null };
    const b = fs.readFileSync(p);
    return { ok: true, status: 200, json: async () => JSON.parse(b.toString('utf8')),
             arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
  } catch (e) {
    return { ok: false, status: 500, json: async () => null, arrayBuffer: async () => null };
  }
}

const src = fs.readFileSync(engine, 'utf8') + ';return {LQ:LQ,Sh:Sh,ShWord:ShWord,ShRec:ShRec,j:j,QACCW:QACCW};';
const api = new Function('window', 'fetch', 'Date', 'performance', src)({}, shim, Date, { now: () => Date.now() });
api.LQ.root(root.replace(/\/$/, ''));
api.LQ.init();
for (let i = 0; i < 1200 && !api.LQ.state().ready; i++) await sleep(25);
if (!api.LQ.state().ready) { console.error('index never became ready: check --root'); process.exit(1); }

const pm = api.Sh.pmap;
const rows = pm.rows | 0;
const bits = new Uint8Array(Math.ceil(rows / 8));
const pend = () => Object.values(api.Sh.pend || {}).filter(Boolean).length;
const words = only ? only.split(',').map(s => s.trim()).filter(Boolean) : api.QACCW.slice();
const empty = [], stuck = [], gone = [], broken = [];

for (const w of words) {
  let al = null;
  for (let i = 0; i < 800; i++) { al = api.ShWord(api.j(w)); if (al !== null && pend() === 0) break; await sleep(10); }
  if (al === null) { stuck.push(w); continue; }
  /* a word no row carries has no postings: it is not part of this round's list at all */
  if (!al.length) { gone.push(w); continue; }
  for (const x of al) { const r = (x / 3) | 0; if (r < rows) bits[r >> 3] |= (1 << (r & 7)); }
}
/* the word list is built from the rows this round holds, not inherited from a round that still
   had them: a word no remaining row carries has no shard, and keeping it leaves the engine
   probing a dead word. A word the index DOES hold and still cannot resolve is a broken shard,
   and that stays fatal. */
for (const w of stuck) { const c = api.Sh.words && api.Sh.words[api.j(w)]; (c && c.length ? broken : gone).push(w); }
if (broken.length) { console.error('words never resolved (missing shard?):', broken.join(',')); process.exit(1); }
if (gone.length) console.error('words dropped (no row carries them this round):', gone.join(','));

/* grocery is never an accessory: the same rule the engine applies when it reads these bits, so
   the file and the engine cannot disagree about a supermarket shelf */
let groceryCleared = 0;
for (let r = 0; r < rows; r++) {
  if (!((bits[r >> 3] >> (r & 7)) & 1)) continue;
  try {
    const rc = api.ShRec(r * 3) || {};
    if (api.Sh.pmap && api.Sh.pmap.cats && api.Sh.pmap.cats[rc.cat] === 'grocery') {
      bits[r >> 3] &= ~(1 << (r & 7));
      groceryCleared++;
    }
  } catch (e) {}
}
if (groceryCleared) console.error('grocery rows cleared from acc.bin:', groceryCleared);

let accRows = 0;
for (let i = 0; i < bits.length; i++) { let b = bits[i]; while (b) { accRows += b & 1; b >>= 1; } }
const hdr = Buffer.alloc(8);
hdr.write('LQC1', 0, 'ascii');
hdr.writeUInt32LE(rows, 4);
const body = Buffer.concat([hdr, Buffer.from(bits)]);
fs.writeFileSync(out, body);
const status = {
  rows, accRows, pct: (accRows / rows * 100).toFixed(1) + '%', bytes: body.length,
  md5: crypto.createHash('md5').update(body).digest('hex'), words: words.length - gone.length, empty,
  idMd5: idmd5, round: round === '' ? 0 : parseInt(round, 10)
};
/* the sidecar carries the same facts next to the file, so a round can read back what the acc
   was built on without parsing the binary */
try {
  fs.writeFileSync(path.join(path.dirname(out), 'acc.json'), JSON.stringify(status) + '\n');
} catch (e) { console.error('acc.json sidecar not written:', e.message); }
console.log(JSON.stringify(status));

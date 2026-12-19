#!/usr/bin/env node
/* Every catalogue shard must decode, hold valid JSON, and add up to the number the manifest
   claims. Main 06:14 19/12: a writer bug put plain JSON into files named .br and the publish
   gates never looked inside them — a broken catalogue could have shipped to every reader.
   This gate reads the TREE that will ship, not anything held in memory.
   usage: node tools/gate_shards.mjs */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const CH = 'apps/laqta/chunks';
const fail = (m) => { console.log('FAIL ' + m); process.exit(1); };

const man = JSON.parse(fs.readFileSync(path.join(CH, 'manifest.json'), 'utf8'));
/* the shards are the catalogue; `total` is what the search index holds, which can be one row
   less when two identical offers fold together. The shard count must match counts.chunkRows. */
const expected = (man.counts && man.counts.chunkRows) ?? man.total ?? null;
const files = fs.readdirSync(CH).filter(f => /^c-.*\.json\.br$/.test(f)).sort();
if (!files.length) fail('no shards found in ' + CH);

/* a row the shop has withdrawn stays in the shard on purpose (`av:0` plus a gone_note) so the
   product page can still say it is gone; the index leaves it out, so the two counts only line up
   once those rows are taken off the shard side too. Counted, printed, never hidden. */
let rows = 0, bytes = 0, uncompressed = 0, gone = 0;
for (const f of files) {
  const p = path.join(CH, f);
  const buf = fs.readFileSync(p);
  bytes += buf.length;
  let txt;
  try { txt = zlib.brotliDecompressSync(buf).toString('utf8'); }
  catch (e) { fail(`${f}: not a brotli stream (${buf.length} bytes) — ${e.message}`); }
  let arr;
  try { arr = JSON.parse(txt); }
  catch (e) { fail(`${f}: decompressed but not valid JSON — ${e.message}`); }
  if (!Array.isArray(arr)) fail(`${f}: JSON is ${typeof arr}, not an array`);
  /* a shard whose compressed size is within 2% of its text is plain JSON wearing a .br name */
  if (buf.length > txt.length * 0.98) { uncompressed++; console.log(`  plain? ${f} ${buf.length}B vs ${txt.length}B text`); }
  rows += arr.length;
  for (const r of arr) if (r && (r.av === 0 || r.av === false)) gone++;
}
const stray = fs.readdirSync(CH).filter(f => /^c-.*\.json$/.test(f));
if (stray.length) fail('uncompressed shard files present: ' + stray.slice(0, 3).join(', '));
if (uncompressed) fail(`${uncompressed} shard(s) look uncompressed`);
const live = rows - gone;
console.log(`shards ${files.length} · rows ${rows} (${gone} withdrawn) · ${(bytes / 1048576).toFixed(1)} MB packed · manifest chunkRows ${expected} · indexed ${man.total}`);
if (expected !== null && live !== expected) fail(`shard rows ${live} (${rows} minus ${gone} withdrawn) ≠ manifest chunkRows ${expected} (${live - expected})`);
console.log('gate_shards OK');

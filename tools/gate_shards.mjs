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
/* Main 12:14 19/12: the data line reports unavailable products at the shops while the catalogue
   holds none — 972 Carrefour rows and not one marked. Either the line drops them before they
   reach us (fine: the reader never sees them) or the flag never lands (not fine: the page says
   «متوفر» on something that is gone). Counted on every publish so the answer stays visible. */
const goneBy = new Map();
for (const f of files) {
  const p = path.join(CH, f);
  const buf = fs.readFileSync(p);
  bytes += buf.length;
  /* Main 08:16 19/12: a shard was written as 0 bytes mid-round and every reader after it died
     on «brotli: decoder failed» — three steps later, in mkog.py, with no name in the message.
     A shard with no bytes, or too few to hold even one row, is a broken file: say which one. */
  if (buf.length < 64) fail(`${f}: ${buf.length} bytes — an empty or truncated shard (a writer was cut off mid-write)`);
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
  for (const r of arr) {
    if (!r) continue;
    if (r.av === 0 || r.av === false) {
      gone++;
      const st = String(r.s || '?');
      goneBy.set(st, (goneBy.get(st) || 0) + 1);
    }
  }
}
/* Main 08:30 19/12: print the smallest shard and its size every run — a shard that is small for
   no reason should be visible in the log before it becomes a failure. */
const smallest = files.map(f => [f, fs.statSync(path.join(CH, f)).size]).sort((a, b) => a[1] - b[1])[0];
if (smallest) console.log(`  smallest shard ${smallest[0]} ${smallest[1]} bytes`);
const stray = fs.readdirSync(CH).filter(f => /^c-.*\.json$/.test(f));
if (stray.length) fail('uncompressed shard files present: ' + stray.slice(0, 3).join(', '));
if (uncompressed) fail(`${uncompressed} shard(s) look uncompressed`);
/* Main 08:16 19/12: the shards ARE the catalogue and the index is what a reader can reach, so
   the two are checked against the numbers that describe each one:
     shards  = counts.chunkRows           (every row in the catalogue)
     index   = counts.chunkRows - withdrawn  (a withdrawn row has no slot)
   Subtracting the withdrawn rows from the shard side and comparing that to chunkRows was wrong:
   it failed a healthy tree by exactly the number of withdrawn rows. */
const live = rows - gone;
console.log(`shards ${files.length} · rows ${rows} (${gone} withdrawn) · ${(bytes / 1048576).toFixed(1)} MB packed · manifest chunkRows ${expected} · indexed ${man.total}`);
if (expected !== null && rows !== expected) fail(`shard rows ${rows} ≠ manifest chunkRows ${expected} (${rows - expected})`);
if (expected !== null && typeof man.total === 'number' && man.total !== live) fail(`index rows ${man.total} ≠ chunkRows ${expected} − ${gone} withdrawn = ${live} (${man.total - live})`);
{
  const top = [...goneBy.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (gone) console.log(`  out of stock: ${gone} row(s) · ${top.map(([k, n]) => k + ' ' + n).join(' · ')}`);
  else console.log('  out of stock: 0 rows — no row in the catalogue is marked unavailable (check the writer before trusting an availability number)');
}
console.log('gate_shards OK');

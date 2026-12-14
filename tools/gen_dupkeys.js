#!/usr/bin/env node
/* Ship the answer to «which rows are the same product» with the data. */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { dupKey } = require('./dupkey.js');

const UP = process.env.LAQTA_UP || 'apps/laqta/chunks';
const CH = UP, MP = path.join(UP, 'mp');

function readChunks() {
  const byId = new Map();
  for (const f of fs.readdirSync(CH).filter((x) => /^c-.*\.json\.br$/.test(x))) {
    let rows;
    try { rows = JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(path.join(CH, f))).toString('utf8')); }
    catch (e) { continue; }
    for (const r of rows) if (r && r.id) byId.set(r.id, r);
  }
  return byId;
}

const slots = fs.readFileSync(path.join(MP, 'slots.txt'), 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t')[0]);
const rows = readChunks();
console.log('slots', slots.length, 'rows with a title', rows.size);

const groupOf = new Map();
const ids = new Uint16Array(slots.length).fill(0xffff);
let next = 0, missing = 0, capped = 0;
for (let i = 0; i < slots.length; i++) {
  const r = rows.get(slots[i]);
  if (!r) { missing++; continue; }
  const k = dupKey(r);
  let g = groupOf.get(k);
  if (g === undefined) {
    if (next >= 0xfffe) { capped++; continue; }
    g = next++;
    groupOf.set(k, g);
  }
  ids[i] = g;
}
const buf = Buffer.alloc(slots.length * 2);
for (let i = 0; i < ids.length; i++) buf.writeUInt16LE(ids[i], i * 2);
fs.writeFileSync(path.join(MP, 'dupkeys.bin'), buf);

const perCat = new Map();
for (let i = 0; i < ids.length; i++) {
  if (ids[i] === 0xffff) continue;
  const r = rows.get(slots[i]);
  const c = (r && r.c) || 'other';
  if (!perCat.has(c)) perCat.set(c, new Set());
  perCat.get(c).add(ids[i]);
}
const summary = {};
for (const [c, s] of perCat) summary[c] = s.size;
console.log('groups', next, 'rows without a title', missing, 'over the 16-bit cap', capped);
console.log('products per section', JSON.stringify(summary));
console.log('dupkeys.bin', buf.length, 'bytes');

#!/usr/bin/env python3
"""Apply a store-id patch to the catalogue.

Two files, both written by the data agent:
  {mode:'upsert', label, remove:[id, ...]}          rows that go away (duplicates of a kept id)
  {mode:'upsert', label, rows:[{id, s, p, v}, ...]} rows that move to the store id that survives

Only `s` is written from the second file: the price and the timestamp in it are what the row
already said, and a merge must not move a price. Chunks are brotli-packed, so the patch is
written through the manifest's own `fbr` name and the manifest's `n` is recounted in the same
pass - a stale `n` is what let a regroup lose rows before.

usage: python3 tools/apply_storepatch.py --remove FILE [--reassign FILE]
"""
import json, os, sys

import brotli

CH = 'apps/laqta/chunks'
args = sys.argv[1:]
remove_file = reassign_file = None
i = 0
while i < len(args):
    if args[i] == '--remove':
        remove_file = args[i + 1]; i += 2
    elif args[i] == '--reassign':
        reassign_file = args[i + 1]; i += 2
    else:
        i += 1
if not remove_file and not reassign_file:
    sys.exit('give --remove FILE and/or --reassign FILE')

drop = set()
if remove_file:
    d = json.load(open(remove_file, encoding='utf-8'))
    drop = {x for x in (d.get('remove') or []) if x}
    print('remove file %s: %d ids' % (os.path.basename(remove_file), len(drop)))

move = {}
if reassign_file:
    d = json.load(open(reassign_file, encoding='utf-8'))
    for r in (d.get('rows') or []):
        if r.get('id') and r.get('s'):
            move[r['id']] = r['s']
    print('reassign file %s: %d rows -> %d store ids'
          % (os.path.basename(reassign_file), len(move), len(set(move.values()))))

man = json.load(open(os.path.join(CH, 'manifest.json'), encoding='utf-8'))
dropped = moved = 0
seen_drop, seen_move = set(), set()
files = 0
for c in man['chunks']:
    fn = c.get('fbr') or c['f']
    p = os.path.join(CH, fn)
    rows = json.loads(brotli.decompress(open(p, 'rb').read()).decode('utf-8'))
    out = []
    hit = False
    for r in rows:
        if not isinstance(r, dict):
            out.append(r); continue
        rid = r.get('id')
        if rid in drop:
            dropped += 1; seen_drop.add(rid); hit = True
            continue
        s = move.get(rid)
        if s and r.get('s') != s:
            r['s'] = s; moved += 1; seen_move.add(rid); hit = True
        out.append(r)
    if hit:
        files += 1
        blob = json.dumps(out, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        with open(p, 'wb') as fh:
            fh.write(brotli.compress(blob, quality=9, lgwin=24))
        c['n'] = len(out)

man['total'] = sum(c['n'] for c in man['chunks'])
json.dump(man, open(os.path.join(CH, 'manifest.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, separators=(',', ':'))
print('rows dropped %d of %d listed (missing %d) · store moved on %d rows of %d listed (missing %d)'
      % (dropped, len(drop), len(drop - seen_drop), moved, len(move), len(set(move) - seen_move)))
print('chunk files rewritten %d · manifest total %d · sum_n %d'
      % (files, man['total'], sum(c['n'] for c in man['chunks'])))

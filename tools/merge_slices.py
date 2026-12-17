#!/usr/bin/env python3
"""Ship each bucket's posting blocks as one file, so a cold search spends fewer requests.

Main 20:12 17/12: a cold search issued 90 slice requests for one query and 60 for the next, and
the time is the request count times the round trip, not the bytes. The postings of one bucket
arrive as 32 KB blocks (s2/<key>-0.bin, -1.bin, ...), one request each. This writes the same bytes
as one file per bucket (<key>.all.bin) and sets slices.merged in mp/pmap.json.

The engine reads both shapes (search.js ShSliceBlock): merged first when the map says so, the
per-block files as the fallback. Rollback is one line - drop slices.merged - and the old files are
never removed.

usage: python3 tools/merge_slices.py [--dry-run]
"""
import glob, json, os, re, sys

APP = 'apps/laqta'
CH = os.path.join(APP, 'chunks')
PM = os.path.join(CH, 'mp', 'pmap.json')
DRY = '--dry-run' in sys.argv

total_bytes = 0
buckets = 0
for d in ('s2', 's3'):
    base = os.path.join(CH, d)
    if not os.path.isdir(base):
        continue
    blocks = {}
    for f in glob.glob(os.path.join(base, '*-*.bin')):
        m = re.match(r'^(.*)-(\d+)\.bin$', os.path.basename(f))
        if not m:
            continue
        blocks.setdefault(m.group(1), {})[int(m.group(2))] = f
    for key, parts in blocks.items():
        ns = sorted(parts)
        if ns != list(range(len(ns))):
            print('  skip %s/%s: blocks %s are not 0..N' % (d, key, ns[:6]))
            continue
        out = os.path.join(base, key + '.all.bin')
        size = sum(os.path.getsize(parts[n]) for n in ns)
        buckets += 1
        total_bytes += size
        if DRY:
            continue
        with open(out, 'wb') as fh:
            for n in ns:
                with open(parts[n], 'rb') as src:
                    fh.write(src.read())

print('buckets %d · %.1f MB merged' % (buckets, total_bytes / 1048576.0))
if DRY:
    sys.exit(0)

pm = json.load(open(PM, encoding='utf-8'))
sl = pm.get('slices') or {}
if not sl.get('block'):
    print('pmap has no slices.block: the engine would never read the merged files')
    sys.exit(1)
sl['merged'] = True
pm['slices'] = sl
json.dump(pm, open(PM, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('pmap: slices.merged = true')

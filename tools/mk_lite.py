#!/usr/bin/env python3
"""Write the two files the first screen actually needs.

The published manifest carried every bookkeeping map the pipeline keeps (audStore, storeOf,
storeChunks, search, ...): 1.17 MB decoded, of which the app reads two keys, counts.cat and
counts.store. The feed carried the same bookkeeping plus 1,341 items, and the home grid shows
forty at a time. So the page paid ~600 KB of transfer for numbers nothing on it asks for.

manifest-lite.json  {updated, total, cats, stores, counts:{cat, store}}
feed-lite.json      {updated, total, items[0:240]}

The full files stay where they are: the pipeline and the checks read them.
"""
import json, os

CH = 'apps/laqta/chunks'
APP = 'apps/laqta'

man = json.load(open(os.path.join(CH, 'manifest.json'), encoding='utf-8'))
c = man.get('counts') or {}
# Main 09:10 18/12: the first screen pays for this file before it can draw. Three fields on every
# store were dead weight, measured on 18/12: `n` is byte-identical to `sn` for all 1,173 stores,
# `count` equals `rows` for 1,171, and `desc` is read nowhere in the page. counts.store was the
# same number as stores[].count for all 1,173, so the page rebuilds that map itself.
_STRIP = ('n', 'rows', 'desc')
_stores = []
for _s in (man.get('stores') or []):
    if not isinstance(_s, dict):
        continue
    _stores.append({k: v for k, v in _s.items() if k not in _STRIP})
lite = {
    'updated': man.get('updated'),
    # Main 15:22 19/12: `total` is the sum of the sections the app actually shows. It was the
    # shard count (497,211) while the sections added up to 497,195, and the 16 hidden
    # out-of-stock rows made the header disagree with the chips by exactly those 16 — two
    # numbers for the same thing on one screen. A row that is hidden is not counted.
    # counts.outOfStock stays as its own number, for watching, not for the total.
    'total': sum((((man.get('counts') or {}).get('cat')) or {}).values()) or (man.get('counts') or {}).get('chunkRows') or man.get('total'),
    'cats': man.get('cats') or [],
    'stores': _stores,
    # storeDistinct: the denominator of a store's counter (products, not rows). It was missing here,
    # so the app never saw it and every store counter said rows («2 من 76» over 24 cards)
    'counts': {'cat': c.get('cat') or {}, 'storeDistinct': c.get('storeDistinct') or {}},
}
out_man = os.path.join(CH, 'manifest-lite.json')
json.dump(lite, open(out_man, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

# --- band counts, computed here so the page never has to count at tap time ---------------
# The chips are the quintile edges of a section's prices, rounded the same way the page rounds
# them (niceEdge). Counting how many rows sit in each band takes one pass over the catalogue and
# saves the page a 48-request binary search on every tap.
import glob, brotli

def nice_edge(v):
    if not (v > 0):
        return 0
    if v < 100:
        return int(-(-v // 10) * 10)
    if v < 1000:
        return int(-(-v // 50) * 50)
    if v < 10000:
        return int(-(-v // 500) * 500)
    return int(-(-v // 5000) * 5000)

by_cat = {}
# Main 17:11 18/12: the product sheet said «آخر تحقق النهاردة» on rows frozen since 10 December,
# because the row carried no date of its own and the page fell back to the file's. Every row's own
# stamp is collected here and written onto the feed item, so the sheet can tell the truth or say
# nothing at all.
rowv = {}
for f in sorted(glob.glob(os.path.join(CH, 'c-*.json.br'))):
    try:
        rows = json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8'))
    except Exception:
        continue
    for r in rows:
        if not isinstance(r, dict):
            continue
        _v = r.get('last_verified') or r.get('v')
        if _v:
            rowv[r.get('id')] = str(_v)
        c = r.get('c')
        p = r.get('p')
        if not c or not isinstance(p, (int, float)) or p <= 0:
            continue
        by_cat.setdefault(c, []).append(float(p))

bands = {}
for c, ps in by_cat.items():
    ps.sort()
    n = len(ps)
    if n < 200:
        continue
    q = lambda f: ps[min(n - 1, max(0, int(round((n - 1) * f))))]
    edges = sorted(set(nice_edge(q(f)) for f in (0.2, 0.4, 0.6, 0.8)))
    edges = [e for e in edges if e > 0]
    if len(edges) < 2:
        continue
    counts = []
    prev = 0
    for e in edges:
        counts.append(sum(1 for v in ps if prev <= v < e))
        prev = e
    counts.append(sum(1 for v in ps if v >= prev))
    bands[c] = {'edges': edges, 'counts': counts}
lite['bands'] = bands
# the manifest was already written above, before the bands existed: write it again with them
json.dump(lite, open(out_man, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('bands:', ', '.join('%s %d bands %s' % (c, len(bands[c]['edges']) + 1, bands[c]['counts']) for c in sorted(bands))[:300])

feed = json.load(open(os.path.join(APP, 'feed.json'), encoding='utf-8'))
items = (feed.get('items') or [])[:240]
for _it in items:
    _v = rowv.get(_it.get('id')) or _it.get('last_verified')
    if _v:
        _it['v'] = _v
        _it['last_verified'] = str(_v)
fl = {'updated': feed.get('updated'), 'total': feed.get('total'), 'items': items}
out_feed = os.path.join(APP, 'feed-lite.json')
json.dump(fl, open(out_feed, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

kb = lambda p: round(os.path.getsize(p) / 1024, 1)
print('lite: manifest %s KB (full %s) · feed %s KB / %d items (full %s)' % (
    kb(out_man), kb(os.path.join(CH, 'manifest.json')), kb(out_feed), len(items), kb(os.path.join(APP, 'feed.json'))))

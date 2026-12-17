#!/usr/bin/env python3
"""A search fetches a whole store page to draw one card, and a page is 255 rows (~18 KB gzipped).

Main 22:15 17/12: «ايفون» cost 65-68 page fetches ~1.2 MB to draw 40 cards, and that - not the
request count - is the six seconds. This writes, for one store only, the same records split into
40-row chunks (cq-<store>-<page>-<n>.json), so a card costs its own chunk instead of the page.
Rows are untouched: a row still points at (page, pos), and pos//40 names the chunk while pos%40
names the record inside it. The page files stay, so browse and the product link read what they
read before.

usage: python3 tools/split_cp.py --store jumia [--rows 40]
"""
import argparse, json, os

ap = argparse.ArgumentParser()
ap.add_argument('--store', required=True)
ap.add_argument('--rows', type=int, default=40)
a = ap.parse_args()

CP = 'apps/laqta/chunks/mp/cp'
PM = 'apps/laqta/chunks/mp/pmap.json'
pages = sorted(f for f in os.listdir(CP) if f.startswith('cp-' + a.store + '-') and f.endswith('.json'))
if not pages:
    raise SystemExit('no page files for %s' % a.store)

made = 0
records = 0
for f in pages:
    recs = json.load(open(os.path.join(CP, f), encoding='utf-8'))
    page = f[len('cp-' + a.store + '-'):-len('.json')]
    records += len(recs)
    for i in range(0, len(recs), a.rows):
        chunk = recs[i:i + a.rows]
        out = os.path.join(CP, 'cq-%s-%s-%d.json' % (a.store, page, i // a.rows))
        json.dump(chunk, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        made += 1

# the split list lives in search.js (ShCPSPLIT), not in pmap: the engine's init walks that map and
# refused an unknown key, which took the whole index down (found the hard way at 22:17).
print('%s: %d pages, %d records -> %d chunk files of %d' % (a.store, len(pages), records, made, a.rows))
print('add "%s":1 to ShCPSPLIT in apps/laqta/search.js if it is not there yet' % a.store)

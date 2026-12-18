#!/usr/bin/env python3
"""Rebuild chunks/first.json from the current chunks, as part of the publish.

Main 16:55 18/12: first.json still carried Jumia prices from 10 December while the catalogue had
been corrected, because the only writer was tools/verify_prices.py, which the publish never runs.
A frozen file built before the merge stays wrong for ever — so this reads the chunks that publish
has just packed and writes the same selection verify_prices documents: the biggest discounts per
section (15% or more), 24 rows each, which is what the grid paints before the catalogue arrives.
"""
import brotli, glob, json, os

CH = 'apps/laqta/chunks'
PER = 24
by = {}
for path in sorted(glob.glob(os.path.join(CH, 'c-*.json.br'))):
    try:
        rows = json.loads(brotli.decompress(open(path, 'rb').read()))
    except Exception:
        continue
    for r in rows:
        cat = r.get('c') or ''
        if not cat:
            continue
        try:
            p = float(r.get('p'))
            o = float(r.get('o')) if r.get('o') is not None else None
        except Exception:
            continue
        if not o or o <= p:
            continue
        pct = round((o - p) / o * 100)
        if pct < 15:
            continue
        by.setdefault(cat, []).append((pct, r))

out = []
for cat in sorted(by):
    cur = sorted(by[cat], key=lambda x: (-x[0], str(x[1].get('id') or '')))[:PER]
    out.extend(r for _, r in cur)

path = os.path.join(CH, 'first.json')
json.dump(out, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('first.json rows: %d · %s KB' % (len(out), round(os.path.getsize(path) / 1024, 1)))

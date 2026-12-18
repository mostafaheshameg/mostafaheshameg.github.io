#!/usr/bin/env python3
"""Merge JForce affiliate links into apps/laqta/aff.json.

Main 11:13 18/12: every purchase through laqta must count, and JForce hands out a short jmia.io
link per product. Main 12:15 18/12: JForce also issues one link for a whole section or a whole
official shop, and a single section link covers thousands of rows.

The file keeps its original shape — sku → link — and carries the two wider maps under
__categories and __stores, which cannot collide with a numeric sku. Each delivery arrives as
/downloads/jforce-links-<date>-<id>.json and may contain:

    [{"sku": "135167181", "url": "https://jmia.io/TsRP5Ld"}]                      (today's shape)
    [{"type": "product",  "sku": "...", "url": "..."}]
    [{"type": "category", "cat": "fashion", "url": "..."}]
    [{"type": "store",    "store": "jumia", "url": "..."}]

A row without `type` and with a sku is a product. Merging is idempotent and never replaces a link
that is already there: a short link that has already been shared must not change under a
reader's finger.
"""
import glob
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AFF = os.path.join(ROOT, 'apps/laqta/aff.json')
INBOX = os.path.join(ROOT, 'inbox')
PATTERNS = [
    '/downloads/jforce-links-*.json',
    os.path.join(INBOX, 'jforce-links-*.json'),
]

try:
    aff = json.load(open(AFF, encoding='utf-8'))
except Exception:
    aff = {}
if not isinstance(aff, dict):
    aff = {}
cats = aff.get('__categories')
if not isinstance(cats, dict):
    cats = {}
stores = aff.get('__stores')
if not isinstance(stores, dict):
    stores = {}

before = len(aff)
added_p = added_c = added_s = 0
files = []
# sku -> why: its link opens a section page, not a product (Main 20:26 18/12)
DROP = {'134153679'}
dropped = set()

for pat in PATTERNS:
    files.extend(sorted(glob.glob(pat)))

for f in files:
    try:
        rows = json.load(open(f, encoding='utf-8'))
    except Exception:
        continue
    if isinstance(rows, dict):
        rows = rows.get('links') or rows.get('items') or []
    for r in rows:
        if not isinstance(r, dict):
            continue
        url = str(r.get('url') or '').strip()
        if 'jmia.io' not in url:
            continue
        kind = str(r.get('type') or '').strip().lower()
        if not kind:
            kind = 'product' if r.get('sku') else ''
        if kind == 'product':
            sku = str(r.get('sku') or '').strip()
            # Main 20:26 18/12: a delivery can carry a sku that is dead on the shop. Editing the
            # raw delivery file is not the answer - it comes back with the next merge - so a dead
            # sku is named here once and never enters aff.json again.
            if sku in DROP:
                dropped.add(sku)
                continue
            if sku and sku not in aff:
                aff[sku] = url
                added_p += 1
        elif kind == 'category':
            cat = str(r.get('cat') or r.get('category') or '').strip()
            if cat and cat not in cats:
                cats[cat] = url
                added_c += 1
        elif kind == 'store':
            st = str(r.get('store') or r.get('s') or '').strip()
            if st and st not in stores:
                stores[st] = url
                added_s += 1

if cats:
    aff['__categories'] = cats
if stores:
    aff['__stores'] = stores

# a sku already sitting in the map from an earlier round goes too, not only the ones in the files
for _sku in list(DROP):
    if aff.pop(_sku, None) is not None:
        dropped.add(_sku)

if added_p or added_c or added_s or dropped:
    json.dump(aff, open(AFF, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)

print('aff.json: %d product links (+%d) · %d categories (+%d) · %d stores (+%d) · %d files'
      % (sum(1 for k in aff if not k.startswith('__')), added_p,
         len(cats), added_c, len(stores), added_s, len(files)))

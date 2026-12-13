#!/usr/bin/env python3
"""Write apps/laqta/chunks/new.json — the rows first seen today, for the «جديد النهاردة» chip.

«جديد النهاردة» means the row itself is new to the catalogue today: its `v` (the moment the
pipeline first saw the product) falls on today's date in Cairo time. It is not the same as
`last_verified`: a price re-check today updates last_verified on rows that have been on the
site for days, and calling those new would be a lie on the chip.

The chip needs ids, not a browse list: the set is small (hundreds), so the page can fetch the
ids, resolve each to its slot in the row table and draw the cards. An id with no slot cannot
be drawn, so those are dropped here instead of disappearing silently in the browser.

usage: python3 tools/gen_new_today.py [--date YYYY-MM-DD]
"""
import brotli, datetime, glob, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CH = os.path.join(ROOT, 'apps/laqta/chunks')
OUT = os.path.join(CH, 'new.json')

try:
    from zoneinfo import ZoneInfo
    today = datetime.datetime.now(ZoneInfo('Africa/Cairo')).strftime('%Y-%m-%d')
except Exception:
    today = datetime.datetime.utcnow().strftime('%Y-%m-%d')
for i, a in enumerate(sys.argv):
    if a == '--date' and i + 1 < len(sys.argv):
        today = sys.argv[i + 1]

slots = set()
with open(os.path.join(CH, 'mp/slots.txt'), encoding='utf-8') as fh:
    for line in fh:
        line = line.strip()
        if line:
            slots.add(line.split('\t', 1)[0])   # slots.txt is id<TAB>store

rows = {}
for f in sorted(glob.glob(os.path.join(CH, 'c-*.json.br'))):
    with open(f, 'rb') as fh:
        data = json.loads(brotli.decompress(fh.read()))
    for r in data:
        i = r.get('id')
        if not i:
            continue
        v = (r.get('v') or '')[:10]
        if v < today:          # ISO dates sort as text
            continue
        if i not in slots:     # no row-table slot: the card could not be drawn
            continue
        rows[i] = r

cats = {}
for r in rows.values():
    cats[r['c']] = cats.get(r['c'], 0) + 1

body = {
    'd': today,
    'n': len(rows),
    'cats': cats,
    'ids': sorted(rows),
}
tmp = OUT + '.tmp'
with open(tmp, 'w', encoding='utf-8') as fh:
    json.dump(body, fh, ensure_ascii=False, separators=(',', ':'))
os.replace(tmp, OUT)

# the cards themselves, in the shape the page's own card renderer takes: the shelf is drawn from
# this file, not from the engine. The engine's id table does not know the catalogue's ids (every
# one of the day's 276 ids came back from LQ.slotOf as -1), so a shelf built on it drew the boot
# cards under a counter that promised today's rows. A self-contained file cannot drift like that.
CARDS = os.path.join(CH, 'new-cards.json')
items = []
for i in sorted(rows):
    r = rows[i]
    items.append({'id': i, 't': r.get('t') or '', 'p': r.get('p') or 0, 'o': r.get('o') or None,
                  'img': r.get('img') or '', 'u': r.get('u') or '', 's': r.get('s') or '',
                  'c': r.get('c') or '', 'last_verified': r.get('last_verified') or r.get('v') or ''})
tmp = CARDS + '.tmp'
with open(tmp, 'w', encoding='utf-8') as fh:
    json.dump({'d': today, 'n': len(items), 'items': items}, fh, ensure_ascii=False, separators=(',', ':'))
os.replace(tmp, CARDS)
print('new-cards.json', len(items), 'cards', round(os.path.getsize(CARDS) / 1024, 1), 'KB')
print('new.json', today, len(rows), 'rows', round(os.path.getsize(OUT) / 1024, 1), 'KB',
      json.dumps(cats, ensure_ascii=False, sort_keys=True))

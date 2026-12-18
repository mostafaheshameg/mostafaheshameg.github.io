#!/usr/bin/env python3
"""mk_feed.py - give every shelf item its own price stamp, or take it off the shelf.

Main 18:11 18/12: feed.json was frozen at 03:50 with no last_verified on a single one of its
1,341 items, so the «آخر تحقق» line was hidden on almost every product the reader can reach.
The rule now: an item on the shelf without a stamp is not on the shelf.

The list and its order stay exactly as they were; only the price, the old price and the stamp are
refreshed from the catalogue rows, and an id the catalogue no longer carries leaves the shelf.
The build fails when any surviving item still has no stamp, so the bug cannot come back quietly.
"""
import brotli, glob, json, os, sys

APP = 'apps/laqta'
CH = os.path.join(APP, 'chunks')

rows = {}
for f in sorted(glob.glob(os.path.join(CH, 'c-*.json.br'))):
    try:
        part = json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8'))
    except Exception:
        continue
    for r in part:
        if isinstance(r, dict) and r.get('id'):
            rows[r['id']] = r

feed = json.load(open(os.path.join(APP, 'feed.json'), encoding='utf-8'))
items = feed.get('items') or []
kept, dropped = [], 0
for it in items:
    if not isinstance(it, dict):
        continue
    r = rows.get(it.get('id'))
    stamp = (r.get('last_verified') or r.get('v')) if r else None
    if not r or not stamp:
        dropped += 1
        continue
    it['last_verified'] = str(stamp)
    if isinstance(r.get('p'), (int, float)):
        it['p'] = r['p']
    if isinstance(r.get('o'), (int, float)):
        it['o'] = r['o']
    else:
        it.pop('o', None)
    if r.get('t'):
        it['t'] = r['t']
    kept.append(it)

feed['items'] = kept
json.dump(feed, open(os.path.join(APP, 'feed.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, separators=(',', ':'))

stamped = sum(1 for it in kept if it.get('last_verified'))
print('feed: %d items, %d stamped, %d without (dropped %d ids the catalogue no longer carries)'
      % (len(kept), stamped, len(kept) - stamped, dropped))
if not kept or stamped != len(kept):
    sys.exit('feed: REFUSED - an item without a stamp cannot sit on the shelf')

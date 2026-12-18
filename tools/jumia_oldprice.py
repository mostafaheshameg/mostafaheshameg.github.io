#!/usr/bin/env python3
"""Drop the struck-through old price from Jumia rows whose price was not confirmed today.

Main 15:41 18/12: a sample of six Jumia rows all had a price that disagreed with the live page
(499→674, 340→380, 31→39, 240→219, 259→334.99). The old price `o` travels with the row, so every
discount badge built from it claims a drop against a number nobody verified. One true price beats
two prices where one is a lie.

`last_verified` is stale on rows that are fine, so it cannot be the test on its own; the reference
is the day the catalogue was last built. A row whose `last_verified` falls on that day keeps its
old price and its badge; every other Jumia row loses `o` (the price itself stays).

usage: python3 tools/jumia_oldprice.py [--dry-run]
"""
import brotli, glob, json, os, sys
from datetime import datetime, timezone, timedelta

DRY = '--dry-run' in sys.argv
CH = 'apps/laqta/chunks'
DSC = 'apps/laqta/dsc'
CAIRO = timezone(timedelta(hours=2))
TODAY = datetime.now(CAIRO).strftime('%Y-%m-%d')

man = json.load(open(os.path.join(CH, 'manifest.json'), encoding='utf-8'))
built = str(man.get('updated') or '')[:10] or TODAY


def fresh(row):
    raw = str(row.get('last_verified') or row.get('v') or '')[:10]
    return bool(raw) and raw >= built


touched = 0
files = 0
for path in sorted(glob.glob(os.path.join(CH, 'c-*.json.br'))):
    try:
        rows = json.loads(brotli.decompress(open(path, 'rb').read()))
    except Exception:
        continue
    changed = False
    for r in rows:
        if str(r.get('s')) != 'jumia':
            continue
        if r.get('o') in (None, 0, ''):
            continue
        if fresh(r):
            continue
        r['o'] = None
        touched += 1
        changed = True
    if changed:
        files += 1
        if not DRY:
            with open(path, 'wb') as fh:
                fh.write(brotli.compress(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode('utf-8'), quality=9))

print('jumia old price removed on %d rows in %d files (built %s)%s' % (touched, files, built, ' [dry run]' if DRY else ''))

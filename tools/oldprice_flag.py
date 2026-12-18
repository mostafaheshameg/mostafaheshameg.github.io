#!/usr/bin/env python3
"""oldprice_flag.py - a row whose old price was never read does not get to claim a discount.

Main 19:09 18/12: the test is the SOURCE of the read, not its age. `price_unverified` marks a row
whose price came from a read that carried no old price, or a row nothing read this round. A row
carrying that flag loses `o` here, whatever shop it came from: the site then has no discount
claim to print, and the reader still sees the price and its «آخر تحقق» date.

Age is not a condition. Only 352 of 496,769 rows are stamped inside 24 hours; gating discounts on
age would take the discount off 99.8% of the catalogue, which is worse for the reader than an old
discount that shows its own date.

usage: python3 tools/oldprice_flag.py [--dry-run]
"""
import brotli, glob, json, os, sys

DRY = '--dry-run' in sys.argv
CH = 'apps/laqta/chunks'

touched = 0
stripped = 0
files = 0
for f in sorted(glob.glob(os.path.join(CH, 'c-*.json.br'))):
    try:
        rows = json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8'))
    except Exception:
        continue
    changed = False
    for r in rows:
        if not isinstance(r, dict):
            continue
        if r.get('price_unverified'):
            touched += 1
            if r.get('o') is not None:
                r['o'] = None
                stripped += 1
                changed = True
    if changed:
        files += 1
        if not DRY:
            open(f, 'wb').write(brotli.compress(
                json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode('utf-8'),
                quality=9, lgwin=24))

print('oldprice_flag: %d flagged rows · %d old prices removed · %d files%s'
      % (touched, stripped, files, ' (dry run)' if DRY else ''))

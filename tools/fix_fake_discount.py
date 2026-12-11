#!/usr/bin/env python3
"""fix_fake_discount.py - a row whose current price is at or above its struck-through price.

A shop that raises its prices leaves the old «before» price behind: the row then advertises a
discount it does not offer, and a negative one at worst. The row keeps the price the shop shows
and loses the fake comparison (o = p, pct = 0), so it can never rank in a discount section.

Files are written one at a time and each write is followed by a read-back, because a killed run
once left a zero-byte chunk behind. Run it in groups: --glob 'c-a*' then 'c-b*' …

usage: python3 tools/fix_fake_discount.py --glob 'c-a*' [--glob ...]
"""
import argparse, glob, json, os, brotli

ap = argparse.ArgumentParser()
ap.add_argument('--glob', action='append', default=[])
ap.add_argument('--chunks', default='apps/laqta/chunks')
a = ap.parse_args()
pats = a.glob or ['c-*']
files = []
for p in pats:
    files += sorted(glob.glob(os.path.join(a.chunks, p + '.json.br')))
seen = set()
fixed = 0
touched = 0
for f in files:
    if f in seen:
        continue
    seen.add(f)
    rows = json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8'))
    ch = 0
    for r in rows:
        if not isinstance(r, dict):
            continue
        p, o = r.get('p'), r.get('o')
        if p is None or o is None:
            continue
        try:
            pf, of = float(p), float(o)
        except Exception:
            continue
        if of > 0 and pf >= of:
            r['o'] = r['p']
            r['pct'] = 0
            ch += 1
    if not ch:
        continue
    blob = brotli.compress(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode('utf-8'))
    tmp = f + '.tmp'
    with open(tmp, 'wb') as fh:
        fh.write(blob)
    os.replace(tmp, f)
    back = json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8'))
    if len(back) != len(rows):
        raise SystemExit('read-back mismatch on %s' % f)
    fixed += ch
    touched += 1
print('rows fixed', fixed, 'files written', touched)

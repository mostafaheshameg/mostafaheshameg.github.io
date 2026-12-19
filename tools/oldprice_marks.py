#!/usr/bin/env python3
"""Mark the rows whose struck price is the shop's permanent decoration, not a real old price.

Main 04:16 19/12: ofive, dstore, iravin and tiehou set compare_at_price to a fixed multiple of the
price on every variant, so the «خصم» they show is on all year. Main 06:06: the mark is a STORE
rule, not a row flag — a flag on today's rows is gone with the next refresh, while a store list is
recomputed every build. Main 04:16: a store is suppressed automatically when 80% or more of its
rows with an old price sit on the same o/p ratio (5% tolerance), so a fifth shop with the same
habit is caught without anyone noticing it.

The raw `o` stays in the row (Main 03:59: never delete the value, we may re-read it). The row gets
`ob: 1` and the page treats it like an unconfirmed price: real price only, no badge, no saving.

usage: python3 tools/oldprice_marks.py [--dry]
"""
import glob, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import jsonbr

CH = 'apps/laqta/chunks'
PEAK_SHARE = 0.20   # Main 06:15 19/12: a peak must cover 20% of the store's old-priced rows
TOL = 0.05          # a row is on the peak when its ratio is within 5% of it
FLOOR = 2.0         # Main 06:07: and the peak itself must be 2x or more. Under that it is an
                    # ordinary «كان بكام» (1.11-1.67x), and stripping it would cost 40,174 healthy
                    # rows. Main 06:15: no manual list any more — one rule for every store.


def ratio(r):
    p, o = r.get('p'), r.get('o')
    if not isinstance(p, (int, float)) or not isinstance(o, (int, float)):
        return None
    if p <= 0 or o <= 0 or o <= p:
        return None
    return o / p


def main():
    dry = '--dry' in sys.argv
    files = sorted(glob.glob(os.path.join(CH, 'c-*.json.br')))
    rows = []
    for f in files:
        try:
            rows.append((f, jsonbr.load(f)))
        except Exception as e:
            print('skip', f, e)
    per = {}
    for f, rs in rows:
        for r in rs:
            s = str(r.get('s') or '')
            x = ratio(r)
            if not x:
                continue
            d = per.setdefault(s, {})
            d[round(x, 2)] = d.get(round(x, 2), 0) + 1
    suppressed = {}
    for s, d in per.items():
        total = sum(d.values())
        if not total:
            continue
        peaks = sorted([k for k, n in d.items() if k >= FLOOR and n / total >= PEAK_SHARE])
        if peaks:
            suppressed[s] = (peaks, [d[k] / total for k in peaks], total)
    print('suppressed stores: %d' % len(suppressed))
    marked = 0
    for f, rs in rows:
        touched = 0
        for r in rs:
            s = str(r.get('s') or '')
            want = 0
            if s in suppressed:
                x = ratio(r)
                if x is not None:
                    peaks = suppressed[s][0]
                    if any(abs(x - k) <= k * TOL for k in peaks):
                        want = 1
            # Main 06:17 19/12: the store rule ADDS to the pipeline's own flag, never replaces it.
            if r.get('obp'):
                want = 1
            if want and r.get('ob') != 1:
                r['ob'] = 1
                touched += 1
                marked += 1
            elif not want and 'ob' in r:
                r.pop('ob', None)
                touched += 1
        if touched and not dry:
            # jsonbr.dump takes the BASE name: handed a '.br' path it takes the plain-JSON branch
            # and writes uncompressed bytes into a file every reader then fails to decode (19/12
            # 06:10, chunks truncated). Pass the name without the suffix.
            base = f[:-3] if f.endswith('.br') else f
            blob = json.dumps(rs, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
            import brotli
            with open(base + '.br', 'wb') as fh:
                fh.write(brotli.compress(blob, quality=6))   # quality 9 on 12 MB chunks blew the run limit
    for s, (peaks, shares, total) in sorted(suppressed.items(), key=lambda kv: -kv[1][2]):
        print('  %-12s %-28s of %5d old-priced rows' % (s, ', '.join('%.2fx@%.0f%%' % (k, sh * 100) for k, sh in zip(peaks, shares)), total))
    print('rows marked ob: %d%s' % (marked, ' [dry]' if dry else ''))


if __name__ == '__main__':
    main()

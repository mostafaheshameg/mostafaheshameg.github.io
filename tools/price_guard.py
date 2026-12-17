#!/usr/bin/env python3
"""Hold a price the catalogue cannot back up.

Main 17:31 17/12: 40 rows in 2b went live at exactly 99.00 with no discount, the number of 2b
rows at 99 jumped 26 -> 66, and the card file cp-2b-0.json holds no 99 item. The rows he saw are
phone cases whose struck price is 767-1,099 and whose price is now 99 with pct 0: a 90% drop with
no badge is a broken read far more often than an offer.

What can be checked, and what cannot:
  * the card pages (mp/cp/cp-<store>-<page>.json) carry id, title, image, url and the struck
    price `o` - they carry no price at all (the price lives in the row table), so «the price is
    not in the card file» cannot be tested there;
  * the row's own current price is the last price the catalogue recorded, so a drop below 20% of
    it is testable, and it is what catches the 99 case.

So a price is held when it is not a number, is not positive, drops below 20% of the row's current
price, or leaves a struck price more than four times the price with no discount to show for it.

usage:
  python3 tools/price_guard.py --ids FILE [--json OUT]   # check a refresh file before applying
  python3 tools/price_guard.py --audit [--json OUT]      # audit every catalogue row
"""
import glob, json, os, sys

DROP = 0.20          # below 20% of the last recorded price is a hold, not an offer
STRUCK = 4.0         # a struck price 4x the price needs a badge, or it is a wrong struck price


def verdict(new_price, last_price=None, o=None, pct=None):
    """None when the price may publish, otherwise the reason to hold it."""
    try:
        np_ = round(float(new_price), 2)
    except Exception:
        return 'price is not a number'
    if np_ <= 0:
        return 'price is zero'
    try:
        lp = round(float(last_price), 2) if last_price not in (None, '') else None
    except Exception:
        lp = None
    if lp and lp > 0 and np_ < DROP * lp:
        return 'drops to %.2f from %.2f' % (np_, lp)
    try:
        oo = round(float(o), 2) if o not in (None, '') else None
    except Exception:
        oo = None
    try:
        pc = int(float(pct)) if pct not in (None, '') else None
    except Exception:
        pc = None
    if oo and oo > STRUCK * np_ and not pc:
        return 'struck price %.2f is %dx the price %.2f with no discount' % (oo, int(oo / np_), np_)
    return None


def check_rows(rows, out=None):
    holds = []
    for r in rows or []:
        if not isinstance(r, dict) or not r.get('id'):
            continue
        why = verdict(r.get('p'), r.get('old') if r.get('old') is not None else r.get('last'),
                      r.get('o'), r.get('pct'))
        if why:
            holds.append({'id': r['id'], 'store': r.get('s') or r.get('store'),
                          'price': r.get('p'), 'old': r.get('o'), 'why': why})
    if out:
        json.dump(holds, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return holds


def catalogue_rows():
    import brotli
    for f in sorted(glob.glob('apps/laqta/chunks/c-*.json') + glob.glob('apps/laqta/chunks/c-*.json.br')):
        try:
            if f.endswith('.br'):
                rows = json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8'))
            else:
                rows = json.load(open(f, encoding='utf-8'))
        except Exception:
            continue
        for r in rows:
            if isinstance(r, dict):
                yield r


def main():
    args = sys.argv[1:]
    out = args[args.index('--json') + 1] if '--json' in args else None
    if '--ids' in args:
        src = args[args.index('--ids') + 1]
        d = json.load(open(src, encoding='utf-8'))
        rows = d.get('rows') if isinstance(d, dict) else d
        holds = check_rows(rows, out)
        print('held %d of %d' % (len(holds), len(rows or [])))
        for h in holds[:10]:
            print('  ', h['id'], h.get('store'), h['price'], '-', h['why'])
        return

    holds, n = [], 0
    per = {}
    for r in catalogue_rows():
        n += 1
        why = verdict(r.get('p'), None, r.get('o'), r.get('pct'))
        if why:
            holds.append({'id': r.get('id'), 'store': r.get('s'), 'price': r.get('p'), 'o': r.get('o'), 'why': why})
            key = why.split(' ')[0]
            per[key] = per.get(key, 0) + 1
    print('audited %d rows · held %d · %s' % (n, len(holds), json.dumps(per, ensure_ascii=False)))
    if out:
        json.dump(holds, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('wrote', out)


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""Write jumia-deals.json: the offers that carry our JForce link, discounted only.

Main 11:06 19/12: the first screen showed 480 cards and not one of them earned anything — the
commission sits on 142 Jumia SKUs in aff.json, 137 of them in the catalogue, and only 29 of those
have a discount at all. A shelf named «عروض جوميا» puts the ones that do where a reader can see
them, without touching the default order or pretending a 16%-off phone is the biggest saving.

The shelf is called «عروض», so everything on it has to be a real offer: a discount the page would
print (dealOff's rules: old price above the price, not above 5x it, not above 80% off, not an
unconfirmed or decorated old price). No padding, no undiscounted rows.

usage: python3 tools/mk_jumia_deals.py
"""
import glob, json, os, re, sys
from datetime import datetime
try:
    from zoneinfo import ZoneInfo
    CAIRO = ZoneInfo('Africa/Cairo')
except Exception:
    CAIRO = None

try:
    import brotli
except ImportError:
    sys.exit('mk_jumia_deals: brotli missing')

ROOT = 'apps/laqta'
OUT = os.path.join(ROOT, 'jumia-deals.json')
AFF = os.path.join(ROOT, 'aff.json')


def sku_of(url):
    m = re.search(r'-(\d{6,})\.html', str(url or ''))
    return m.group(1) if m else ''


def main():
    aff = json.load(open(AFF, encoding='utf-8'))
    rows = []
    for p in sorted(glob.glob(os.path.join(ROOT, 'chunks', 'c-*.json.br'))):
        try:
            rows.extend(json.loads(brotli.decompress(open(p, 'rb').read()).decode('utf-8')))
        except Exception as e:
            sys.exit('mk_jumia_deals: %s unreadable — %s' % (os.path.basename(p), e))

    items = []
    for r in rows:
        if str(r.get('s') or '') != 'jumia':
            continue
        if sku_of(r.get('u')) not in aff:
            continue
        if r.get('nv') or r.get('ob'):
            continue
        p, o = r.get('p'), r.get('o')
        if not (isinstance(p, (int, float)) and isinstance(o, (int, float))):
            continue
        if not (o > p > 0) or o > p * 5:
            continue
        pct = round((1 - p / o) * 100)
        if pct <= 0 or pct > 80:
            continue
        if not r.get('img'):
            continue
        # Main 13:17 19/12: an offer with no age is a price the reader cannot judge — the row's
        # own verification date rides along (upd when the pipeline sends it, last_verified now).
        upd = r.get('upd') or r.get('last_verified') or ''
        items.append({'id': r.get('id'), 't': r.get('t'), 'p': p, 'o': o, 'pct': pct,
                      'img': r.get('img'), 's': 'jumia', 'sn': r.get('sn') or 'جوميا',
                      'u': r.get('u'), 'save': round(o - p), 'upd': upd})

    # Main 11:12 19/12: ordered by the money kept, not the percentage — a 20,000 EGP saving is a
    # better offer than 100 EGP off, whatever the percentage says.
    items.sort(key=lambda x: (-x['save'], -x['pct'], str(x['id'])))
    # Main 12:03 19/12: every file the app reads says when it was generated, in the one timestamp
    # shape (YYYY-MM-DDTHH:MM:SS+HH:MM). Not shown on screen; it is how a stale file is spotted.
    now = datetime.now(CAIRO) if CAIRO else datetime.now()
    doc = {'updated': now.replace(microsecond=0).isoformat(), 'n': len(items), 'items': items}
    tmp = OUT + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, OUT)
    thin = ' — UNDER 12: the shelf shows what exists, it does not pad' if len(items) < 12 else ''
    print('jumia-deals: %d offers · %d bytes · biggest %s%% / %s EGP saved%s'
          % (len(items), os.path.getsize(OUT),
             items[0]['pct'] if items else 0, items[0]['save'] if items else 0, thin))


if __name__ == '__main__':
    main()

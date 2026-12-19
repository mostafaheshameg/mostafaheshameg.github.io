#!/usr/bin/env python3
"""Write first40.json: the forty cards the grid paints before the catalogue arrives.

On a 384 kbps line the first four cards used to land at 9.7 s, because the grid waited on
manifest-lite + cheap.json + the row table (Main 13:17). This file is ~10 KB of finished cards
asked for the moment the grid exists, so a real offer is on screen in about 1.4 s.

The selection is the grid's own «أكبر توفير» sort (biggest saving first) under the grid's own
discount policy — dealOff in index.html: nothing above 80% off, nothing whose old price is more
than 5x the price, nothing unverified. A first screen that printed 99% off a 540-pound lipstick
against a 55,690 old price showed the worst rows in the catalogue to the reader on the slowest
network (Main 13:57). One card per store keeps the screen from being one shop's shelf.

usage: python3 tools/make_first40.py
"""
import glob, json, os, re, brotli

ROOT = 'apps/laqta'
OUT = os.path.join(ROOT, 'first40.json')
N = 40

rows = []
for f in sorted(glob.glob(os.path.join(ROOT, 'chunks', 'c-*.json.br'))):
    try:
        rows.extend(json.loads(brotli.decompress(open(f, 'rb').read()).decode()))
    except Exception:
        pass

man = json.load(open(os.path.join(ROOT, 'chunks', 'manifest-lite.json'), encoding='utf-8'))
name = {s['id']: (s.get('sn') or s.get('n') or s['id']) for s in man.get('stores') or []}
color = {s['id']: s.get('c', '#999') for s in man.get('stores') or []}


def off_of(r):
    """the same number dealOff prints: 0 when the discount is not one the page would show"""
    p, o = r.get('p'), r.get('o')
    if r.get('nv'):
        return 0
    if not (isinstance(p, (int, float)) and isinstance(o, (int, float))):
        return 0
    if not (o > p) or p <= 0:
        return 0
    off = min(99, round((1 - p / o) * 100))
    if off > 80 or o > p * 5:
        return 0
    return off


def usable(r):
    return off_of(r) > 0


def real_save(r):
    """Main 18:35 18/12: a saving of a few pounds is not a find. Under 20 pounds kept the card
    sinks below every card that keeps 20 or more, however loud its percentage."""
    p, o = r.get('p'), r.get('o')
    if not (isinstance(p, (int, float)) and isinstance(o, (int, float))):
        return 0
    return 1 if (o - p) >= 20 else 0


def save_money(r):
    """The money kept, capped the way app.js saveOf caps it: one bad old price cannot own the top."""
    p, o = r.get('p'), r.get('o')
    if r.get('nv') or r.get('ob'):
        return 0
    if not (isinstance(p, (int, float)) and isinstance(o, (int, float))):
        return 0
    if not (o > p) or p <= 0 or o > p * 5:
        return 0
    if (1 - p / o) * 100 > 80:
        return 0
    return min(20000, o - p)


def grid_key(r):
    """The grid's own default order, copied key for key from app.js SORTS 'save'
    («أكبر توفير»): a real saving (20 pounds or more kept), then the biggest percentage, then
    the money kept. Main 09:45 19/12: the third key was missing here, so three cards that tie on
    the first two — 1,200 kept, 800 kept, 780 kept, all at 80% — came out in a different order in
    the page than in the grid, and the reader watched the first three cards change under them
    (measured: HTML k44625458·kad61c762·ke3077840 against the grid ke3077840·k44625458·kad61c762).
    first40 has to be the same order, because it is the same screen a second later."""
    amz = 1 if String_is_amazon(r) else 0
    return (amz, -real_save(r), -off_of(r), -save_money(r))


def String_is_amazon(r):
    return str(r.get('s') or '') == 'amazon'


def diversify(cards, cap=20, head=40):
    """Main 18:34 18/12: one shop may hold at most half of the first forty cards. Anything over
    the cap keeps its order but moves below the fortieth, so the screen is never one shop's
    shelf and no product is dropped."""
    out, over, cnt = [], [], {}
    for r in cards:
        st = str(r.get('s') or '')
        n = cnt.get(st, 0)
        if len(out) < head and n >= cap:
            over.append(r)
            continue
        cnt[st] = n + 1
        out.append(r)
    return out + over


# Main 04:11 19/12 (defect 1): first40 has to come from the SAME pool the grid sorts when the
# catalogue lands. It used to be picked from all 496k rows while the grid sorted feed-lite's 240,
# and only 1 of the 40 survived the swap — the reader watched every card change. feed-lite is
# written before this file in publish, so its 240 items are the grid's first list.
_lite = json.load(open(os.path.join(ROOT, 'feed-lite.json'), encoding='utf-8'))
_pool = _lite.get('items') if isinstance(_lite, dict) else _lite
picked = diversify(sorted([r for r in _pool if usable(r)], key=grid_key))[:N]
if len(picked) < N:   # a thin feed must never leave the first screen short
    seen = {r.get('id') for r in picked}
    picked += [r for r in sorted([r for r in rows if usable(r)], key=grid_key) if r.get('id') not in seen][:N - len(picked)]

def wp_origin(url):
    """i0.wp.com 400s under a grid of parallel requests; the shop's own file is the same picture"""
    m = re.match(r'^https?://i[0-9]\.wp\.com/(.+?)(?:\?|$)', url or '')
    return ('https://' + m.group(1)) if m else (url or '')


def small(url):
    url = wp_origin(url)
    """The same picture at 200 px, where the host can do it without a second request.

    On a 384 kbps line the four full-size pictures arrived at 9.5 s while the cards themselves
    were on screen at 1.4 s — a card with a price and no picture reads as broken (Main 13:52).
    Shopify takes a `_200x` suffix on the file name; jumia.is takes the size in its fit-in path.
    Any other host is left exactly as the catalogue has it."""
    u = url or ''
    try:
        if 'cdn.shopify.com/' in u:
            base, _, q = u.partition('?')
            for ext in ('.png', '.jpg', '.jpeg', '.webp'):
                if base.lower().endswith(ext):
                    base = base[: -len(ext)] + '_200x' + ext
                    break
            return base + (('?' + q) if q else '')
        if 'eg.jumia.is/' in u or 'jumia.is/' in u:
            return u.replace('/fit-in/520x520/', '/fit-in/200x200/').replace('/fit-in/300x300/', '/fit-in/200x200/')
    except Exception:
        pass
    return u


items = [{
    'id': r['id'],
    't': (r.get('t') or '')[:90],
    'p': r['p'],
    'o': r['o'],
    'pct': off_of(r),
    'img': small(r.get('img', '')),
    's': r.get('s', ''),
    'sn': name.get(r.get('s'), r.get('s', '')),
    'sc': color.get(r.get('s'), '#999'),
    # Main 17:24 18/12: the first product a reader opens is the one whose «آخر تحقق» line was
    # blank, because these cards carried no date. The row's own stamp travels with the card now.
    'v': str(r.get('last_verified') or r.get('v') or ''),
} for r in picked]

json.dump({'items': items, 'updated': (man.get('updated') or '')[:10]},
          open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('first40 %d cards %d bytes' % (len(items), os.path.getsize(OUT)))

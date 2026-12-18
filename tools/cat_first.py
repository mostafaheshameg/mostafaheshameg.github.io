#!/usr/bin/env python3
"""A section's first cards, in a file small enough to paint at once.

Main 10:00 18/12: opening a section took 7.8 s on 400 kbps because the page waited for app.js, the
manifest and the row table before it could draw anything. Ten finished cards per section (a few KB
each) let the section paint its first screen, and the full grid replaces them when it arrives.
"""
import json, os, glob, brotli

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CH = os.path.join(ROOT, 'apps/laqta/chunks')
OUT = os.path.join(ROOT, 'apps/laqta/catfirst')
N = 40

os.makedirs(OUT, exist_ok=True)
best = {}
for f in sorted(glob.glob(os.path.join(CH, 'c-*.json.br'))):
    try:
        rows = json.loads(brotli.decompress(open(f, 'rb').read()).decode())
    except Exception:
        continue
    for r in rows:
        c = r.get('c')
        if not c:
            continue
        p = r.get('p')
        if not isinstance(p, (int, float)) or p <= 0:
            continue
        pct = r.get('pct') or 0
        best.setdefault(c, []).append((pct, p, r))
# Main 10:51 18/12: the first ten cards of «أزياء» were sweets — rows a grocery shop files in
# fashion. A section's first screen must look like the section, so a row whose shop is mostly
# something else comes last: the share of that shop's rows in this section decides.
share = {}
for c, lst in best.items():
    for pct, p, r in lst:
        st = str(r.get('s') or '')
        share[(c, st)] = share.get((c, st), 0) + 1
shop_total = {}
for c, lst in best.items():
    for pct, p, r in lst:
        st = str(r.get('s') or '')
        shop_total[st] = shop_total.get(st, 0) + 1
for c, lst in best.items():
    lst.sort(key=lambda x: (-(share.get((c, str(x[2].get('s') or '')), 0) / max(shop_total.get(str(x[2].get('s') or ''), 1), 1) >= 0.5), -x[0], x[1]))
    items = []
    for pct, p, r in lst[:N]:
        items.append({
            'id': r.get('id'), 't': r.get('t'), 'p': p, 'o': r.get('o') or 0, 'pct': pct,
            'img': r.get('img') or '', 's': r.get('s') or '', 'sn': r.get('s') or '',
        })
    path = os.path.join(OUT, c + '.json')
    txt = json.dumps({'cat': c, 'items': items}, ensure_ascii=False, separators=(',', ':'))
    old = open(path, encoding='utf-8').read() if os.path.exists(path) else None
    if txt != old:
        open(path, 'w', encoding='utf-8').write(txt)
    print('catfirst %-8s %d items %d bytes' % (c, len(items), len(txt.encode())))

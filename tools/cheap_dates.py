"""cheap_dates.py — put the row's own verification date on every «الأرخص» row.

Main 15:02 19/12: the cheapest screen showed no «آخر تحقق» line because cheap.json carried no
date at all (0/400), while the catalogue shards carry one for every row. The selection in
cheap.json is the data line's, so this never picks rows or reorders them: it looks each id up in
the shards and stamps `upd` with that row's own date. A row with no date in the shards gets no
`upd`, and the app prints no line for it (silence, never an invented date).
"""
import json, glob, sys
try:
    import brotli
except ImportError:
    brotli = None

base = '/home/sandbox/repo/apps/laqta'
path = base + '/cheap.json'
doc = json.load(open(path, encoding='utf-8'))
items = doc['items'] if isinstance(doc, dict) else doc

want = {str(it.get('id')) for it in items if it.get('id')}
dates = {}
for f in sorted(glob.glob(base + '/chunks/c-*.json.br')):
    raw = open(f, 'rb').read()
    rows = json.loads(brotli.decompress(raw).decode() if brotli else raw.decode())
    for r in rows:
        if not isinstance(r, dict):
            continue
        i = str(r.get('id') or '')
        if i in want:
            dv = r.get('last_verified') or r.get('v')
            if dv and str(dv)[:4].isdigit() and len(str(dv)) >= 10:
                dates[i] = str(dv)[:19]

hit = 0
for it in items:
    d = dates.get(str(it.get('id')))
    if d:
        it['upd'] = d
        hit += 1
    else:
        it.pop('upd', None)

if '--write' in sys.argv and hit:
    json.dump(doc, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('cheap_dates: %d rows · %d stamped with a real date · %d left without' % (len(items), hit, len(items) - hit))

#!/usr/bin/env python3
"""Add a scraped store's discounted rows to the laqta catalogue.

Input: JSON list(s) of {"t","p","o","c","u","img"} read from the store's own pages,
plus a store-metadata JSON [{"id","n","sn","u","c"}].

Kept from the existing pipeline: a row exists only when the store's page shows a
discount (o > p, both read from the store, never computed from an MSRP); pct is
recomputed from the two prices; the >75% guard stays; the index shape does not
change (same row fields, 400-row chunks, same manifest counts, same dsc layout),
and counts.search / pool are preserved and extended, never dropped.

Usage:
  python3 tools/add_store.py --store shorouk --prefix sk --store-meta m.json \
      --add-cat "books:كتب:📚" --rows rows.json
"""
import json, os, sys, hashlib, collections, subprocess
import brotli
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import jsonbr
from datetime import datetime, timezone, timedelta

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
APP = os.path.join(ROOT, 'apps', 'laqta')
CH = os.path.join(APP, 'chunks')
DSC = os.path.join(APP, 'dsc')
SIZE = 400
NOW = datetime.now(timezone(timedelta(hours=2))).strftime('%Y-%m-%dT%H:%M+02:00')

args = sys.argv[1:]
def arg(name, default=None):
    return args[args.index(name) + 1] if name in args else default

rows_files = [args[i + 1] for i, a in enumerate(args) if a == '--rows']
man = json.load(open(os.path.join(CH, 'manifest.json'), encoding='utf-8'))

_add = arg('--add-cat')
if _add:
    _id, _n, _e = _add.split(':', 2)
    if _id not in [c['id'] for c in man['cats']]:
        man['cats'].append({'id': _id, 'n': _n, 'e': _e})

chunks = {}
for c in man['chunks']:
    chunks[c['f']] = jsonbr.load(os.path.join(CH, c['f']))

cats = {c['id'] for c in man['cats']}
have_url, have_id = set(), set()
for f, d in chunks.items():
    for r in d:
        if r.get('u'):
            have_url.add(r['u'])
        have_id.add(r['id'])

stores = {s['id']: s for s in man['stores']}
if '--store-meta' in args:
    for s in json.load(open(arg('--store-meta'), encoding='utf-8')):
        if s['id'] not in stores:
            man['stores'].append(s); stores[s['id']] = s

prefix = arg('--prefix')
store_id = arg('--store')
added = collections.Counter(); dropped = collections.Counter()
bigdisc = []
new_rows = []
for rf in rows_files:
    for x in json.load(open(rf, encoding='utf-8')):
        u = (x.get('u') or '').strip()
        if not u:
            dropped['no_url'] += 1; continue
        if u in have_url:
            dropped['dup_url'] += 1; continue
        try:
            p = float(x['p']); o = float(x['o'])
        except Exception:
            dropped['no_prices'] += 1; continue
        if not (o > p > 0):
            dropped['no_discount'] += 1; continue
        pct = round((o - p) / o * 100)
        # No cap on the discount percentage (user rule, 2026-12-08). The filter is
        # whether the original price is really printed on the store page, not the
        # size of the number. Big discounts are listed for review, never dropped.
        if pct > 75:
            bigdisc.append((pct, u))
        c = x.get('c')
        if c not in cats:
            dropped['bad_cat'] += 1; continue
        i = prefix + hashlib.md5(u.encode('utf-8')).hexdigest()[:8]
        if i in have_id:
            dropped['dup_id'] += 1; continue
        have_id.add(i); have_url.add(u)
        new_rows.append({'id': i, 't': x['t'], 'img': x.get('img', ''), 'p': p, 'o': o,
                         'pct': pct, 'c': c, 's': store_id, 'u': u, 'v': NOW, '_x': 1})
        added[c] += 1

if not new_rows:
    print('nothing to add', dict(dropped)); sys.exit(0)

maxi = collections.Counter()
for c in man['chunks']:
    maxi[c['c']] = max(maxi[c['c']], c['i'])
bycat = collections.defaultdict(list)
for r in new_rows:
    bycat[r['c']].append(r)
for cat, rs in bycat.items():
    rs.sort(key=lambda r: -r['pct'])
    last = [c for c in man['chunks'] if c['c'] == cat and c['i'] == maxi[cat]]
    if last:
        entry = last[0]
        d = chunks[entry['f']]
        room = SIZE - len(d)
        if room > 0:
            d.extend(rs[:room]); entry['n'] = len(d); rs = rs[room:]
    while rs:
        i = maxi[cat] + 1; maxi[cat] = i
        f = 'c-%s-%d.json' % (cat, i)
        part = rs[:SIZE]; rs = rs[SIZE:]
        chunks[f] = part
        man['chunks'].append({'c': cat, 'i': i, 'f': f, 'n': len(part)})

for c in man['chunks']:
    json.dump(chunks[c['f']], open(os.path.join(CH, c['f']), 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'))

cat = collections.Counter(); store = collections.Counter(); plain = 0
catDisc = collections.Counter(); plainStore = collections.Counter()
bandAll = collections.Counter(); bandStore = collections.defaultdict(collections.Counter)
catStore = collections.defaultdict(collections.Counter); catStoreDisc = collections.defaultdict(collections.Counter)
total = 0; idx = {}
for c in man['chunks']:
    d = chunks[c['f']]
    c['n'] = len(d)
    idx[c['f']] = [r['id'] for r in d]
    for r in d:
        total += 1
        s = r.get('s'); cc = r.get('c')
        cat[cc] += 1; store[s] += 1; catStore[s][cc] += 1
        pct = r.get('pct') or 0
        if pct <= 0:
            plain += 1; plainStore[s] += 1
        else:
            b = 'b1' if pct < 25 else 'b2' if pct < 50 else 'b3' if pct < 75 else 'b4'
            bandAll[b] += 1; bandStore[s][b] += 1
            catDisc[cc] += 1; catStoreDisc[s][cc] += 1
man['total'] = total; man['updated'] = NOW
man['counts']['cat'] = dict(cat); man['counts']['store'] = dict(store)
man['counts']['catDisc'] = dict(catDisc)
man['counts']['catStoreDisc'] = {k: dict(v) for k, v in catStoreDisc.items()}
sc = collections.defaultdict(list)
for c in man['chunks']:
    cid = c['f'][:-5] if c['f'].endswith('.json') else c['f']
    for s_ in sorted({r.get('s') for r in chunks[c['f']]}):
        sc[s_].append(cid)
man['counts']['storeChunks'] = {k: sorted(v) for k, v in sc.items()}
man['counts']['plain'] = plain; man['counts']['plainStore'] = dict(plainStore)
man['counts']['bandAll'] = dict(bandAll)
man['counts']['bandStore'] = {k: dict(v) for k, v in bandStore.items()}
man['counts']['catStore'] = {k: dict(v) for k, v in catStore.items()}

os.makedirs(DSC, exist_ok=True)
per_store = collections.defaultdict(list)
for c in man['chunks']:
    for r in chunks[c['f']]:
        o, p = r.get('o'), r.get('p')
        if o and p and float(o) > float(p):
            per_store[r.get('s')].append(r)
shards = {}; disc_totals = {}
for s_ in sorted(per_store):
    rs = sorted(per_store[s_], key=lambda r: (-(r.get('pct') or 0), float(r['p'])))
    ids = []
    for i in range(0, len(rs), SIZE):
        name = '%s-%d' % (s_, i // SIZE)
        ids.append(name)
        blob = json.dumps(rs[i:i + SIZE], ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        with open(os.path.join(DSC, name + '.json.br'), 'wb') as fh:
            fh.write(brotli.compress(blob, quality=9, lgwin=24))
    shards[s_] = ids; disc_totals[s_] = len(rs)
keep = {n + '.json.br' for v in shards.values() for n in v}
for fn in os.listdir(DSC):
    if fn.endswith(('.json', '.json.gz')) or (fn.endswith('.json.br') and fn not in keep):
        os.remove(os.path.join(DSC, fn))
man['counts']['storeDiscShards'] = shards
man['counts']['storeDiscTotal'] = disc_totals

_cs = man['counts'].get('search')
if isinstance(_cs, dict) and _cs.get('pool'):
    _pool = _cs['pool'] if isinstance(_cs['pool'], list) else [_cs['pool']]
    _exist = {n + '.json' for vv in shards.values() for n in vv}
    _kept = [pp for pp in _pool if pp in _exist]
    _cs['pool'] = _kept + sorted(_exist - set(_kept))

json.dump(man, open(os.path.join(CH, 'manifest.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, separators=(',', ':'))
json.dump(idx, open(os.path.join(CH, 'idx.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, separators=(',', ':'))

env = dict(os.environ, LAQTA_UP=CH, LAQTA_DSC=DSC)
r = subprocess.run(['node', os.path.join(ROOT, 'tools', 'build_search.js'), '--write'],
                   cwd=ROOT, env=env, capture_output=True, text=True)
print(r.stdout.strip()[-300:])
if r.returncode != 0:
    print('build_search failed', r.stderr[-600:]); sys.exit(1)
print('added', sum(added.values()), dict(added), 'dropped', dict(dropped))
print('total', total, 'stores', len(store), 'disc', sum(disc_totals.values()))
if bigdisc:
    print('big discounts kept (verify the original price on the page):', len(bigdisc))
    for pct_, u_ in sorted(bigdisc, reverse=True)[:20]:
        print('  %d%% %s' % (pct_, u_))

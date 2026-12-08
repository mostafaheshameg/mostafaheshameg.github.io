"""Hourly Amazon trickle refresh, run by GitHub Actions.

Reads the oldest-checked Amazon rows one at a time with a gap between requests,
because amazon.eg answers 503 to bursts and to concurrency. It stops at the first
503 and leaves the rest for the next hour: rows are picked by oldest `v`, so a run
never starts from the same place twice.

A row's timestamp is written only when a price was actually read from its page.
A page that is out of stock, or that shows no single unambiguous price, is left
alone and counted.

Usage: python3 amazon_trickle.py [--limit 200] [--delay 5]
"""
import json, os, re, sys, time, datetime, collections, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
UP = os.path.join(ROOT, 'apps', 'laqta', 'chunks')
SW = os.path.join(ROOT, 'apps', 'laqta', 'sw.js')
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) '
      'Chrome/131.0.0.0 Safari/537.36')

LIMIT = int(sys.argv[sys.argv.index('--limit') + 1]) if '--limit' in sys.argv else int(os.environ.get('LIMIT', '200'))
DELAY = float(sys.argv[sys.argv.index('--delay') + 1]) if '--delay' in sys.argv else 5.0

now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=2)))
now_s = now.strftime('%Y-%m-%dT%H:%M+02:00')

# A row is removed only after the store's own page has told us twice, on two
# separate runs, that the product cannot be bought. One failed read is never
# enough: Amazon refuses after a few hundred requests and that must not delete
# live offers.
STATE = os.path.join(UP, 'oos_state.json')
try:
    oos_state = json.load(open(STATE, encoding='utf-8'))
except Exception:
    oos_state = {}
OOS_CONFIRMATIONS = 2

man = json.load(open(os.path.join(UP, 'manifest.json'), encoding='utf-8'))
chunks = {}
for c in man['chunks']:
    chunks[c['f']] = json.load(open(os.path.join(UP, c['f']), encoding='utf-8'))

cand = []
for f, d in chunks.items():
    for r in d:
        if r.get('s') == 'amazon':
            cand.append((r.get('v') or '', f, r))
cand.sort(key=lambda x: x[0])
batch = cand[:LIMIT]
print('amazon rows %d, this run takes %d' % (len(cand), len(batch)), flush=True)


def fetch(url):
    req = urllib.request.Request(url, headers={
        'User-Agent': UA,
        'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'ar-EG,ar;q=0.9,en;q=0.8',
    })
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.read().decode('utf-8', 'ignore')
    except urllib.error.HTTPError as e:
        return e.code, ''
    except Exception as e:
        return 0, str(e)[:60]


def parse(html):
    if 'api-services-support@amazon' in html or 'Robot Check' in html:
        return ('blocked', None, None)
    seg = html
    i = html.find('id="corePriceDisplay_desktop_feature_div"')
    if i > 0:
        seg = html[i:i + 6000]
    m = re.search(r'"priceAmount":([0-9.]+)', seg)
    if not m:
        if 'غير متوفر' in html or 'Currently unavailable' in html:
            return ('oos', None, None)
        return ('noprice', None, None)
    price = float(m.group(1))
    old = None
    j = html.find('apex-basisprice-value')
    if j > 0:
        m2 = re.search(r'a-offscreen">([^<]{1,40})<', html[j:j + 900])
        if m2:
            m3 = re.search(r'([0-9][0-9,]*\.?[0-9]*)', m2.group(1).replace(',', ''))
            if m3:
                old = float(m3.group(1))
    return ('ok', price, old)


stats = collections.Counter()
stamped = {}
oos_seen = set()
stop_reason = 'done'
for n, (_v, _f, row) in enumerate(batch):
    st, html = fetch(row['u'])
    if st == 503:
        stats['http503'] += 1
        stop_reason = 'throttled at row %d' % n
        print('503 at row %d, stopping' % n, flush=True)
        break
    if st != 200:
        stats['http%d' % st] += 1
        time.sleep(DELAY)
        continue
    status, price, old = parse(html)
    stats[status] += 1
    if status == 'ok':
        stamped[row['id']] = (price, old)
    elif status == 'oos':
        oos_seen.add(row['id'])
    time.sleep(DELAY)

for i in oos_seen:
    oos_state[i] = {'n': int(oos_state.get(i, {}).get('n', 0)) + 1, 'last': now_s}
for i in stamped:
    oos_state.pop(i, None)
removed = set()
for i, st in list(oos_state.items()):
    if int(st.get('n', 0)) >= OOS_CONFIRMATIONS:
        removed.add(i)
        oos_state.pop(i, None)
json.dump(oos_state, open(STATE, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

print('result', dict(stats), 'stamped', len(stamped), 'oos_confirming', len(oos_seen),
      'removed_as_finished', len(removed), '|', stop_reason, flush=True)

touched = set()
for f, d in chunks.items():
    dirty = False
    for r in list(d):
        if r['id'] in removed:
            d.remove(r)
            dirty = True
            continue
        if r['id'] not in stamped:
            continue
        price, old = stamped[r['id']]
        if abs(price - r['p']) > 0.009:
            r['p'] = price
            if old and old > r['p']:
                r['o'] = old
                r['pct'] = round((old - r['p']) / old * 100)
            elif r.get('o') and r['o'] > r['p']:
                r['pct'] = round((r['o'] - r['p']) / r['o'] * 100)
            else:
                r.pop('o', None)
                r.pop('pct', None)
            if (r.get('pct') or 0) > 75:
                r['pct'] = 0
                r.pop('o', None)
        r['v'] = now_s
        r['_x'] = 1
        dirty = True
    if dirty:
        json.dump(d, open(os.path.join(UP, f), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        touched.add(f)

if not touched:
    print('nothing to write', flush=True)
    sys.exit(0)

cat = collections.Counter(); store = collections.Counter(); plain = 0
plainStore = collections.Counter(); bandAll = collections.Counter()
bandStore = collections.defaultdict(collections.Counter); catStore = collections.defaultdict(collections.Counter)
total = 0
for c in man['chunks']:
    d = chunks[c['f']]
    c['n'] = len(d)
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
man['total'] = total
man['updated'] = now_s
man['counts']['cat'] = dict(cat)
man['counts']['store'] = dict(store)
man['counts']['plain'] = plain
man['counts']['plainStore'] = dict(plainStore)
man['counts']['bandAll'] = dict(bandAll)
man['counts']['bandStore'] = {k: dict(v) for k, v in bandStore.items()}
man['counts']['catStore'] = {k: dict(v) for k, v in catStore.items()}
json.dump(man, open(os.path.join(UP, 'manifest.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

# a chunk change needs a new service worker version or returning phones keep the old copy
if os.path.exists(SW):
    s = open(SW, encoding='utf-8').read()
    def bump(m):
        return m.group(1) + str(int(m.group(2)) + 1)
    s2 = re.sub(r'(laqta-v)(\d+)', bump, s, count=1)
    if s2 != s:
        open(SW, 'w', encoding='utf-8').write(s2)
        print('sw bumped', flush=True)

stale = len(cand) - len(stamped) - len(removed)
print('TOTAL %d plain %d marked %d amazon %d removed %d still_to_check %d' % (
    total, plain, total - plain, store['amazon'], len(removed), max(0, stale)), flush=True)

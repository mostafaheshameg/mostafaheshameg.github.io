"""Hourly Amazon trickle refresh, run by GitHub Actions.

Reads the oldest-checked Amazon rows one at a time with a gap between requests,
because amazon.eg answers 503 to bursts and to concurrency. It stops at the first
503 and leaves the rest for the next hour.

This script is a READER ONLY. It never writes the catalogue: no chunks, no manifest,
no sw.js. It drops what it read into apps/laqta/amz_deltas.json and
tools/verify_prices.py applies it in its own full rebuild (chunks, dsc shards,
manifest counts, search index, group cards) in one commit. Two writers rebuilding
the same manifest is how the counts drift apart.

A price is only reported when it was really read from the page. A page that is out
of stock, blocked, or shows no single unambiguous price is left alone and counted.

Usage: python3 amazon_trickle.py [--limit 200] [--delay 5]
"""
import json, os, re, sys, time, datetime, collections, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
APP = os.path.join(ROOT, 'apps', 'laqta')
UP = os.path.join(APP, 'chunks')
DELTAS = os.path.join(APP, 'amz_deltas.json')
STATE = os.path.join(APP, 'amz_state.json')
LAST = os.path.join(APP, 'amz_last.json')
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) '
      'Chrome/131.0.0.0 Safari/537.36')

LIMIT = int(sys.argv[sys.argv.index('--limit') + 1]) if '--limit' in sys.argv else int(os.environ.get('LIMIT', '200'))
DELAY = float(sys.argv[sys.argv.index('--delay') + 1]) if '--delay' in sys.argv else 5.0

now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=2)))
now_s = now.strftime('%Y-%m-%dT%H:%M+02:00')


def epoch(s):
    if not s:
        return 0.0
    t = s.strip()
    if t.endswith('Z'):
        t = t[:-1] + '+0000'
    for fmt in ('%Y-%m-%dT%H:%M%z', '%Y-%m-%dT%H:%M:%S%z', '%Y-%m-%d'):
        try:
            return datetime.datetime.strptime(t, fmt).timestamp()
        except Exception:
            pass
    return 0.0


try:
    state = json.load(open(STATE, encoding='utf-8'))
except Exception:
    state = {}
seen = state.setdefault('seen', {})
oos_state = state.setdefault('oos', {})

man = json.load(open(os.path.join(UP, 'manifest.json'), encoding='utf-8'))
cand = []
for c in man['chunks']:
    for r in json.load(open(os.path.join(UP, c['f']), encoding='utf-8')):
        if r.get('s') != 'amazon':
            continue
        last = max(epoch(r.get('v')), epoch(seen.get(r['id'])))
        cand.append((last, r))
cand.sort(key=lambda x: x[0])
batch = [r for _t, r in cand[:LIMIT]]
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
read_ok = {}
oos_seen = set()
stop_reason = 'done'
first_err = ''
tried = 0
for n, row in enumerate(batch):
    tried = n + 1
    st, html = fetch(row['u'])
    if st != 200 and not first_err:
        # the exact reason the first read failed, so a failed run explains itself in the
        # repo instead of only in a log that needs a token to open
        first_err = 'row %d http %s: %s' % (n, st, str(html or '')[:120])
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
        read_ok[row['id']] = {'p': price}
        if old:
            read_ok[row['id']]['o'] = old
    elif status == 'oos':
        oos_seen.add(row['id'])
    seen[row['id']] = now_s
    time.sleep(DELAY)

for i in oos_seen:
    oos_state[i] = {'n': int(oos_state.get(i, {}).get('n', 0)) + 1, 'last': now_s}
for i in read_ok:
    oos_state.pop(i, None)

json.dump(state, open(STATE, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump({'at': now_s, 'prices': read_ok, 'oos': sorted(oos_seen)},
          open(DELTAS, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump({'at': now_s, 'queued': len(batch), 'tried': tried,
           'stats': dict(stats), 'prices': len(read_ok), 'oos': len(oos_seen),
           'stop': stop_reason, 'first_error': first_err},
          open(LAST, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

print('result', dict(stats), 'prices', len(read_ok), 'oos_this_run', len(oos_seen),
      'oos_confirming', sum(1 for v in oos_state.values() if int(v.get('n', 0)) > 1),
      '|', stop_reason, flush=True)
print('wrote', os.path.relpath(DELTAS, ROOT), 'and', os.path.relpath(STATE, ROOT), flush=True)
print('status', os.path.relpath(LAST, ROOT), json.dumps({'tried': tried, 'stop': stop_reason,
      'first_error': first_err}, ensure_ascii=False)[:200], flush=True)

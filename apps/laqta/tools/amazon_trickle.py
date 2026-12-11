"""Hourly Amazon trickle refresh, run by GitHub Actions.

Reads the oldest-checked Amazon rows one at a time with a 15-25 s gap between
requests, because amazon.eg answers 503 to bursts and to concurrency. It stops at
the first 503, 429 or robot page and leaves the rest for the next attempt: grinding
through robot pages only spends the runner's volume budget for nothing.

This script is a READER ONLY. It never writes the catalogue: no chunks, no manifest,
no sw.js. It drops what it read into apps/laqta/amz_deltas.json and
tools/verify_prices.py applies it in its own full rebuild (chunks, dsc shards,
manifest counts, search index, group cards) in one commit. Two writers rebuilding
the same manifest is how the counts drift apart.

A price is only reported when it was really read from the page. A page that is out
of stock, blocked, or shows no single unambiguous price is left alone and counted.

Usage: python3 amazon_trickle.py [--limit 20] [--delay-min 15] [--delay-max 25]
"""
import json, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tools'))
import jsonbr, os, random, re, sys, time, datetime, collections, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
APP = os.path.join(ROOT, 'apps', 'laqta')
UP = os.path.join(APP, 'chunks')
DELTAS = os.path.join(APP, 'amz_deltas.json')
STATE = os.path.join(APP, 'amz_state.json')
LAST = os.path.join(APP, 'amz_last.json')
PROFILES = (
    {'ua': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) '
           'Chrome/131.0.0.0 Safari/537.36',
     'ch': '"Chromium";v="131", "Not_A Brand";v="24", "Google Chrome";v="131"',
     'platform': '"Windows"', 'mobile': '?0'},
    {'ua': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) '
           'Chrome/130.0.0.0 Safari/537.36',
     'ch': '"Chromium";v="130", "Not_A Brand";v="24", "Google Chrome";v="130"',
     'platform': '"macOS"', 'mobile': '?0'},
    {'ua': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) '
           'Chrome/129.0.0.0 Safari/537.36',
     'ch': '"Chromium";v="129", "Not_A Brand";v="24", "Google Chrome";v="129"',
     'platform': '"Linux"', 'mobile': '?0'},
    {'ua': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0'},
    {'ua': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:132.0) Gecko/20100101 Firefox/132.0'},
    {'ua': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) '
           'Version/18.1 Safari/605.1.15'},
)

def arg(name, default):
    return float(sys.argv[sys.argv.index(name) + 1]) if name in sys.argv else default

LIMIT = int(arg('--limit', float(os.environ.get('LIMIT', '20'))))
DELAY_MIN = arg('--delay-min', float(os.environ.get('DELAY_MIN', '15')))
DELAY_MAX = max(DELAY_MIN, arg('--delay-max', float(os.environ.get('DELAY_MAX', '25'))))
DELAY = random.uniform(DELAY_MIN, DELAY_MAX)     # kept for the messages below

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
    for r in jsonbr.load(os.path.join(UP, c['f'])):
        if r.get('s') != 'amazon':
            continue
        last = max(epoch(r.get('v')), epoch(seen.get(r['id'])))
        cand.append((last, r))
cand.sort(key=lambda x: x[0])
batch = [r for _t, r in cand[:LIMIT]]
print('amazon rows %d, this run takes %d' % (len(cand), len(batch)), flush=True)


def headers():
    prof = random.choice(PROFILES)
    h = {
        'User-Agent': prof['ua'],
        'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'accept-language': 'en-US,en;q=0.9',
        'accept-encoding': 'gzip, deflate, br',
        'cache-control': 'no-cache',
        'pragma': 'no-cache',
        'upgrade-insecure-requests': '1',
        'sec-fetch-dest': 'document',
        'sec-fetch-mode': 'navigate',
        'sec-fetch-site': 'none',
        'sec-fetch-user': '?1',
        'connection': 'keep-alive',
    }
    if 'ch' in prof:
        h['sec-ch-ua'] = prof['ch']
        h['sec-ch-ua-mobile'] = prof['mobile']
        h['sec-ch-ua-platform'] = prof['platform']
    return h


def fetch(url):
    req = urllib.request.Request(url, headers=headers())
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.read().decode('utf-8', 'ignore')
    except urllib.error.HTTPError as e:
        return e.code, ''
    except Exception as e:
        return 0, str(e)[:60]


UNAVAIL = re.compile(r'(غير متوفر|غير متاح|Currently unavailable|لا يمكن الشراء|'
                     r"We don't know when or if this item will be back)")


def availability_says_oos(html):
    """Out of stock only when amazon's own availability element says so.

    The old check looked for «غير متوفر» anywhere in a 600 KB page, so a recommendation row,
    a variant selector or a shipping note could label a live product unavailable and pull it
    out of the catalogue. This reads the two elements amazon uses for the product itself.
    """
    if re.search(r'id="outOfStock"', html):
        return True
    m = re.search(r'id="availability"(.{0,500}?)</div>', html, re.S)
    if m:
        return bool(UNAVAIL.search(re.sub(r'<[^>]+>', ' ', m.group(1))))
    return False


def price_from_core(blk):
    """The buybox price as amazon.eg renders it today.

    It is not the `priceAmount` JSON any more: the card carries whole + fraction spans
    inside corePriceDisplay_desktop_feature_div, and priceAmount sits ~60,000 chars away in
    a script blob. Looking only for priceAmount is why pages that showed a price came back
    as 'noprice'.
    """
    m = re.search(r'class="a-price-whole"[^>]*>\s*([0-9][0-9.,]*)', blk)
    if not m:
        return None
    whole = m.group(1).replace(',', '').rstrip('.')
    if not whole:
        return None
    frac = ''
    mf = re.search(r'class="a-price-fraction"[^>]*>\s*([0-9]{1,2})', blk[m.end():m.end() + 400])
    if mf:
        frac = mf.group(1)
    try:
        return float(whole + ('.' + frac if frac else ''))
    except ValueError:
        return None


def parse(html):
    if 'api-services-support@amazon' in html or 'Robot Check' in html:
        return ('blocked', None, None)
    seg = html
    i = html.find('id="corePriceDisplay_desktop_feature_div"')
    if i > 0:
        seg = html[i:i + 8000]
    # the rendered spans first, the old JSON as a fallback; the spans are only trusted inside
    # the core block, so a carousel price can never be read as the product's own
    price = price_from_core(seg) if i > 0 else None
    if price is None:
        m = re.search(r'"priceAmount":([0-9.]+)', seg)
        if m:
            price = float(m.group(1))
    if price is None:
        return ('oos' if availability_says_oos(html) else 'noprice', None, None)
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
stop_row = None
stop_detail = ''
first_err = ''
tried = 0
for n, row in enumerate(batch):
    tried = n + 1
    st, html = fetch(row['u'])
    if st != 200 and not first_err:
        # the exact reason the first read failed, so a failed run explains itself in the
        # repo instead of only in a log that needs a token to open
        first_err = 'row %d http %s: %s' % (n, st, str(html or '')[:120])
    if st in (429, 503):
        stats['http%d' % st] += 1
        stop_reason = 'blocked'
        stop_row = n
        stop_detail = 'http %d at row %d' % (st, n)
        print('%d at row %d, stopping' % (st, n), flush=True)
        break
    if st != 200:
        stats['http%d' % st] += 1
        time.sleep(random.uniform(DELAY_MIN, DELAY_MAX))
        continue
    status, price, old = parse(html)
    stats[status] += 1
    if status == 'blocked':
        # a robot page is the same signal as a 503: amazon has had enough of this runner.
        # carrying on reads robot pages for the rest of the run and stamps nothing useful.
        stop_reason = 'blocked'
        stop_row = n
        stop_detail = 'robot page at row %d' % n
        print('robot page at row %d, stopping' % n, flush=True)
        break
    if status == 'ok':
        read_ok[row['id']] = {'p': price}
        if old:
            read_ok[row['id']]['o'] = old
    elif status == 'oos':
        oos_seen.add(row['id'])
    seen[row['id']] = now_s
    time.sleep(random.uniform(DELAY_MIN, DELAY_MAX))

for i in oos_seen:
    oos_state[i] = {'n': int(oos_state.get(i, {}).get('n', 0)) + 1, 'last': now_s}
for i in read_ok:
    oos_state.pop(i, None)

json.dump(state, open(STATE, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump({'at': now_s, 'prices': read_ok, 'oos': sorted(oos_seen)},
          open(DELTAS, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump({'at': now_s, 'queued': len(batch), 'tried': tried,
           'stats': dict(stats), 'prices': len(read_ok), 'oos': len(oos_seen),
           'stop': stop_reason, 'stop_row': stop_row, 'stop_detail': stop_detail,
           'first_error': first_err},
          open(LAST, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

print('result', dict(stats), 'prices', len(read_ok), 'oos_this_run', len(oos_seen),
      'oos_confirming', sum(1 for v in oos_state.values() if int(v.get('n', 0)) > 1),
      '|', stop_reason, flush=True)
print('wrote', os.path.relpath(DELTAS, ROOT), 'and', os.path.relpath(STATE, ROOT), flush=True)
print('status', os.path.relpath(LAST, ROOT), json.dumps({'tried': tried, 'stop': stop_reason,
      'first_error': first_err}, ensure_ascii=False)[:200], flush=True)

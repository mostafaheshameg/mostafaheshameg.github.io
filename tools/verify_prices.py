#!/usr/bin/env python3
"""Laqta price re-verification, run by GitHub Actions.

Reads the catalogue from apps/laqta/chunks/*.json, re-reads a rotating slice of
product pages, and rewrites ONLY the rows whose price really changed. A failed
read changes nothing; a removal needs two separate runs to agree the item is gone.

Rules that must not be relaxed:
- a wrong price is worse than a missing one, so every reader is store specific and
  a marketplace page (several offers on one URL) is read offer by offer;
- pct is always recomputed from the two prices, never taken from a badge;
- history points are objects {"t": "...Z", "p": n}, ascending, one per change;
- group member prices are resynced in the same commit (a stale card is a wrong price);
- this script never touches sw.js or index.html. The service worker serves catalogue
  data network-first, so a price shows up without a cache bump; bump_request.json is
  written for diagnostics only and is NOT a signal the builder has to act on.
"""
import glob
import json, os, re, subprocess, sys, time, collections, tempfile, threading, concurrent.futures, hashlib, html
import urllib.parse
from datetime import datetime, timezone, timedelta
import gzip
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import jsonbr  # the chunk reader: used to load and rewrite chunks/c-*.json.br

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
APP = os.path.join(ROOT, 'apps', 'laqta')
CH = os.path.join(APP, 'chunks')
BUDGET = int(os.environ.get('LAQTA_BUDGET', '380'))
MIN_GAP = float(os.environ.get('LAQTA_MIN_GAP', '2.5'))   # seconds between requests, never faster
DEADLINE_MIN = float(os.environ.get('LAQTA_DEADLINE_MIN', '12'))  # reading window from this process's start
JOB_BUDGET_MIN = float(os.environ.get('LAQTA_JOB_BUDGET_MIN', '20'))  # the workflow's timeout-minutes
# time kept back after the last page read for rewriting the shards, rebuilding the index,
# committing and pushing. Two rounds on 2026-12-08 were killed by the 20-minute job timeout
# because reading was allowed to run to 18 minutes with a 4-minute index timeout behind it.
SAFETY_MIN = float(os.environ.get('LAQTA_SAFETY_MIN', '4'))
INDEX_TIMEOUT_S = int(os.environ.get('LAQTA_INDEX_TIMEOUT', '120'))
INDEX_MIN_LEFT_S = int(os.environ.get('LAQTA_INDEX_MIN_LEFT', '150'))
PROC_T0 = time.time()          # this process's start, used to tell a first attempt from a retry
FRESH_H = float(os.environ.get('LAQTA_FRESH_H', '6'))      # a row this fresh is not re-read
# freshness policy set by the owner on 2026-12-08: normal up to 7 days since the last
# confirmed price, marked from day 8, and dropped from the offer lists and the search index
# after 14 days. The row itself is never deleted, so a product link still opens.
STALE_MARK_DAYS = float(os.environ.get('LAQTA_STALE_MARK_DAYS', '7'))
STALE_LIST_DAYS = float(os.environ.get('LAQTA_STALE_LIST_DAYS', '14'))
NO_TS_AGE_DAYS = 8.0        # no timestamp at all: stale from day one, still listed

# The stale rule asks when this row was last confirmed, not how old its price is: a row the
# runner re-read today is fresh even when the price has not moved for a month. seen.json is
# one day per row (id -> YYYY-MM-DD), sits next to the manifest, and is rewritten on every
# round that actually read something, so `at` is the real time of the last successful read.
# The file stays small because it only holds rows whose own date is older than the mark.
# SEEN_FLUSH_MIN can throttle it again if the file ever gets heavy; 0 means write each round.
# It never touches `v`, which stays the date the price itself started.
SEEN_FLUSH_MIN = float(os.environ.get('LAQTA_SEEN_FLUSH_MIN', '0'))
SEEN_PATH = os.path.join(APP, 'seen.json')

# Amazon is read by its own hourly trickle. When that reader stays broken longer than this,
# its rows stop being offers: a price nobody could confirm does not belong in a discount
# section, where being wrong costs more than being absent. They stay in the catalogue and
# in search, and the queue already puts the oldest-checked rows first.
AMZ_UNCONFIRMED_H = float(os.environ.get('LAQTA_AMZ_UNCONFIRMED_H', '72'))
# the deepest discount the app can show. Above this the badge reads as -100% / -97%, which a
# shopper takes for a bug on the card, so the row is refused instead of displayed
DISC_MAX = int(os.environ.get('LAQTA_DISC_MAX', '95'))
# the shallowest discount worth a place in the deals feed: a row whose old and new price differ
# by under this much is noise on a deals card, so it is dropped instead of shown
MIN_DISC = int(os.environ.get('LAQTA_MIN_DISC', '5'))
# a row nobody has re-checked for this long is not shown: it leaves the search index and the
# deals feed until a read confirms its link and price again
VALID_DAYS = float(os.environ.get('LAQTA_VALID_DAYS', '14'))
# a store that is broken on its own side stops being verified, so its rows age out faster than
# the rest: after this many days without a real check they leave the search index and the feed
STALE_DAYS = {'myfitn': float(os.environ.get('LAQTA_STALE_DAYS_MYFITN', '3'))}
# a store this runner cannot open keeps its rows out of the validity rule above, so a price that
# was never re-read stays in the search index and the deals feed forever. apps/laqta/flags.json
# puts such a store back under the rule without touching the workflow:
#   {"stale_stores": {"jumia": 3}}   jumia rows leave search and the feed after 3 days unread
#   {"stale_stores": {"jumia": 0}}   or delete the key: back to how it is today
# The row itself is never deleted and its product link still opens.
try:
    with open(os.path.join(APP, 'flags.json'), encoding='utf-8') as _ff:
        _FLAGS = json.load(_ff) or {}
except Exception:
    _FLAGS = {}
for _s, _d in ((_FLAGS.get('stale_stores') or {}) if isinstance(_FLAGS, dict) else {}).items():
    try:
        _dv = float(_d)
    except Exception:
        continue
    if _dv > 0:
        STALE_DAYS[str(_s).strip().lower()] = _dv
        print('flags: %s held to the %g-day validity rule' % (_s, _dv))
# the same switch for every store at once: {"stale_all_days": 14} holds all 915 stores the
# runner cannot open to the validity rule, not only the five it can. Nothing is past 7 days
# today, so switching it on removes no row; it caps how long an unread price can stay in the
# search results and the deals feed.
try:
    STALE_ALL_DAYS = float((_FLAGS or {}).get('stale_all_days') or 0)
except Exception:
    STALE_ALL_DAYS = 0.0
if STALE_ALL_DAYS > 0:
    print('flags: every store held to the %g-day validity rule' % STALE_ALL_DAYS)
# stores we can never open again: a dead amazon link is worse than a missing product, so their
# rows are dropped instead of shown unverified. A price copied from an aggregator (forsadeals,
# el72ha) is not a price read from the store itself, so it does not keep an amazon row in the
# catalogue either: every amazon row leaves, whichever src it carries.
BLOCKED_STORES = ('amazon',)
# store ids that were merged into another id (the domain had two entries, or a crawl used a
# fragment of the domain as the id). No row may carry one of these: a surviving row would put
# the store back in the list and the app would show the same shop twice.
RETIRED_STORES = ('alshar', 'andia', 'anu', 'ar', 'ase', 'ave', 'clara',
                  'com', 'dream2', 'eg', 'glo', 'inyour', 'jws', 'kaz',
                  'lif', 'lit', 'shop')
# the aggregators permitted to carry an amazon row: each publishes an amazon.eg link and the
# price it advertises, so its rows come in marked price_unverified and show «سعر معلن»
AGG_SRCS = ('forsadeals', 'el72ha')


def dump_boot(man):
    """Tiny cold-start hint next to the manifest: {updated, first} only.
    A first visit with an empty cache can start the first data file without
    downloading the whole manifest. Never raises: a failure must not fail a round."""
    try:
        with open(os.path.join(CH, 'boot.json'), 'w', encoding='utf-8') as f:
            json.dump({'updated': man.get('updated'), 'first': man.get('first')}, f,
                      ensure_ascii=False, separators=(',', ':'))
    except Exception as e:
        print('boot.json write failed:', e)


def dump_first(chunks):
    """Top deals per category for the first paint (24 per category, ~25KB gzipped).
    The network renders from this immediately and the full chunks stream in behind it.
    Never raises: a failure must not fail a round."""
    try:
        PER = 24
        by = {}
        for fn, rows in chunks.items():
            if not str(fn).startswith('c-'):
                continue
            for r in rows:
                cat = r.get('c') or ''
                if not cat:
                    continue
                try:
                    p = float(r.get('p'))
                    o = float(r.get('o')) if r.get('o') is not None else None
                except Exception:
                    continue
                if not o or o <= p:
                    continue
                pct = round((o - p) / o * 100)
                if pct < 15:
                    continue
                by.setdefault(cat, []).append((pct, r))
        out = []
        for cat in sorted(by):
            cur = sorted(by[cat], key=lambda x: (-x[0], str(x[1].get('id') or '')))[:PER]
            out.extend(r for _, r in cur)
        with open(os.path.join(CH, 'first.json'), 'w', encoding='utf-8') as f:
            json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
        print('first.json rows:', len(out))
    except Exception as e:
        print('first.json write failed:', e)


def from_agg(r):
    """True when this row came from a permitted aggregator rather than our own reading."""
    return str(r.get('src') or '').strip().lower() in AGG_SRCS


def flag_on(v):
    """A reader's own boolean field, taken only when it really says yes."""
    if isinstance(v, bool):
        return v
    return str(v).strip().lower() in ('1', 'true', 'yes')
# one worker per store: each store keeps its own 2.5 s pacing, so a slow or blocked store
# only costs its own time instead of holding up the whole round
WORKERS = int(os.environ.get('LAQTA_WORKERS', '6'))
# store pauses ordered by the owner: no requests to a paused store until this UTC instant
PAUSE = {'jumia': os.environ.get('LAQTA_JUMIA_PAUSE_UNTIL', '2026-12-08T12:15:00Z')}

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
DIRECT = ('cairosales', 'btech', 'rayashop', 'dream2000', 'hyperone')
# stores read through the schema.org Product offer block on their own product page. Each one
# was tried on live rows before it went in: on every row sampled the page's offer price equalled
# the price we already held, and the offer carried an availability word. A store whose page
# answered with a challenge, a bare 200 without offers, or a price we could not match stayed out.
LD = ('kenzz', 'shorouk', 'spinneys', 'fresh', 'dreami', 'hedomb',
      'hijabh', 'demose', 'amirak', 'greenf', 'elbara', 'madyos',
      'farmho', 'fashon', 'massar', 'maliah', 'layana', 'cleopa',
      'lavore', '3bstor', 'edgesp', 'aurafi', 'elegan', 'azalya',
      'byamee', 'dibajg', 'lavint', 'laylat', 'amyfas', 'anacou',
      'genova', 'lelamf', 'avocad', 'kleeda', 'aslaal',
      # stores whose product links carry Arabic in the path: the page answered 400 until the
      # url was percent-encoded, and these are the ones that then read cleanly row after row
      'abohei', 'activ', 'aliafa', 'ave', 'blanka', 'blushy', 'bookbu', 'cobran',
      'egbook', 'fathyibrahim', 'goudy', 'hindam', 'juwaye', 'kendas', 'khyoot', 'leilac',
      # the stores the fast 299-store probe called blocked. Read at the pipeline's own pace they
      # answer normally, and these are the ones that then matched the price we hold on every row
      # tried. A store whose pages are really behind a wall stays out: the round records it as
      # blocked and writes nothing from it.
      'rgbmer', 'ecadra', 'ofive', 'bahgat', 'caesar', 'ariika',
      'townteam', 'jimmyk', 'biblio', 'alsharif', 'kaicol', 'achill',
      'laview', 'imzaeg', 'carina', 'catch', 'o2morny', 'atumsa',
      'havvad', 'leonwe', 'alamki', 'anu', 'hippoc', 'brainy',
      'clovew', 'chilli',
      # the rest of the stores the fast probe called blocked: read at the pipeline's own pace
      # they answer normally and matched the price we hold on every row tried
      'a2zwom', 'jenode', 'azuleg', 'allbas', 'levoil', 'hebaha',
      'joloud', 'kashan', 'briosh', 'bloomc', 'ivacci', 'jamila',
      'jwanas', 'kafwea', 'bazaar', 'booksp', 'kijhak', 'ilsart',
      'alenza', 'hydros', 'kixfoo', 'banana', 'blacks', 'blacke',
      'kamzi', 'humani', 'jomoho', 'lilacs', 'kismet', 'humane',
      'juzure', 'bosteg', 'catche', 'ajebou', 'asshop', 'joryko',
      'bastet', 'arizon', 'capsul', 'lastme', 'a3stud', 'amzsue',
      'kamzid', 'lgndeg', 'candyf', 'inescl', 'circus', 'gonila',
      'kiddyc', 'benati', 'goodli', 'bebasi', 'abayan', 'bcstor',
      'amelie', 'bydina', 'lillyw',
      # the stores the new-store probe cleared: 6 of their own rows each, and every price the
      # page stated matched the price we hold. They are read through their page from here on
      'ennap', 'gcshop', '200bra', 'furviv', 'enarat',
      'ekitch', 'myfitn', 'fengan', 'hypert', 'hdelec',
      'genera', 'mfsupp', 'feel22', 'dukkan', 'drowzy',
      'decifu', 'beyoot', 'shifts', 'getkho', 'thehai',
      'enterc', 'neofla', 'emacro', 'alfren', 'cotton',
      'fodash', 'uptoda', 'elhaba', 'gohary', 'ifiteg',
      'artsys', 'eatgoo', 'diwanf', 'shosha', 'comput',
      'drahme', 'gofite', 'emadaf', 'techma', 'eldaha',
      'getrei', 'habita', 'distin', 'katerj', 'anamel',
      'elalfy', 'egcoup', 'ahmadt', 'bestmu',
      'mazaya')
# how many rows the JSON-LD stores get per round. They are read after the direct stores and
# never take a row out of their queue
LD_BUDGET = int(os.environ.get('LAQTA_LD_BUDGET', '500'))
# a store the round itself proved readable joins here for the rest of the run, so the reader
# below answers for it exactly as it does for the stores in the fixed list
LD_DYN = set()
# raneen refuses every product page: its edge answers 405 to any HTML request, with any header,
# over HTTP/1 and HTTP/2 (robots.txt and the sitemap too), so the store is read through its own
# storefront data endpoint instead. One request takes up to 60 url keys and answers with each
# product's price and its stock flag. A batch that does not answer 200 with those fields writes
# nothing, and a product the endpoint no longer returns counts as gone only on the second round
# that also cannot find it.
RANEEN_BUDGET = int(os.environ.get('LAQTA_RANEEN_BUDGET', '1200'))
# a row whose price was copied off somebody else's listing (el72ha, forsadeals) is not a price
# we can stand behind: one of those came in at a third of the real price. The store's own page
# decides the row or the row leaves the catalogue. Each round tries the own page for up to this
# many of them, inside a slice of the round's time, before the rest are held out.
# a store whose discounted price only exists with a promo code: the code's price is not the
# price anyone sees, so the row keeps the store's normal price in p and carries the code price
# separately in promo_price / promo_code
PROMO_CODES = {'kenzz': 'DISC14'}
KENZZ_PROMO = {}
SRC_RESTORE = int(os.environ.get('LAQTA_SRC_RESTORE', '40'))
SRC_RESTORE_SECS = float(os.environ.get('LAQTA_SRC_RESTORE_SECS', '120'))
RANEEN_BATCH = int(os.environ.get('LAQTA_RANEEN_BATCH', '60'))
RANEEN_API = os.environ.get('LAQTA_RANEEN_API',
                            'https://www.raneen.com/rest/ar/V1/products-render-info')
RANEEN_STORE = os.environ.get('LAQTA_RANEEN_STORE', '2')     # the Arabic store view
# a store that is not in the verified list is tried on a few of its own rows at the end of the
# round, inside the same deadline: only a clean sample makes it readable from the next round.
# The verified stores keep the front of the queue, and this never takes one of their rows.
NEW_PROBE = int(os.environ.get('LAQTA_NEW_PROBE', '60'))
NEW_PROBE_ROWS = int(os.environ.get('LAQTA_NEW_PROBE_ROWS', '6'))
NEW_PROBE_RETRY_DAYS = float(os.environ.get('LAQTA_NEW_PROBE_RETRY_DAYS', '7'))


def ld_store(store):
    """True when this store is read through its page's structured product offers."""
    return store in LD or store in LD_DYN


def url_host(url):
    """The bare host of a url, without www, or '' when it carries none."""
    try:
        net = urllib.parse.urlparse(str(url or '').strip()).netloc.lower()
    except Exception:
        return ''
    if ':' in net:
        net = net.split(':')[0]
    return net[4:] if net.startswith('www.') else net


def own_hosts(rows):
    """{store: every host its own product links use}. A price may only come from one of them."""
    cnt = collections.defaultdict(set)
    for _f, _r in rows.values():
        h = url_host(_r.get('u'))
        if h:
            cnt[_r.get('s')].add(h)
    return dict(cnt)


def bad_hosts(rows, own):
    """Hosts that only ever appear as the page a price was copied from, never as a store's own
    product link, and that serve that role for three stores or more: somebody else's listing."""
    seen = collections.defaultdict(set)
    for _f, _r in rows.values():
        h = url_host(_r.get('src_page'))
        if h and h != url_host(_r.get('u')):
            seen[h].add(_r.get('s'))
    known = set()
    for hs in own.values():
        known |= hs
    return set(h for h, ss in seen.items() if len(ss) >= 3 and h not in known)


OWN_HOSTS = {}
BAD_HOSTS = set()


def offsite(store, url):
    """True when this url is not the store's own page, so nothing on it is evidence about the
    store's price. An unknown store (no rows yet) is not blocked: there is nothing to compare."""
    h = url_host(url)
    if not h:
        return True
    if h in BAD_HOSTS:
        return True
    known = OWN_HOSTS.get(store)
    return bool(known) and h not in known


def raneen_key(url):
    """The key raneen's data endpoint matches on: the last path segment of the product url."""
    try:
        path = urllib.parse.urlparse(url).path.rstrip('/')
        seg = path.rsplit('/', 1)[-1]
        return seg or None
    except Exception:
        return None


def raneen_fetch(keys, timeout=45):
    """One call to raneen's storefront endpoint for a batch of url keys. (payload, code)."""
    qs = urllib.parse.urlencode([
        ('storeId', RANEEN_STORE),
        ('currencyCode', 'EGP'),
        ('searchCriteria[pageSize]', str(len(keys))),
        ('searchCriteria[filterGroups][0][filters][0][field]', 'url_key'),
        ('searchCriteria[filterGroups][0][filters][0][value]', ','.join(keys)),
        ('searchCriteria[filterGroups][0][filters][0][conditionType]', 'in'),
    ], safe=',')      # the commas in the key list stay literal; brackets are encoded
    fd, tmp = tempfile.mkstemp(suffix='.json')
    os.close(fd)
    cmd = ['curl', '-sSLg', '--http1.1', '-m', str(timeout), '-A', UA,
           '-H', 'Accept: application/json', '-o', tmp, '-w', '%{http_code}',
           RANEEN_API + '?' + qs]
    try:
        out = subprocess.run(cmd, capture_output=True, timeout=timeout + 5)
        code = int(out.stdout.decode().strip()[-3:])
    except Exception:
        code = 0
    body = ''
    try:
        with open(tmp, encoding='utf-8', errors='ignore') as f:
            body = f.read()
    except Exception:
        pass
    finally:
        try:
            os.unlink(tmp)
        except Exception:
            pass
    if code != 200 or not body:
        return None, code
    try:
        return json.loads(body), code
    except Exception:
        return None, code


class _RnSkip(Exception):
    """Raised to abandon the raneen pass without writing anything."""


def raneen_item(it):
    """(price, in stock) from one item of the storefront answer. (None, None) when unreadable."""
    pi = it.get('price_info') or {}
    p = pi.get('final_price')
    if p is None:
        p = pi.get('regular_price')
    try:
        p = float(p)
    except Exception:
        return None, None
    if p <= 0:
        return None, None
    s = it.get('is_salable')
    if s is None:
        return p, None
    if isinstance(s, str) and s.isdigit():
        return p, bool(int(s))
    return p, bool(s)

# «خصم إضافي 10%» is a second, separate discount some stores stack on top of the main one.
# It lives in its own row field (`extra`), it never touches pct, and it never moves a row
# into another discount band. Arabic writes it on either side of the number.
RE_EXTRA = (
    re.compile(r'(?:خصم\s*إضافي|خصم\s*اضافى|خصم\s*اضافي)[^0-9%٪]{0,40}?([0-9٠-٩]{1,3})\s*[%٪]'),
    re.compile(r'([0-9٠-٩]{1,3})\s*[%٪][^0-9%٪]{0,20}?(?:خصم\s*إضافي|خصم\s*اضافى|خصم\s*اضافي)'),
    # jumia writes the sign first: «أزياء - خصم إضافي %35- JF»
    re.compile(r'(?:خصم\s*إضافي|خصم\s*اضافى|خصم\s*اضافي)\s*[-:.\u060c]?\s*[%٪]?\s*([0-9٠-٩]{1,3})'),
    re.compile(r'extra\s*discount[^0-9%]{0,30}?([0-9]{1,3})\s*%', re.I),
    # a coupon the page names with a percent, e.g. «احصل على خصم 5% عند استخدام كود الخصم».
    # Both halves have to be there: a bare «خصم 15%» is a store-wide banner, not this product's
    # stacked discount, so it is left alone.
    re.compile(r'خصم[^0-9%٪]{0,25}?([0-9٠-٩]{1,2})\s*[%٪][^<]{0,60}?كود\s*(?:ال)?خصم', re.I),
    re.compile(r'كود\s*(?:ال)?خصم[^0-9%٪]{0,40}?([0-9٠-٩]{1,2})\s*[%٪]', re.I),
    re.compile(r'extra\s*([0-9]{1,2})\s*%\s*(?:off|discount)', re.I),
)
# the coupon ones, so the badge can say where the discount applies instead of claiming the cart
RE_EXTRA_COUPON = RE_EXTRA[-4:-1]
AR_DIGITS = str.maketrans('٠١٢٣٤٥٦٧٨٩', '0123456789')
STORES = (          'btech', 'jumia', 'rayashop', 'hyperone', 'shorouk', 'dream2000', '2b',
          'amazon', 'noon', 'cairosales', 'ikea', 'elaraby', 'unionaire', 'spinneys',
          'carrefour', 'kenzz', 'raneen', 'ariika', 'o2morny', 'fathyibrahim',
          'wayupsports', 'inyourshoe', 'intersport', 'alsharif', 'puma', 'mazaya',
          'adidas', 'ofive', 'townteam', 'fresh', '121bra', 'a2zwom', 'a97', 'abohei',
          'activ', 'activj', 'alamki', 'alenza', 'alfagr', 'allbas', 'almara', 'amours',
          'amzsue', 'andia', 'anu', 'applek', 'arafas', 'arizon', 'arrowf', 'arwafa',
          'ase', 'asmyn', 'asyast', 'ath', 'atumsa', 'ave', 'azadou', 'azeezd',
          'azuleg', 'bahgat', 'balein', 'baseth', 'basire', 'bastet', 'bazaar',
          'beindi', 'bellad', 'blacke', 'blanck', 'blancn', 'blanka', 'blanks',
          'bloomc', 'bluets', 'bohoby', 'bokaah', 'bongok', 'bosteg', 'brande',
          'briosh', 'caesar', 'carina', 'catch', 'catche', 'ceylan', 'cherry', 'chilli',
          'cizaro', 'clara', 'clothe', 'clovew', 'cobran', 'cocobe', 'colour', 'ecadra',
          'glo', 'gogooc', 'golden', 'gorill', 'goudy', 'greats', 'gumus', 'hanzeg',
          'havvad', 'hebaha', 'herbwa', 'hippoc', 'hydros', 'iceclu', 'ilsart',
          'imzaeg', 'ivacci', 'izarfo', 'jakame', 'jamila', 'jasmin', 'jayaeg',
          'jeansf', 'jeanza', 'jenode', 'jimmyk', 'jomoho', 'joryko', 'juveni',
          'jwanas', 'jws', 'kafwea', 'kaiaeg', 'kaicol', 'kaveeg', 'kaz', 'kendas',
          'khanal', 'khyoot', 'kiddyc', 'kijhak', 'kimona', 'kismet', 'kiswae',
          'kixfoo', 'koikid', 'kojaae', 'lastme', 'latige', 'latooy', 'laview',
          'lavito', 'leazus', 'leilac', 'lelust', 'leonwe', 'liekra', 'lif', 'lilaeg',
          'lit', 'lixyeg',
          # Shopify stores added with batch 9 (2026-12-09)
          'achill', 'ladida', 'lechar', 'levoil', 'joloud', 'kashan', 'khatou',
          # WooCommerce stores added with batch 10 (2026-12-09)
          'dreami', 'rgbmer', 'hedomb', 'hijabh', 'demose', 'amirak',
          # WooCommerce stores added with batch 11 (2026-12-09)
          'maliah', '7ebrof', 'massar', 'azalya', 'elbara',
          'impact', 'madyos', 'greenf', 'emanst', 'edgesp',
          'fashon', 'cleopa', '3bstor', 'aurafi', 'laviee',
          'anacou', 'damaa', 'genova', 'laylat', 'bygeha',
          'elegan', 'dibajg', 'lavint', 'lavore', 'righth',
          'lelamf', 'layana', 'kleeda', 'ronagh', 'byamee',
          'amyfas', 'aslaal',
          # grocery_batch1 + books_batch2 (2026-12-09)
          'desiba', 'avocad', 'mrmeat', 'alyfar', 'oufmar', 'farmho', 'neatme', 'egbook',
          # Egyptian bookstores added with books_batch1 (2026-12-09)
          'bookbu', 'brainy', 'readto', 'booksp', 'biblio',
          # Shopify stores added with batch 12 (2026-12-09)
          'azzaka', 'itswav', 'kamzi', 'lakkid', 'lilacs',
          'chiffo', 'asshop', 'blacks', 'hermod', 'beyond',
          'brandg', 'goodli', 'hebako', 'hindam', 'banana',
          'alivec', 'ayouof', 'inescl', 'judeof', 'kultur',
          'hadyae', 'anjasp', 'bynusa', 'heysho', 'hicall',
          'laplay', 'ivyout', 'houseo', 'bydina', 'alcami',
          'boujee', 'klouds', 'anjumd', 'babydo', 'bazets',
          'amelie', 'cielod', 'juzure', 'abayan', 'abayat',
          'abdelr', 'allest', 'beachi', 'bebasi', 'benati',
          'beyoue', 'bigloo', 'byyasm', 'candyf', 'gonila',
          'harbaa', 'humani', 'knocko', 'latenu', 'leylah',
          'lgndeg', 'amiciw', 'amsoci', 'ajebou', 'a3jean',
          'bliswe', 'juwaye', 'bhippi', 'cairob', 'avelle',
          'bardis', 'iwearp', 'babyco', 'humane', 'blacki',
          'gymara', 'kanzae', 'anippe', 'blushy', 'aliafa',
          'kamzid', 'aurora', 'a3stud', 'k44', 'lillyw',
          'leilfa', 'capsul', 'havana', 'circus', 'bcstor',
          # stores registered from the expansion agent's code list (2026-12-09): every
          # code a catalogue row or a queued batch carries, minus the ones still
          # ambiguous between two domains. A code that is not here is dropped as
          # "no store" at ingestion, so a new batch needs its codes listed first.
          '1010sh', '200bra', '7skies', 'abwome', 'ahmadt', 'albada',
          'alshar', 'americ', 'aminpe', 'anamel', 'andiam', 'anubix',
          'anwar', 'aprile', 'arijba', 'artsys', 'aseele', 'athlet',
          'audiot', 'autent', 'avenue', 'aynure', 'azzamw', 'balosk',
          'bardee', 'bazars', 'bazarz', 'beliz', 'bestmu', 'beyoot',
          'bfblan', 'bijaar', 'biuvst', 'breath', 'bubblz', 'bumble',
          'burgun', 'buzzst', 'bymenn', 'calibe', 'canvae', 'carawy',
          'chicho', 'circui', 'clarae', 'coddiw', 'coldcu', 'comput',
          'concre', 'cotton', 'crafts', 'dalyfi', 'decifu', 'derhal',
          'distin', 'dream2', 'drowzy', 'dukkan', 'eatgoo', 'edamfa',
          'egcoup', 'egdigi', 'egyfre', 'egywat', 'eldaha', 'electr',
          'elhaba', 'elhelo', 'ellieh', 'emacro', 'emadaf', 'emakpo',
          'emcobo', 'emiceg', 'enarat', 'englan', 'ennap', 'enterc',
          'eparkv', 'etawre', 'farawl', 'fengan', 'fitnes', 'florad',
          'flower', 'fodash', 'freeel', 'furviv', 'gcshop', 'gebnal',
          'geekss', 'genera', 'getkho', 'getrei', 'glorys', 'gonati',
          'gosolu', 'guitar', 'habbah', 'hammer', 'hanker', 'happet',
          'happin', 'hddesi', 'hdelec', 'hekaya', 'hemens', 'hitche',
          'horrao', 'hsspar', 'hvopti', 'ideasg', 'ifiteg', 'incoto',
          'incred', 'ingene', 'inseas', 'inyour', 'itsmox', 'janata',
          'jellie', 'joudfo', 'jthrif', 'just4w', 'justis', 'jwshop',
          'kaysto', 'kazary', 'kleanc', 'kmtapp', 'koaand', 'kuduho',
          'labdip', 'lapsus', 'leilof', 'lialin', 'lifest', 'little',
          'naqifa', 'nowfoo', 'omarto', 'radifa', 'seafoo', 'shifts',
          'smartk', 'techma', 'wallys',
          # stores from batch 15 (2026-12-09): registered before their rows land
          'alfren', 'bookha', 'diwanf', 'drahme', 'ekitch', 'elalfy', 'evotec', 'gofite', 'gohary', 'habita', 'hypert', 'katerj', 'kayane', 'mfsupp', 'neofla', 'thebus', 'thehai', 'uptoda',
          # stores from batch 16 and the updated code list (2026-12-09)
          'beseha', 'eabcbo', 'ezzi', 'feel22', 'fresht', 'gchard', 'jansse', 'myfitn', 'rdnast', 'shosha', 'sokany',
          # the updated code list (9 Dec, 554 codes each with a platform). A code that is not
          # here is dropped as "no store" at ingestion, so a batch needs its codes listed first.
          # An ambiguous code was settled by the domain its own catalogue rows link to.
          '2oolam', '2x2clo', '3alaba', 'aboelg', 'abraca', 'adwatm', 'ahw', 'alarab',
          'albals', 'aldosh', 'alfoua', 'almasr', 'alnass', 'ar', 'arafai', 'arctic',
          'areeja', 'arenas', 'artehu', 'asilie', 'assaf', 'aucboo', 'auraho', 'azzamp',
          'babasa', 'baitye', 'bashre', 'bayane', 'beauty', 'bedjan', 'bednho', 'beitou',
          'beurer', 'binoki', 'biostr', 'bobana', 'boomer', 'boomwa', 'boxsit', 'braes',
          'branda', 'brandb', 'brownn', 'bulga', 'bzoors', 'caffee', 'cairoh', 'cairos',
          'cairot', 'catwad', 'cellin', 'chance', 'chandb', 'chema', 'chinas', 'chubst',
          'cilant', 'circle', 'cityto', 'clearw', 'cleola', 'cloudc', 'clue', 'cocyta',
          'coffee', 'com', 'corner', 'cosmar', 'cosmos', 'cotchs', 'courir', 'coveri',
          'cracke', 'craftf', 'crocod', 'cudds', 'cybele', 'daadge', 'dalydr', 'daralj',
          'darbel', 'darelc', 'dawoud', 'deback', 'decori', 'dejavu', 'deligh', 'desert',
          'diceun', 'digide', 'divant', 'divast', 'divers', 'eg', 'eltoun',
          # the 736-code list (9 Dec): every code a catalogue row or a queued batch carries.
          # An ambiguous code was settled by the domain its own rows link to; `eg` stays out.
          # A code that is not here is dropped as "no store" at ingestion.
          'diviin', 'divost', 'doodle', 'dorian', 'dottje', 'drugst', 'dstore', 'dukant',
          'eagle', 'ebroth', 'ebteka', 'ederma', 'efteka', 'egyboo', 'elbadr', 'elbeau',
          'elclan', 'eldarw', 'elsall', 'elzeno', 'emajes', 'emelie', 'emood', 'etaras',
          'family', 'farsha', 'fitspo', 'funfac', 'gant', 'getpal', 'gettap', 'giftop',
          'groweg', 'hajara', 'hanafy', 'hanso', 'happyb', 'hareer', 'hayaaf', 'hayahl',
          'hbi', 'hbshop', 'hebali', 'hejabi', 'helalg', 'homepr', 'hshome', 'impala',
          'infini', 'iqmobi', 'iravin', 'itech', 'javasp', 'jawhar', 'jil', 'jovial',
          'jozeeb', 'khanfo', 'kiabi', 'kiliim', 'kkcook', 'konouz', 'labell', 'ladyta',
          'lavern', 'lillyy', 'linahf', 'lokale', 'madars', 'malak', 'manzze', 'maramz',
          'marief', 'mawlah', 'maxmus', 'mcrs', 'melano', 'menscl', 'mighty', 'mimiim',
          'mintra', 'mixman', 'mlameh', 'mofker', 'moodfr', 'moresh', 'myxprs', 'nagaho',
          'nastre', 'nautoe', 'nefere', 'neferu', 'nobaeg', 'noogeg', 'novenc', 'numai',
          'nunizc', 'nutbot', 'olympi', 'orderc', 'oregyp', 'petsla', 'pixish', 'plantc',
          'pourel', 'powers', 'protei', 'ramlas', 'rawafr', 're3aya', 'realbe', 'rebelc',
          'reebel', 'reefna', 'reform', 'ricrac', 'rustyl', 'sal', 'samson', 'sector',
          'seelaz', 'sekemo', 'sengab', 'shahee', 'shamys', 'shop', 'shopba', 'shopbe',
          'shoplo', 'shopou', 'sigmaf', 'sn2stu', 'snacks', 'snuggs', 'sofazo', 'sonywo',
          'soulan', 'source', 'spaciv', 'stabra', 'store', 'switch', 'tankwa', 'techub',
          'tekton', 'tempoe', 'thebag', 'thebat', 'thebla', 'thecof', 'themob', 'themon',
          'thenes', 'thepaw', 'thesah', 'thetoy', 'threee', 'tiehou', 'tiesho', 'timber',
          'tmhome', 'torine', 'tradel', 'treest', 'tupper', 'twenty', 'unions', 'upfuse',
          'uptowe', 'varnas', 'venomt', 'versat', 'xoxoeg', 'zacsho', 'zainnu', 'zeisto',
          'ziggyp', 'zimape', 'zinoxe', 'zoka', 'zurica', 'zynah',
          # batch 19 code list (9 Dec, 1244 codes): 496 new codes, registered before the
          # batch lands. The three that were ambiguous were settled by the domain their
          # own rows link to: chiceg.com, modish-flair.com, motivastores.com. `eg` stays out.
          '2000eg', '2vbran', '3ainem', '3aysh', '6901ca', '818eig', '99thre', 'abayol',
          'absolv', 'adaane', 'agilee', 'aidase', 'aimwea', 'airfit', 'alamod', 'alayae',
          'alelze', 'aliaab', 'alielo', 'alinam', 'alkhan', 'almass', 'alphaw', 'altalu',
          'alyass', 'amalia', 'amedes', 'amenaa', 'amicis', 'aminag', 'aminah', 'aminak',
          'amzaeg', 'arabes', 'aromem', 'artsyd', 'aruem', 'ascias', 'atelie', 'athena',
          'athwab', 'athze', 'atkeg', 'atstor', 'attach', 'aureoe', 'auseto', 'averal',
          'azalei', 'aziraa', 'bacano', 'bellin', 'bluema', 'bonita', 'boulev', 'braced',
          'brandh', 'branve', 'bridal', 'bryza', 'bufand', 'buskin', 'bycoco', 'bydsca',
          'byfati', 'byfedd', 'byhadi', 'bykyov', 'bymari', 'bymarw', 'bynaji', 'bynaze',
          'bypavo', 'byphar', 'byrana', 'byshir', 'bysira', 'byyafa', 'byyros', 'cairo8',
          'candid', 'canlan', 'capri7', 'cashme', 'caurel', 'cench', 'ceyame', 'cherte',
          'chiceg', 'chinoe', 'classy', 'clayan', 'cldegy', 'cleoca', 'clsceg', 'coache',
          'cobras', 'coccin', 'cofits', 'coldca', 'comfie', 'comfow', 'common', 'contou',
          'cordis', 'cottol', 'covarw', 'covere', 'coydes', 'cozede', 'creati', 'crests',
          'croceg', 'cubsgo', 'cubzwe', 'curvys', 'cushyt', 'czareg', 'daarda', 'dabssy',
          'dailya', 'daksto', 'dalias', 'danaso', 'danias', 'danous', 'dansto', 'dapper',
          'dareee', 'darins', 'darnou', 'dausar', 'dazest', 'dazye', 'dazzye', 'debaze',
          'decenc', 'deebde', 'defram', 'dejade', 'dejour', 'delich', 'delila', 'dellaz',
          'delys', 'demibo', 'denali', 'denime', 'denimo', 'depixe', 'depote', 'design',
          'detail', 'dethar', 'deuxeg', 'devees', 'diccic', 'digast', 'dimaje', 'dimalo',
          'dinamo', 'discob', 'dissmi', 'distii', 'divamo', 'divaro', 'djateg', 'djedsp',
          'dmaiso', 'dobama', 'dodici', 'dokanr', 'dolaae', 'dolabd', 'dondin', 'doniah',
          'drmsho', 'dualit', 'duckha', 'dumair', 'dutchl', 'duvakb', 'dxlreg', 'efdesi',
          'elefan', 'escala', 'esomee', 'esoseg', 'essent', 'exodia', 'ezabil', 'farida',
          'fasate', 'fashor', 'fidell', 'filiae', 'fimkae', 'firebu', 'firewo', 'floreb',
          'fmfash', 'fosous', 'gangsh', 'gospor', 'hanzoe', 'hawnwe', 'hayahc', 'haziet',
          'heartt', 'hedoom', 'heizas', 'hfbran', 'hhegyp', 'hijabf', 'hijabi', 'hijabs',
          'itsyou', 'izzyap', 'jacqua', 'jaegyp', 'janell', 'jasper', 'javieg', 'jaydah',
          'jaysto', 'jeansi', 'jeanzy', 'jelika', 'jeneg', 'jessyf', 'jessys', 'jiggya',
          'jinjan', 'jlood', 'jodimi', 'joesle', 'joliee', 'jolivo', 'jumiwo', 'justba',
          'juvell', 'kalovi', 'karame', 'katoon', 'kaware', 'kcssto', 'keyhub', 'kh1lat',
          'khediv', 'kheyoo', 'khiam', 'khotwh', 'khyale', 'kidozo', 'kidzcl', 'kimawe',
          'kimost', 'kiosks', 'kishae', 'kiwiat', 'kkonce', 'klaram', 'kleank', 'klothe',
          'kmreg', 'knitki', 'knotve', 'koaysi', 'komaeg', 'komfyk', 'komula', 'kongae',
          'konnic', 'konwea', 'kua', 'kunieg', 'kwekly', 'laboga', 'ladies', 'ladora',
          'ladyeg', 'ladyfa', 'lafest', 'laholz', 'lajstu', 'laleh', 'lamsaa', 'lapitt',
          'larenf', 'latoia', 'lavera', 'lavezz', 'lavwea', 'lazybu', 'leavan', 'leilah',
          'lekeif', 'lemail', 'lenzy', 'libert', 'lillyh', 'loolia', 'madesi', 'maison',
          'manaeg', 'mocker', 'modapl', 'modera', 'modest', 'modish', 'moleap', 'moleye',
          'mommys', 'momode', 'monaab', 'monarc', 'montre', 'mooneg', 'moraya', 'morshe',
          'motiva', 'mourbo', 'mouski', 'moveeg', 'mrbake', 'mrjoe', 'mroujo', 'muchac',
          'mumume', 'mushop', 'muskmo', 'musteg', 'muzher', 'mystic', 'nadahe', 'nadara',
          'nadras', 'nadyac', 'naryar', 'naziha', 'nellye', 'nodika', 'premiu', 'presti',
          'prince', 'prisky', 'projes', 'psycho', 'pukkas', 'pulpeg', 'pumpki', 'pyjama',
          'pyjays', 'qabila', 'qalboo', 'qamars', 'qayro', 'qayyim', 'qiblae', 'quanta',
          'queenf', 'queenz', 'quelqu', 'raaneg', 'radwab', 'raeent', 'rafeya', 'rafifs',
          'rafika', 'rahaho', 'rahala', 'raia', 'rainor', 'ramspo', 'raqyor', 'rarecl',
          'rareeg', 'rashap', 'rawaah', 'rawdad', 'rawiwe', 'rawlea', 'raye2', 'rayome',
          'rayore', 'raysby', 'rayscl', 'razstu', 'razthe', 'rebell', 'redcot', 'rffash',
          'richma', 'rigash', 'ritmoa', 'ritzye', 'ritzys', 'rivaro', 'rivvwe', 'rkfash',
          'robane', 'robins', 'romant', 'roqqei', 'runeg', 'sarael', 'sarasa', 'sayare',
          'scorpi', 'seemly', 'seenby', 'sekeen', 'sekose', 'senaeg', 'setaeg', 'skzill',
          'sleeky', 'sokark', 'solace', 'soleg', 'sportc', 'tajsis', 'teeoro', 'thedre',
          'toucan', 'turban', 'tutfas', 'tuxcit', 'tuyagr', 'twigho', 'urbant', 'veilon',
          'velorc', 'veloxe', 'venexy', 'vesper', 'vigobr', 'vigoro', 'vinitt', 'violle',
          'vionae', 'viscas', 'vitrin', 'viva19', 'vlanoi', 'vmodes', 'volote', 'vonawe',
          'vorixw', 'voshe', 'vouewo', 'voycol', 'vxwear', 'wafaaw', 'wagseg', 'wahmeg',
          'wajadf', 'wakoba', 'wander', 'waterm', 'watson', 'waven', 'wavesb', 'wavyeg',
          'waymou', 'wearar', 'wearle', 'wennas', 'yaroby', 'yoloco', 'youlya', 'younis',
          'youshs', 'youurr', 'yusrmo', 'zaamof', 'zadwea', 'zagh', 'zahiaf', 'zahiz',
          'zainab', 'zandes', 'zashde', 'zayaby', 'zaylai', 'zaytae', 'zazzok', 'zdstor',
          'zecote', 'zelvia', 'zenell', 'zerobi', 'zerowe', 'zeyyla', 'zezild', 'zezoya',
          )
# the letter a store's generated row id starts with, when it is not just the first letter
STORE_PREFIX = {                'achill': 'sh', 'kashan': 'sh', 'khatou': 'sh',
                                'dreami': 'wo', 'rgbmer': 'wo', 'hedomb': 'wo',
                                'hijabh': 'wo', 'demose': 'wo', 'amirak': 'wo',
                                'maliah': 'wo', '7ebrof': 'wo', 'massar': 'wo', 'azalya': 'wo',
                                'elbara': 'wo', 'impact': 'wo', 'madyos': 'wo', 'greenf': 'wo',
                                'emanst': 'wo', 'edgesp': 'wo', 'fashon': 'wo', 'cleopa': 'wo',
                                '3bstor': 'wo', 'aurafi': 'wo', 'laviee': 'wo', 'anacou': 'wo',
                                'damaa': 'wo', 'genova': 'wo', 'laylat': 'wo', 'bygeha': 'wo',
                                'elegan': 'wo', 'dibajg': 'wo', 'lavint': 'wo', 'lavore': 'wo',
                                'righth': 'wo', 'lelamf': 'wo', 'layana': 'wo', 'kleeda': 'wo',
                                'ronagh': 'wo', 'byamee': 'wo', 'amyfas': 'wo', 'aslaal': 'wo',
                                'desiba': 'wo', 'avocad': 'wo', 'mrmeat': 'wo', 'alyfar': 'wo', 'oufmar': 'wo', 'farmho': 'wo', 'neatme': 'wo', 'egbook': 'sh',
                                'beseha': 'wo', 'eabcbo': 'wo', 'ezzi': 'wo', 'feel22': 'sh', 'fresht': 'wo', 'gchard': 'wo', 'jansse': 'wo', 'myfitn': 'wo', 'rdnast': 'wo', 'shosha': 'wo', 'sokany': 'wo',
# platforms from the expansion agent code list (2026-12-09): a store's row ids
# start with this, so a store registered without one keeps the first-letter fallback
                                '1010sh': 'sh', '200bra': 'sh', '7skies': '7sk', 'abwome': 'abw', 'ahmadt': 'sh', 'albada': 'wo',
                                'alfren': 'wo', 'alshar': 'sh', 'amazon': 'ama', 'americ': 'sh', 'aminpe': 'sh', 'anamel': 'sh',
                                'andiam': 'and', 'anubix': 'anu', 'anwar': 'sh', 'aprile': 'apr', 'arijba': 'ari', 'artsys': 'sh',
                                'aseele': 'ase', 'athlet': 'ath', 'audiot': 'sh', 'autent': 'aut', 'avenue': 'ave', 'aynure': 'ayn',
                                'azzamw': 'sh', 'balosk': 'bal', 'bardee': 'sh', 'bazars': 'wo', 'bazarz': 'baz', 'beliz': 'bel',
                                'bestmu': 'sh', 'beyoot': 'sh', 'bfblan': 'bfb', 'bijaar': 'sh', 'biuvst': 'biu', 'bookha': 'wo',
                                'breath': 'bre', 'btech': 'bte', 'bubblz': 'sh', 'bumble': 'sh', 'burgun': 'bur', 'buzzst': 'buz',
                                'bymenn': 'bym', 'cairosales': 'cai', 'calibe': 'cal', 'canvae': 'can', 'carawy': 'car', 'chicho': 'sh',
                                'circui': 'sh', 'clarae': 'cla', 'coddiw': 'cod', 'coldcu': 'col', 'comput': 'wo', 'concre': 'wo',
                                'cotton': 'sh', 'crafts': 'wo', 'dalyfi': 'wo', 'decifu': 'sh', 'derhal': 'sh', 'distin': 'wo',
                                'diwanf': 'wo', 'drahme': 'wo', 'dream2': 'sh', 'dream2000': 'sh', 'drowzy': 'sh', 'dukkan': 'wo',
                                'eatgoo': 'sh', 'edamfa': 'wo', 'egcoup': 'wo', 'egdigi': 'wo', 'egyfre': 'wo', 'egywat': 'sh',
                                'ekitch': 'wo', 'elalfy': 'wo', 'elaraby': 'ela', 'eldaha': 'wo', 'electr': 'wo', 'elhaba': 'sh',
                                'elhelo': 'sh', 'ellieh': 'sh', 'emacro': 'sh', 'emadaf': 'sh', 'emakpo': 'wo', 'emcobo': 'wo',
                                'emiceg': 'wo', 'enarat': 'wo', 'englan': 'sh', 'ennap': 'sh', 'enterc': 'sh', 'eparkv': 'sh',
                                'etawre': 'sh', 'evotec': 'wo', 'farawl': 'sh', 'fengan': 'sh', 'fitnes': 'wo', 'florad': 'wo',
                                'flower': 'wo', 'fodash': 'wo', 'freeel': 'wo', 'furviv': 'wo', 'gcshop': 'sh', 'gebnal': 'sh',
                                'geekss': 'wo', 'genera': 'wo', 'getkho': 'sh', 'getrei': 'wo', 'glorys': 'glo', 'gofite': 'wo',
                                'gohary': 'wo', 'gonati': 'gon', 'gosolu': 'wo', 'guitar': 'sh', 'habbah': 'wo', 'habita': 'wo',
                                'hammer': 'ham', 'hanker': 'sh', 'happet': 'sh', 'happin': 'sh', 'hddesi': 'hdd', 'hdelec': 'wo',
                                'hekaya': 'sh', 'hemens': 'hem', 'hitche': 'sh', 'horrao': 'hor', 'hsspar': 'hss', 'hvopti': 'sh',
                                'hyperone': 'wo', 'hypert': 'wo', 'ideasg': 'sh', 'ifiteg': 'wo', 'ikea': 'ike', 'incoto': 'inc',
                                'incred': 'sh', 'ingene': 'wo', 'inseas': 'ins', 'inyour': 'iny', 'itsmox': 'its', 'janata': 'jan',
                                'jellie': 'jel', 'joudfo': 'sh', 'jthrif': 'jth', 'jumia': 'jum', 'just4w': 'jus', 'justis': 'jus',
                                'jwshop': 'jws', 'katerj': 'wo', 'kayane': 'kay', 'kaysto': 'kay', 'kazary': 'kaz', 'kleanc': 'kle',
                                'kmtapp': 'kmt', 'koaand': 'koa', 'kuduho': 'kud', 'labdip': 'lab', 'lapsus': 'lap', 'leilof': 'lei',
                                'lialin': 'lia', 'lifest': 'lif', 'little': 'lit', 'mfsupp': 'wo', 'naqifa': 'sh', 'neofla': 'wo',
                                'noon': 'noo', 'nowfoo': 'wo', 'omarto': 'sh', 'radifa': 'wo', 'rayashop': 'ray', 'seafoo': 'sh',
                                'shifts': 'wo', 'shorouk': 'sho', 'smartk': 'sh', 'techma': 'wo', 'thebus': 'wo', 'thehai': 'sh',
                                'unionaire': 'wo', 'uptoda': 'wo', 'wallys': 'sh',
                                'bookbu': 'sh', 'brainy': 'sh', 'readto': 'sh', 'booksp': 'sh', 'biblio': 'sh',
                                'azzaka': 'sh', 'itswav': 'sh', 'kamzi': 'sh', 'lakkid': 'sh',
                                'lilacs': 'sh', 'chiffo': 'sh', 'asshop': 'sh', 'blacks': 'sh',
                                'hermod': 'sh', 'beyond': 'sh', 'brandg': 'sh', 'goodli': 'sh',
                                'hebako': 'sh', 'hindam': 'sh', 'banana': 'sh', 'alivec': 'sh',
                                'ayouof': 'sh', 'inescl': 'sh', 'judeof': 'sh', 'kultur': 'sh',
                                'hadyae': 'sh', 'anjasp': 'sh', 'bynusa': 'sh', 'heysho': 'sh',
                                'hicall': 'sh', 'laplay': 'sh', 'ivyout': 'sh', 'houseo': 'sh',
                                'bydina': 'sh', 'alcami': 'sh', 'boujee': 'sh', 'klouds': 'sh',
                                'anjumd': 'sh', 'babydo': 'sh', 'bazets': 'sh', 'amelie': 'sh',
                                'cielod': 'sh', 'juzure': 'sh', 'abayan': 'sh', 'abayat': 'sh',
                                'abdelr': 'sh', 'allest': 'sh', 'beachi': 'sh', 'bebasi': 'sh',
                                'benati': 'sh', 'beyoue': 'sh', 'bigloo': 'sh', 'byyasm': 'sh',
                                'candyf': 'sh', 'gonila': 'sh', 'harbaa': 'sh', 'humani': 'sh',
                                'knocko': 'sh', 'latenu': 'sh', 'leylah': 'sh', 'lgndeg': 'sh',
                                'amiciw': 'sh', 'amsoci': 'sh', 'ajebou': 'sh', 'a3jean': 'sh',
                                'bliswe': 'sh', 'juwaye': 'sh', 'bhippi': 'sh', 'cairob': 'sh',
                                'avelle': 'sh', 'bardis': 'sh', 'iwearp': 'sh', 'babyco': 'sh',
                                'humane': 'sh', 'blacki': 'sh', 'gymara': 'sh', 'kanzae': 'sh',
                                'anippe': 'sh', 'blushy': 'sh', 'aliafa': 'sh', 'kamzid': 'sh',
                                'aurora': 'sh', 'a3stud': 'sh', 'k44': 'sh', 'lillyw': 'sh',
                                'leilfa': 'sh', 'capsul': 'sh', 'havana': 'sh', 'circus': 'sh',
                                'bcstor': 'sh',
                                'ladida': 'sh', 'lechar': 'sh', 'levoil': 'sh', 'joloud': 'sh',
                                '121bra': '121', '2b': '2b', 'a2zwom': 'a2z', 'a97': 'a97', 'abohei':
                'abo', 'activ': 'act', 'activj': 'avj', 'adidas': 'ad', 'alamki': 'ala',
                'alenza': 'ale', 'alfagr': 'alf', 'allbas': 'all', 'almara': 'alm',
                'alsharif': 'al', 'amours': 'amo', 'amzsue': 'amz', 'andia': 'and',
                'anu': 'anu', 'applek': 'app', 'arafas': 'ara', 'ariika': 'ar',
                'arizon': 'ari', 'arrowf': 'arr', 'arwafa': 'arw', 'ase': 'ase',
                'asmyn': 'asm', 'asyast': 'asy', 'ath': 'ath', 'atumsa': 'atu', 'ave':
                'ave', 'azadou': 'aza', 'azeezd': 'aze', 'azuleg': 'azu', 'bahgat':
                'bah', 'balein': 'bal', 'baseth': 'bas', 'basire': 'bre', 'bastet':
                'bet', 'bazaar': 'baz', 'beindi': 'bei', 'bellad': 'bel', 'blacke':
                'bla', 'blanck': 'bck', 'blancn': 'bcn', 'blanka': 'bka', 'blanks':
                'bks', 'bloomc': 'blo', 'bluets': 'blu', 'bohoby': 'boh', 'bokaah':
                'bok', 'bongok': 'bon', 'bosteg': 'bos', 'brande': 'bra', 'briosh':
                'bri', 'caesar': 'cae', 'carina': 'car', 'carrefour': 'ca', 'catch':
                'cat', 'catche': 'che', 'ceylan': 'cey', 'cherry': 'cry', 'chilli':
                'chi', 'cizaro': 'ciz', 'clara': 'cla', 'clothe': 'clo', 'clovew':
                'cew', 'cobran': 'cob', 'cocobe': 'coc', 'colour': 'col', 'ecadra':
                'eca', 'fathyibrahim': 'fb', 'fresh': 'fr', 'glo': 'glo', 'gogooc':
                'gog', 'golden': 'gol', 'gorill': 'gor', 'goudy': 'gou', 'greats':
                'gre', 'gumus': 'gum', 'hanzeg': 'han', 'havvad': 'hav', 'hebaha':
                'heb', 'herbwa': 'her', 'hippoc': 'hip', 'hydros': 'hyd', 'iceclu':
                'ice', 'ilsart': 'ils', 'imzaeg': 'imz', 'intersport': 'is',
                'inyourshoe': 'iy', 'ivacci': 'iva', 'izarfo': 'iza', 'jakame': 'jak',
                'jamila': 'jam', 'jasmin': 'jas', 'jayaeg': 'jay', 'jeansf': 'jea',
                'jeanza': 'jza', 'jenode': 'jen', 'jimmyk': 'jim', 'jomoho': 'jom',
                'joryko': 'jor', 'juveni': 'juv', 'jwanas': 'jwa', 'jws': 'jws',
                'kafwea': 'kaf', 'kaiaeg': 'kai', 'kaicol': 'kol', 'kaveeg': 'kav',
                'kaz': 'kaz', 'kendas': 'ken', 'kenzz': 'kz', 'khanal': 'kha', 'khyoot':
                'khy', 'kiddyc': 'kid', 'kijhak': 'kij', 'kimona': 'kim', 'kismet':
                'kis', 'kiswae': 'kae', 'kixfoo': 'kix', 'koikid': 'koi', 'kojaae':
                'koj', 'lastme': 'las', 'latige': 'lat', 'latooy': 'loy', 'laview':
                'lav', 'lavito': 'lto', 'leazus': 'lea', 'leilac': 'lei', 'lelust':
                'lel', 'leonwe': 'leo', 'liekra': 'lie', 'lif': 'lif', 'lilaeg': 'lil',
                'lit': 'lit', 'lixyeg': 'lix', 'mazaya': 'mz', 'o2morny': 'o2', 'ofive':
                'of', 'puma': 'pu', 'raneen': 'rn', 'spinneys': 'sp', 'townteam': 'tt',
                'wayupsports': 'wu',
                # platform for the codes registered from the 9 Dec list
                '2oolam': 'sh',
                '2x2clo': 'sh',
                '3alaba': 'sh',
                'aboelg': 'sh',
                'abraca': 'sh',
                'adwatm': 'sh',
                'ahw': 'sh',
                'alarab': 'sh',
                'albals': 'sh',
                'aldosh': 'sh',
                'alfoua': 'sh',
                'almasr': 'sh',
                'alnass': 'sh',
                'ar': 'sh',
                'arafai': 'sh',
                'arctic': 'sh',
                'areeja': 'sh',
                'arenas': 'sh',
                'artehu': 'sh',
                'asilie': 'sh',
                'assaf': 'sh',
                'aucboo': 'sh',
                'auraho': 'sh',
                'azzamp': 'sh',
                'babasa': 'sh',
                'baitye': 'sh',
                'bashre': 'sh',
                'bayane': 'sh',
                'beauty': 'sh',
                'bedjan': 'sh',
                'bednho': 'sh',
                'beitou': 'sh',
                'beurer': 'sh',
                'binoki': 'sh',
                'biostr': 'sh',
                'bobana': 'sh',
                'boomer': 'sh',
                'boomwa': 'sh',
                'boxsit': 'sh',
                'braes': 'sh',
                'branda': 'sh',
                'brandb': 'sh',
                'brownn': 'sh',
                'bulga': 'sh',
                'bzoors': 'sh',
                'caffee': 'sh',
                'cairoh': 'sh',
                'cairos': 'sh',
                'cairot': 'sh',
                'catwad': 'sh',
                'cellin': 'sh',
                'chance': 'sh',
                'chandb': 'sh',
                'chema': 'sh',
                'chinas': 'sh',
                'chubst': 'sh',
                'cilant': 'sh',
                'circle': 'sh',
                'cityto': 'sh',
                'clearw': 'sh',
                'cleola': 'wo',
                'cloudc': 'sh',
                'clue': 'sh',
                'cocyta': 'sh',
                'coffee': 'sh',
                'com': 'sh',
                'corner': 'sh',
                'cosmar': 'sh',
                'cosmos': 'sh',
                'cotchs': 'sh',
                'courir': 'sh',
                'coveri': 'sh',
                'cracke': 'sh',
                'craftf': 'sh',
                'crocod': 'sh',
                'cudds': 'sh',
                'cybele': 'sh',
                'daadge': 'sh',
                'dalydr': 'sh',
                'daralj': 'sh',
                'darbel': 'sh',
                'darelc': 'sh',
                'dawoud': 'sh',
                'deback': 'sh',
                'decori': 'sh',
                'dejavu': 'sh',
                'deligh': 'sh',
                'desert': 'sh',
                'diceun': 'sh',
                'digide': 'sh',
                'divant': 'sh',
                'divast': 'sh',
                'divers': 'sh',
                'eg': 'sh',
                'eltoun': 'wo',
# prefixes for the batch 19 codes, read from the ids their own rows carry
                                '2000eg': 'sh', '2vbran': 'sh', '3ainem': 'sh', '3aysh': 'sh',
                                '6901ca': 'sh', '818eig': 'sh', '99thre': 'sh', 'abayol': 'sh',
                                'absolv': 'sh', 'adaane': 'sh', 'agilee': 'sh', 'aidase': 'sh',
                                'aimwea': 'sh', 'airfit': 'sh', 'alamod': 'sh', 'alayae': 'sh',
                                'alelze': 'sh', 'aliaab': 'shfbc', 'alielo': 'sh', 'alinam': 'sh',
                                'alkhan': 'sh', 'almass': 'sh', 'alphaw': 'sh', 'altalu': 'sh',
                                'alyass': 'shf', 'amalia': 'sh', 'amedes': 'sh', 'amenaa': 'sheb',
                                'amicis': 'sh', 'aminag': 'sh', 'aminah': 'sh', 'aminak': 'sh',
                                'amzaeg': 'sh', 'arabes': 'sh', 'aromem': 'sh', 'artsyd': 'sh',
                                'aruem': 'sh', 'ascias': 'sh', 'atelie': 'sh', 'athena': 'sh',
                                'athwab': 'sh', 'athze': 'sh', 'atkeg': 'sh', 'atstor': 'sh',
                                'attach': 'sh', 'aureoe': 'sh', 'auseto': 'sh', 'averal': 'shcccab',
                                'azalei': 'sh', 'aziraa': 'sh', 'bacano': 'sh', 'bellin': 'sh',
                                'bluema': 'sh', 'bonita': 'sh', 'boulev': 'sh', 'braced': 'sh',
                                'brandh': 'sh', 'branve': 'sh', 'bridal': 'sh', 'bryza': 'sh',
                                'bufand': 'sh', 'buskin': 'sh', 'bycoco': 'shca', 'bydsca': 'sh',
                                'byfati': 'sh', 'byfedd': 'sh', 'byhadi': 'sh', 'bykyov': 'sh',
                                'bymari': 'sh', 'bymarw': 'sh', 'bynaji': 'sh', 'bynaze': 'sh',
                                'bypavo': 'sh', 'byphar': 'sh', 'byrana': 'sh', 'byshir': 'sh',
                                'bysira': 'sh', 'byyafa': 'sh', 'byyros': 'shd', 'cairo8': 'sh',
                                'candid': 'sh', 'canlan': 'sh', 'capri7': 'sh', 'cashme': 'sh',
                                'caurel': 'sh', 'cench': 'sh', 'ceyame': 'sh', 'cherte': 'sh',
                                'chiceg': 'sh', 'chinoe': 'sh', 'classy': 'sh', 'clayan': 'sh',
                                'cldegy': 'sh', 'cleoca': 'shfa', 'clsceg': 'sh', 'coache': 'sh',
                                'cobras': 'sh', 'coccin': 'sh', 'cofits': 'sh', 'coldca': 'sh',
                                'comfie': 'sh', 'comfow': 'sh', 'common': 'sh', 'contou': 'sh',
                                'cordis': 'sh', 'cottol': 'sh', 'covarw': 'sh', 'covere': 'sh',
                                'coydes': 'sh', 'cozede': 'sh', 'creati': 'sh', 'crests': 'sh',
                                'croceg': 'sh', 'cubsgo': 'sh', 'cubzwe': 'sh', 'curvys': 'sh',
                                'cushyt': 'sh', 'czareg': 'shaeacfd', 'daarda': 'sh', 'dabssy': 'sh',
                                'dailya': 'sh', 'daksto': 'sh', 'dalias': 'sh', 'danaso': 'sh',
                                'danias': 'sh', 'danous': 'sh', 'dansto': 'sh', 'dapper': 'sh',
                                'dareee': 'sh', 'darins': 'sh', 'darnou': 'sh', 'dausar': 'sh',
                                'dazest': 'sh', 'dazye': 'sh', 'dazzye': 'sh', 'debaze': 'sh',
                                'decenc': 'sh', 'deebde': 'sh', 'defram': 'sh', 'dejade': 'sh',
                                'dejour': 'sh', 'delich': 'sh', 'delila': 'sh', 'dellaz': 'sh',
                                'delys': 'sh', 'demibo': 'sh', 'denali': 'sh', 'denime': 'sh',
                                'denimo': 'sh', 'depixe': 'sh', 'depote': 'sh', 'design': 'sh',
                                'detail': 'sh', 'dethar': 'sh', 'deuxeg': 'sh', 'devees': 'sh',
                                'diccic': 'sh', 'digast': 'sh', 'dimaje': 'sh', 'dimalo': 'sh',
                                'dinamo': 'sh', 'discob': 'sh', 'dissmi': 'sh', 'distii': 'sh',
                                'divamo': 'sh', 'divaro': 'sh', 'djateg': 'sh', 'djedsp': 'sh',
                                'dmaiso': 'sh', 'dobama': 'sh', 'dodici': 'sh', 'dokanr': 'sh',
                                'dolaae': 'sh', 'dolabd': 'sh', 'dondin': 'sh', 'doniah': 'sh',
                                'drmsho': 'sh', 'dualit': 'sh', 'duckha': 'sh', 'dumair': 'sh',
                                'dutchl': 'sh', 'duvakb': 'sh', 'dxlreg': 'sh', 'efdesi': 'sh',
                                'elefan': 'sh', 'escala': 'sh', 'esomee': 'sh', 'esoseg': 'sh',
                                'essent': 'sh', 'exodia': 'sh', 'ezabil': 'sh', 'farida': 'sh',
                                'fasate': 'sh', 'fashor': 'sh', 'fidell': 'sh', 'filiae': 'sh',
                                'fimkae': 'sh', 'firebu': 'sh', 'firewo': 'sh', 'floreb': 'sh',
                                'fmfash': 'sh', 'fosous': 'sh', 'gangsh': 'sh', 'gospor': 'sh',
                                'hanzoe': 'sh', 'hawnwe': 'sh', 'hayahc': 'shd', 'haziet': 'sh',
                                'heartt': 'sh', 'hedoom': 'sh', 'heizas': 'sh', 'hfbran': 'sh',
                                'hhegyp': 'sh', 'hijabf': 'sh', 'hijabi': 'sh', 'hijabs': 'sh',
                                'itsyou': 'sh', 'izzyap': 'wo', 'jacqua': 'sh', 'jaegyp': 'sh',
                                'janell': 'sh', 'jasper': 'sh', 'javieg': 'sh', 'jaydah': 'sh',
                                'jaysto': 'sh', 'jeansi': 'sh', 'jeanzy': 'sh', 'jelika': 'sh',
                                'jeneg': 'sh', 'jessyf': 'sh', 'jessys': 'sh', 'jiggya': 'sh',
                                'jinjan': 'sh', 'jlood': 'sh', 'jodimi': 'sh', 'joesle': 'sh',
                                'joliee': 'sh', 'jolivo': 'sh', 'jumiwo': 'sh', 'justba': 'sh',
                                'juvell': 'sh', 'kalovi': 'sh', 'karame': 'sh', 'katoon': 'sh',
                                'kaware': 'sh', 'kcssto': 'wo', 'keyhub': 'wo', 'kh1lat': 'sh',
                                'khediv': 'sh', 'kheyoo': 'sh', 'khiam': 'sh', 'khotwh': 'sh',
                                'khyale': 'sh', 'kidozo': 'sh', 'kidzcl': 'sh', 'kimawe': 'sh',
                                'kimost': 'sh', 'kiosks': 'sh', 'kishae': 'sh', 'kiwiat': 'sh',
                                'kkonce': 'sh', 'klaram': 'sh', 'kleank': 'sh', 'klothe': 'sh',
                                'kmreg': 'sh', 'knitki': 'sh', 'knotve': 'sh', 'koaysi': 'sh',
                                'komaeg': 'sh', 'komfyk': 'she', 'komula': 'she', 'kongae': 'sh',
                                'konnic': 'wo', 'konwea': 'sh', 'kua': 'sh', 'kunieg': 'sh',
                                'kwekly': 'sh', 'laboga': 'sh', 'ladies': 'sh', 'ladora': 'sh',
                                'ladyeg': 'sh', 'ladyfa': 'sh', 'lafest': 'sh', 'laholz': 'sh',
                                'lajstu': 'sh', 'laleh': 'sh', 'lamsaa': 'sh', 'lapitt': 'sh',
                                'larenf': 'sh', 'latoia': 'shad', 'lavera': 'sh', 'lavezz': 'sh',
                                'lavwea': 'sh', 'lazybu': 'sh', 'leavan': 'sh', 'leilah': 'sh',
                                'lekeif': 'sh', 'lemail': 'sh', 'lenzy': 'sh', 'libert': 'sh',
                                'lillyh': 'sh', 'loolia': 'sh', 'madesi': 'sh', 'maison': 'sh',
                                'manaeg': 'sh', 'mocker': 'sh', 'modapl': 'sh', 'modera': 'sh',
                                'modest': 'sh', 'modish': 'sh', 'moleap': 'sh', 'moleye': 'sh',
                                'mommys': 'sh', 'momode': 'sh', 'monaab': 'sh', 'monarc': 'sh',
                                'montre': 'sh', 'mooneg': 'sh', 'moraya': 'sh', 'morshe': 'sh',
                                'motiva': 'sh', 'mourbo': 'sh', 'mouski': 'sh', 'moveeg': 'sh',
                                'mrbake': 'sh', 'mrjoe': 'sh', 'mroujo': 'sh', 'muchac': 'sh',
                                'mumume': 'sh', 'mushop': 'sh', 'muskmo': 'sh', 'musteg': 'sh',
                                'muzher': 'sh', 'mystic': 'sh', 'nadahe': 'sh', 'nadara': 'sh',
                                'nadras': 'sh', 'nadyac': 'sh', 'naryar': 'sh', 'naziha': 'sh',
                                'nellye': 'sh', 'nodika': 'sh', 'premiu': 'sh', 'presti': 'sh',
                                'prince': 'sh', 'prisky': 'sh', 'projes': 'sh', 'psycho': 'sh',
                                'pukkas': 'sh', 'pulpeg': 'sh', 'pumpki': 'sh', 'pyjama': 'sh',
                                'pyjays': 'sh', 'qabila': 'sh', 'qalboo': 'sh', 'qamars': 'sh',
                                'qayro': 'sh', 'qayyim': 'sh', 'qiblae': 'sh', 'quanta': 'wo',
                                'queenf': 'sh', 'queenz': 'sh', 'quelqu': 'sh', 'raaneg': 'sh',
                                'radwab': 'sh', 'raeent': 'sh', 'rafeya': 'sh', 'rafifs': 'sh',
                                'rafika': 'sh', 'rahaho': 'sh', 'rahala': 'sh', 'raia': 'sh',
                                'rainor': 'sh', 'ramspo': 'sh', 'raqyor': 'sh', 'rarecl': 'sh',
                                'rareeg': 'sh', 'rashap': 'sh', 'rawaah': 'sh', 'rawdad': 'sh',
                                'rawiwe': 'sh', 'rawlea': 'shcd', 'raye2': 'sh', 'rayome': 'sh',
                                'rayore': 'sh', 'raysby': 'sh', 'rayscl': 'sh', 'razstu': 'sh',
                                'razthe': 'sh', 'rebell': 'sh', 'redcot': 'sh', 'rffash': 'sh',
                                'richma': 'sh', 'rigash': 'sh', 'ritmoa': 'sh', 'ritzye': 'sh',
                                'ritzys': 'sh', 'rivaro': 'sh', 'rivvwe': 'sh', 'rkfash': 'sh',
                                'robane': 'sh', 'robins': 'sh', 'romant': 'sh', 'roqqei': 'sh',
                                'runeg': 'sh', 'sarael': 'sh', 'sarasa': 'sh', 'sayare': 'sh',
                                'scorpi': 'sh', 'seemly': 'sh', 'seenby': 'sh', 'sekeen': 'sh',
                                'sekose': 'sh', 'senaeg': 'sh', 'setaeg': 'sh', 'skzill': 'sh',
                                'sleeky': 'sh', 'sokark': 'sh', 'solace': 'shaa', 'soleg': 'sh',
                                'sportc': 'sh', 'tajsis': 'sh', 'teeoro': 'sh', 'thedre': 'sh',
                                'toucan': 'sh', 'turban': 'sh', 'tutfas': 'sh', 'tuxcit': 'sh',
                                'tuyagr': 'sh', 'twigho': 'sh', 'urbant': 'sh', 'veilon': 'sh',
                                'velorc': 'sh', 'veloxe': 'sh', 'venexy': 'sh', 'vesper': 'sh',
                                'vigobr': 'sh', 'vigoro': 'sh', 'vinitt': 'sh', 'violle': 'sh',
                                'vionae': 'sh', 'viscas': 'sh', 'vitrin': 'sh', 'viva19': 'sh',
                                'vlanoi': 'sh', 'vmodes': 'sh', 'volote': 'sh', 'vonawe': 'sh',
                                'vorixw': 'sh', 'voshe': 'sh', 'vouewo': 'sh', 'voycol': 'sh',
                                'vxwear': 'sh', 'wafaaw': 'sh', 'wagseg': 'sh', 'wahmeg': 'sh',
                                'wajadf': 'sh', 'wakoba': 'sh', 'wander': 'sh', 'waterm': 'sh',
                                'watson': 'sh', 'waven': 'sh', 'wavesb': 'sh', 'wavyeg': 'sh',
                                'waymou': 'sh', 'wearar': 'sh', 'wearle': 'sh', 'wennas': 'sh',
                                'yaroby': 'shdebb', 'yoloco': 'wo', 'youlya': 'sh', 'younis': 'sh',
                                'youshs': 'sh', 'youurr': 'sh', 'yusrmo': 'sh', 'zaamof': 'wo',
                                'zadwea': 'sh', 'zagh': 'sh', 'zahiaf': 'sh', 'zahiz': 'sh',
                                'zainab': 'sh', 'zandes': 'sh', 'zashde': 'sh', 'zayaby': 'sh',
                                'zaylai': 'shb', 'zaytae': 'sh', 'zazzok': 'sh', 'zdstor': 'sh',
                                'zecote': 'sh', 'zelvia': 'sh', 'zenell': 'sh', 'zerobi': 'sh',
                                'zerowe': 'sh', 'zeyyla': 'sh', 'zezild': 'sh', 'zezoya': 'sh',
                }

# platform for the codes registered from the 736-code list (9 Dec)
STORE_PREFIX.update({
    'diviin': 'sh',
    'divost': 'sh',
    'doodle': 'sh',
    'dorian': 'sh',
    'dottje': 'sh',
    'drugst': 'sh',
    'dstore': 'sh',
    'dukant': 'sh',
    'eagle': 'sh',
    'ebroth': 'sh',
    'ebteka': 'sh',
    'ederma': 'sh',
    'efteka': 'sh',
    'egyboo': 'sh',
    'elbadr': 'sh',
    'elbeau': 'sh',
    'elclan': 'sh',
    'eldarw': 'sh',
    'elsall': 'sh',
    'elzeno': 'sh',
    'emajes': 'sh',
    'emelie': 'sh',
    'emood': 'sh',
    'etaras': 'sh',
    'family': 'sh',
    'farsha': 'sh',
    'fitspo': 'sh',
    'funfac': 'sh',
    'gant': 'sh',
    'getpal': 'sh',
    'gettap': 'sh',
    'giftop': 'sh',
    'groweg': 'sh',
    'hajara': 'sh',
    'hanafy': 'sh',
    'hanso': 'sh',
    'happyb': 'sh',
    'hareer': 'sh',
    'hayaaf': 'sh',
    'hayahl': 'sh',
    'hbi': 'sh',
    'hbshop': 'sh',
    'hebali': 'sh',
    'hejabi': 'sh',
    'helalg': 'sh',
    'homepr': 'sh',
    'hshome': 'sh',
    'impala': 'sh',
    'infini': 'sh',
    'iqmobi': 'sh',
    'iravin': 'sh',
    'itech': 'sh',
    'javasp': 'sh',
    'jawhar': 'sh',
    'jil': 'sh',
    'jovial': 'sh',
    'jozeeb': 'sh',
    'khanfo': 'sh',
    'kiabi': 'sh',
    'kiliim': 'sh',
    'kkcook': 'sh',
    'konouz': 'sh',
    'labell': 'sh',
    'ladyta': 'sh',
    'lavern': 'sh',
    'lillyy': 'sh',
    'linahf': 'sh',
    'lokale': 'sh',
    'madars': 'sh',
    'malak': 'sh',
    'manzze': 'sh',
    'maramz': 'sh',
    'marief': 'sh',
    'mawlah': 'sh',
    'maxmus': 'sh',
    'mcrs': 'sh',
    'melano': 'sh',
    'menscl': 'sh',
    'mighty': 'sh',
    'mimiim': 'sh',
    'mintra': 'sh',
    'mixman': 'sh',
    'mlameh': 'sh',
    'mofker': 'sh',
    'moodfr': 'sh',
    'moresh': 'sh',
    'myxprs': 'sh',
    'nagaho': 'sh',
    'nastre': 'sh',
    'nautoe': 'sh',
    'nefere': 'sh',
    'neferu': 'sh',
    'nobaeg': 'sh',
    'noogeg': 'sh',
    'novenc': 'sh',
    'numai': 'sh',
    'nunizc': 'sh',
    'nutbot': 'sh',
    'olympi': 'sh',
    'orderc': 'sh',
    'oregyp': 'sh',
    'petsla': 'sh',
    'pixish': 'sh',
    'plantc': 'sh',
    'pourel': 'sh',
    'powers': 'sh',
    'protei': 'sh',
    'ramlas': 'sh',
    'rawafr': 'sh',
    're3aya': 'sh',
    'realbe': 'sh',
    'rebelc': 'sh',
    'reebel': 'sh',
    'reefna': 'sh',
    'reform': 'sh',
    'ricrac': 'sh',
    'rustyl': 'sh',
    'sal': 'sh',
    'samson': 'sh',
    'sector': 'sh',
    'seelaz': 'sh',
    'sekemo': 'sh',
    'sengab': 'sh',
    'shahee': 'sh',
    'shamys': 'sh',
    'shop': 'sh',
    'shopba': 'sh',
    'shopbe': 'sh',
    'shoplo': 'sh',
    'shopou': 'sh',
    'sigmaf': 'sh',
    'sn2stu': 'sh',
    'snacks': 'sh',
    'snuggs': 'sh',
    'sofazo': 'sh',
    'sonywo': 'sh',
    'soulan': 'sh',
    'source': 'sh',
    'spaciv': 'sh',
    'stabra': 'sh',
    'store': 'sh',
    'switch': 'sh',
    'tankwa': 'sh',
    'techub': 'sh',
    'tekton': 'sh',
    'tempoe': 'sh',
    'thebag': 'sh',
    'thebat': 'sh',
    'thebla': 'sh',
    'thecof': 'sh',
    'themob': 'sh',
    'themon': 'sh',
    'thenes': 'sh',
    'thepaw': 'sh',
    'thesah': 'sh',
    'thetoy': 'sh',
    'threee': 'sh',
    'tiehou': 'sh',
    'tiesho': 'sh',
    'timber': 'sh',
    'tmhome': 'sh',
    'torine': 'sh',
    'tradel': 'sh',
    'treest': 'sh',
    'tupper': 'sh',
    'twenty': 'sh',
    'unions': 'sh',
    'upfuse': 'sh',
    'uptowe': 'sh',
    'varnas': 'sh',
    'venomt': 'sh',
    'versat': 'sh',
    'xoxoeg': 'sh',
    'zacsho': 'sh',
    'zainnu': 'sh',
    'zeisto': 'sh',
    'ziggyp': 'sh',
    'zimape': 'sh',
    'zinoxe': 'sh',
    'zoka': 'sh',
    'zurica': 'sh',
    'zynah': 'sh'
})
CATS = ('home', 'phones', 'grocery', 'beauty', 'books', 'fashion', 'kids', 'sports')
# a row's category comes from its store page path first (src_page), then from the reader's
# keyword rules, and only when neither says anything it lands in home with a catLow mark so
# it can be counted and reviewed instead of guessed at. The token map is a reviewed file
# (tools/cat_map.json), never a rule guessed at run time.
try:
    _cm = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cat_map.json'),
                         encoding='utf-8'))
except Exception as _e:
    _cm = {}
    print('cat map not loaded:', _e)
CAT_TOK = _cm.get('map') or {}
CAT_SKIP = _cm.get('skip') or {}
_CAT_RX = [(re.compile(r'(^|-)(kids?|girls?|boys?|baby|babys|new-born|newborn|junior|senior|toddler|'
                       r'infant|children|childrens|child)(-|$)'), 'kids'),
           (re.compile(r'(^|-)(home-living|home-decor|cushions?|tapestry|runner|bath-towels|mats|'
                       r'kitchen|furniture|bedding)(-|$)'), 'home'),
           (re.compile(r'(^|-)(basketball|sportswear|sports-backpacks|active-wear|active-products|'
                       r'gym|fitness|football)(-|$)'), 'sports'),
           (re.compile(r'(^|-)(beauty|makeup|cosmetics|perfume|skin-care|hair-care|body-care)(-|$)'),
            'beauty'),
           (re.compile(r'(^|-)(women|womens|woman|men|mens|shirts?|tops?|t-shirts?|tshirts?|tees?|bags?|'
                       r'shoes?|footwear|dresses?|dress|hoodies?|pants?|jeans|jackets?|coats?|sweaters?|'
                       r'sweatshirts?|cardigans?|blouses?|skirts?|suits?|abayas?|isdal|jalabiya|hijab|'
                       r'hijabs?|shawls?|scarves|scarf|handbags?|wallets?|belts?|watches?|watch|earrings?|'
                       r'necklaces?|bracelets?|rings?|accessor(y|ies)|sneakers?|sandals?|boots?|heels?|'
                       r'flats?|ballerina|slippers?|loafers?|socks?|lingerie|underwear|pajamas?|pj|'
                       r'night-shirts?|jumpsuit|tunic|kimonos?|vests?|polos?|blazer|blazers|trousers?|'
                       r'shorts?|sweatpants?|sweat-pants?|leggings?|swimwear|swimsuits?|burkini|bathrobe|'
                       r'gabardine|linen|cotton|denim|knitwear|pullovers?|clothing|wear|fashion|brooch|'
                       r'gloves|hats|caps?|pumps|mules|beret|bandana|coverups|tuxedo|etamin|crepe|chiffon|'
                       r'jaket|jacket)(-|$)'), 'fashion')]
_CAT_AR = {'\u0634\u0646\u0637': 'fashion', '\u062d\u0631\u064a\u0645\u064a': 'fashion',
           '\u0631\u062c\u0627\u0644\u064a': 'fashion', '\u0645\u0644\u0627\u0628\u0633': 'fashion',
           '\u0627\u0637\u0641\u0627\u0644': 'kids', '\u0627\u0648\u0644\u0627\u062f\u064a': 'kids',
           '\u0628\u0646\u0627\u062a\u064a': 'kids', '\u0628\u064a\u0628\u064a': 'kids',
           '\u0645\u0641\u0631\u0648\u0634\u0627\u062a': 'home'}


def _seg_cat(seg):
    t = urllib.parse.unquote(seg).strip().lower()
    if t in CAT_TOK:
        return CAT_TOK[t]
    if t in CAT_SKIP:
        return None
    for k, v in _CAT_AR.items():
        if k in t and len(k) > 2:
            return v
    for rx, c in _CAT_RX:
        if rx.search(t):
            return c
    return None


CAT_PATH_TOK = {str(k).lower(): v for k, v in (_cm.get('cat_path') or {}).items()}
CAT_PATH_SKIP = set(str(x).lower() for x in (_cm.get('cat_path_skip') or []))
CAT_PATH_AR = {str(k).lower(): v for k, v in (_cm.get('cat_path_ar') or {}).items()}
_CP_SPLIT = re.compile(r'[^0-9a-z\u0600-\u06ff]+')


def _cp_phrase(seg):
    """One breadcrumb segment -> category, or None when it does not name a section."""
    t = re.sub(r'\s+', ' ', str(seg or '')).strip().lower()
    if not t or t in CAT_PATH_SKIP:
        return None
    for part in re.split(r'\s+-\s+|\s*[|/]\s*', t):
        part = part.strip()
        if not part or part in CAT_PATH_SKIP:
            continue
        if part in CAT_PATH_TOK:
            return CAT_PATH_TOK[part]
        for k, v in CAT_PATH_AR.items():
            if k in part and len(k) > 2:
                return v
        votes = collections.Counter()
        for tok in _CP_SPLIT.split(part):
            if not tok or tok in CAT_PATH_SKIP:
                continue
            if tok in CAT_PATH_TOK:
                votes[CAT_PATH_TOK[tok]] += len(tok)
        if votes:
            top = votes.most_common(2)
            if len(top) == 1 or top[0][1] > top[1][1]:
                return top[0][0]
    return None


def cat_from_cat_path(row):
    """The store's own breadcrumb (cat_path) decides the section; deepest named shelf first."""
    raw = row.get('cat_path')
    if not raw:
        return None
    txt = html.unescape(str(raw)).strip().lower()
    if not txt:
        return None
    segs = [s.strip() for s in re.split(r'>|\u203a|\u00bb|/', txt) if s.strip()]
    for seg in reversed(segs):
        got = _cp_phrase(seg)
        if got:
            return got
    return None


def cat_from_row(row):
    """(category, source). Source is catpath, path, keywords or undetermined."""
    cp = cat_from_cat_path(row)
    if cp:
        return cp, 'catpath'
    page = str(row.get('src_page') or '').strip().lower()
    if page:
        got = [c for c in (_seg_cat(x) for x in page.split('/') if x) if c]
        if got:
            for c in ('kids', 'home', 'sports', 'beauty', 'fashion'):
                if c in got:
                    return c, 'path'
    c = str(row.get('c') or '').strip().lower()
    if c in CATS:
        return c, 'keywords'
    return 'home', 'undetermined'

OF_TYPES = ('extra', 'qty', 'spend', 'install', 'code')
# who a product is for. Only words the store itself prints in the title or the URL slug
# count: a row that names nobody stays unclassified rather than being guessed at.
AUD_WORDS = (
    ('men', re.compile(r'رجالي|رجالى|للرجال|رجال|رجولي|(?:^|[^a-z])(?:men|man|male|mens)(?:[^a-z]|$)', re.I)),
    ('women', re.compile(r'حريمي|حريمى|نسائي|نسائى|للنساء|نساء|ستاتي|(?:^|[^a-z])(?:women|woman|female|womens|ladies|lady)(?:[^a-z]|$)', re.I)),
    ('kids', re.compile(r'ولادي|ولادى|أولادي|اولادي|أطفال|اطفال|طفولي|طفل|طفلة|رضع|مواليد|بناتي|بناتى|أولاد|اولاد|(?:^|[^a-z])(?:kid|kids|boy|boys|girl|girls|baby|infant|infants|toddler|children|child|junior)(?:[^a-z]|$)', re.I)),
)
AUD_UNISEX = re.compile(r'unisex|للجنسين', re.I)
AUD_KEYS = ('men', 'women', 'kids', 'none')
# a row that must not sit in the clothing section or the outfit pool even when the store files
# it under fashion or kids: underwear, socks, sleepwear, swimwear, and multi-packs. The words
# are the studio's own list. A bundle pattern only fires on a title that also names a garment,
# so «طقم حبر» and «طقم سماعات» keep their place. The row itself stays in the catalogue.
_L = r'(?:^|[^a-z0-9])'
_R = r'(?:s|es)?(?:[^a-z0-9]|$)'
CLX_UNDER = tuple(re.compile(_L + w + _R, re.I) for w in (
    'under ?pants', 'underpants', 'underwear', 'boxers?', 'briefs', 'trunks', 'socks?',
    'singlet', 'undershirt', 'thermal', 'pyjamas?', 'pajamas?', 'nightwear', 'swimwear',
    'swimsuit', 'bikini', 'bra', 'lingerie')) + tuple(re.compile(w, re.I) for w in (
    'بوكسر', 'كلسون', 'ملابس داخلية', 'لبس داخلي', 'شرابات', 'شراب', 'فانلة داخلية',
    'بيجامة', 'بيجامه', 'بيجاما', 'مايوه', 'بكيني', 'حمالة صدر', 'سوتيان', 'ملابس سباحة',
    'ملابس السباحة'))
CLX_GARMENT = tuple(re.compile(_L + w + _R, re.I) for w in (
    't-?shirts?', 'tshirts?', 'tees?', 'shirts?', 'blouses?', 'tops?', 'sweatshirts?',
    'hoodies?', 'sweaters?', 'pullovers?', 'polos?', 'pants?', 'trousers?', 'jeans?',
    'shorts?', 'skirts?', 'dress(?:es)?', 'jackets?', 'coats?', 'blazers?', 'cardigans?',
    'leggings?', 'tunic', 'jumpsuit', 'tracksuit', 'pyjamas?', 'pajamas?', 'romper',
    'bodysuit', 'vest', 'sweatpants?', 'joggers?', 'suit', 'uniform', 'abaya', 'kaftan'
    )) + tuple(
    re.compile(w, re.I) for w in (
        'تيشيرت', 'تي شيرت', 'تشيرت', 'قميص', 'بلوزة', 'بلوز', 'توب', 'سويت شيرت', 'هودي',
        'بلوفر', 'تريكو', 'بنطلون', 'بنطال', 'جينز', 'شورت', 'جيبة', 'جيب', 'تنورة', 'تنوره',
        'فستان', 'جاكيت', 'كارديجان', 'بالطو', 'معطف', 'بليزر', 'ليجن', 'تونيك', 'سالوبيت',
        'بدلة', 'طقم رياضي', 'عباية', 'عبايه', 'ملابس', 'دفاية'))
CLX_BUNDLE = tuple(re.compile(_L + w, re.I) for w in (
    'pack of', 'bundle', 'set of')) + tuple(re.compile(w, re.I) for w in (
        r'\(\s*[2-9]\s*\)', 'مجموعة', 'طقم', 'قطعت', 'عدد [2-9]',
        r'عبوة من\s*(?:[2-9]|قطعت|اثن)'))
# a shoe is not underwear: «Cloudfoam Sock Shoes» names a shoe style, so a title that names
# footwear is left in the clothing section whatever else it says
CLX_FOOT = tuple(re.compile(_L + w + _R, re.I) for w in (
    'shoes?', 'sneakers?', 'trainers?', 'sandals?', 'slippers?', 'boots?', 'footwear'
    )) + tuple(re.compile(w, re.I) for w in (
    'حذاء', 'احذية', 'أحذية', 'جزمة', 'جزم', 'شوز', 'سنيكر', 'صندل', 'شبشب', 'كوتشي'))


def aud_of(row):
    """'men' / 'women' / 'kids' when the row itself says so, else None.

    Reads the title and the category path inside the product URL, nothing else. Two
    audiences in one title («رجالي ونسائي») or no audience word at all both give None:
    an empty field is honest, a guess is not.
    """
    t_ = str(row.get('t') or '')
    u_ = str(row.get('u') or '')
    path_ = u_.split('://', 1)[-1]
    path_ = path_.split('/', 1)[1] if '/' in path_ else ''
    path_ = re.sub(r'[-_/.]+', ' ', path_).lower()
    for txt in (t_, path_):
        if not txt:
            continue
        if AUD_UNISEX.search(txt):
            return None
        found = [a_ for a_, rx_ in AUD_WORDS if rx_.search(txt)]
        if len(found) == 1:
            return found[0]
        if len(found) > 1:
            # «ولادي» and «رجالي» together still means the child, not the adult
            return 'kids' if 'kids' in found else None
    return None
# the offer card the app draws takes its own vocabulary: pct, code, spend, bank (anything
# else prints as «عرض»), so the row badges are translated rather than passed through
OF_TYPE_OUT = {'install': 'bank', 'qty': 'spend', 'spend': 'spend', 'code': 'code'}
OF_CAMPAIGN_LABEL = {'bank': 'عرض بنكي', 'flash': 'عرض فلاش'}
OF_GENERIC_COND = ('بيتطبق في السلة', 'بيتطبق حسب البنك والبطاقة')
OFFERS_MAX_BYTES = 2 * 1024 * 1024
# the search-index row shape version. tools/build_search.js stamps it, and a manifest whose
# index predates it is rebuilt once so the category filter finds the audience code.
INDEX_REV = 'aud1'


def num(v):
    """A number out of whatever the source printed: «من 145.00 جنيه» -> 145.0."""
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s_ = re.sub(r'[^0-9.]', '', str(v).strip().translate(AR_DIGITS))
    try:
        return float(s_) if s_ else None
    except Exception:
        return None


def store_from_url(u):
    """The store a row belongs to, from the shop's own domain, or None."""
    host = str(u or '').lower()
    for s_ in STORES:
        if s_ in host:
            return s_
    return None


def clean_of(offers):
    """The badge list a product card shows: [{ty, lbl, cond}], capped and typed.

    It is display data and nothing else: it never enters a counter, a band or a shard
    order. Unknown `ty` values are dropped rather than guessed at.
    """
    out = []
    if not isinstance(offers, list):
        return out
    for o_ in offers[:4]:
        if not isinstance(o_, dict):
            continue
        ty_ = str(o_.get('ty') or '').strip().lower()
        if ty_ not in OF_TYPES:
            continue
        item = {'ty': ty_}
        lbl_ = str(o_.get('lbl') or '').strip()[:40]
        cond_ = str(o_.get('cond') or '').strip()[:80]
        if lbl_:
            item['lbl'] = lbl_
        if cond_:
            item['cond'] = cond_
        if len(item) > 1:
            out.append(item)
    return out
# a quantity offer spelled out in the product title, and the units that mean the digits are a
# pack size rather than a «2+1» deal
OF_QTY = (re.compile(r'عرض\s*[\u0600-\u06FF\s]{0,8}\d+\s*\+\s*\d+'),
          re.compile(r'\d+\s*\+\s*\d+\s*[\u0600-\u06FF\s]{0,6}?(?:مجان|مجانا|مجاناً)'),
          re.compile(r'\d+\s*\+\s*\d+\s*(?:free)', re.I),
          re.compile(r'(?:اشتري|اشترى|اشترِ)\s*[\u0600-\u06FF\s\d]{0,15}?(?:واحصل|و\s*احصل)'))
OF_SPEC = re.compile(r'\s*(?:جرام|جم\b|GB|RAM|مل|لتر|وات|كجم|مم|سم|بوصة|شهر|شهور)', re.I)


# a group compares one product across stores: two members whose titles name different kinds of
# thing (a cartridge and the printer it fits) are not the same product at a better price
GROUP_WORDS = {
    'ink': ('حبر', 'كارتريدج', 'خرطوشة', 'خرطوشه', 'تونر', 'ink', 'cartridge', 'toner'),
    'printer': ('طابعة', 'طابعه', 'printer'),
    'battery': ('بطارية', 'بطاريات', 'battery', 'batteries'),
    'charger': ('شاحن', 'charger'),
    'case': ('جراب', 'كفر', 'case', 'cover'),
}
GROUP_CLASHES = (('ink', 'printer'), ('battery', 'charger'))
GROUP_MAX_SPREAD = None     # type rule only: a wide gap between two stores is a real offer, not a wrong match


def clx_of(row):
    """True when the row must stay out of the clothing section and the outfit pool.

    Only rows the store files under fashion or kids are looked at. Underwear, socks, sleepwear
    and swimwear go by their own words; a multi-pack only counts when the title also names a
    garment, so a printer cartridge set or a pair of headphones keeps its place.
    """
    if str(row.get('c') or '') not in ('fashion', 'kids'):
        return False
    t_ = str(row.get('t') or '')
    if not t_:
        return False
    if any(rx.search(t_) for rx in CLX_FOOT):
        return False
    if any(rx.search(t_) for rx in CLX_UNDER):
        return True
    return (any(rx.search(t_) for rx in CLX_BUNDLE)
            and any(rx.search(t_) for rx in CLX_GARMENT))


def title_kinds(title):
    """Which kinds of thing a title names, for the group guards above."""
    t_ = str(title or '').lower()
    return {k for k, ws in GROUP_WORDS.items() if any(w in t_ for w in ws)}


def derive_of(row):
    """The condition badges a row's own data already proves, when the reader sent none.

    Nothing is scraped and nothing is guessed: the extra-discount percent is the row's own
    `extra`, the bank tag is the store's own campaign tag, and a quantity offer is only taken
    when the title spells it out («عرض 2 + 1 مجاني», «5+1Free»). A title that merely says
    «هدية» or «مجان» proves no condition and gets no badge.
    """
    out = []
    x = num(row.get('extra'))
    if x and x > 0:
        b = {'ty': 'extra', 'lbl': 'خصم إضافي %d٪' % round(x)}
        mx = num(row.get('extraMax'))
        if mx:
            b['cond'] = 'بحد أقصى %d جنيه' % int(mx)
        else:
            b['cond'] = 'بيتطبق بكود الخصم' if row.get('exk') == 'coupon' else 'بيتطبق في السلة'
        out.append(b)
    if str(row.get('campaign') or row.get('grp') or '').strip().lower() == 'bank':
        out.append({'ty': 'install', 'lbl': 'عرض بنكي', 'cond': 'بيتطبق حسب البنك والبطاقة'})
    t_ = str(row.get('t') or '')
    # the title is the second place a stacked discount is written down: only a title that
    # spells the percent out counts, and a coupon title says so in the badge
    if not x:
        tx = read_extra('', t_)
        if tx:
            out.append({'ty': 'extra', 'lbl': 'خصم إضافي %d٪' % tx,
                        'cond': 'بيتطبق بكود الخصم' if extra_kind(t_) else 'بيتطبق في السلة'})
    for rx in OF_QTY:
        m = rx.search(t_)
        if not m:
            continue
        if OF_SPEC.match(t_[m.end():]):
            break
        out.append({'ty': 'qty', 'lbl': 'عرض كمية', 'cond': m.group(0).strip()[:40]})
        break
    return out[:4]


PRIORITY_ROWS = 40          # deepest discounts = what the home screen shows


def now_iso():
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def enc_url(url):
    """A url a server will accept: only the non-ASCII characters are percent-encoded, so an
    Arabic product path stops coming back as 400 while every ascii url stays byte for byte."""
    u = str(url or '')
    if all(ord(ch) < 128 for ch in u):
        return u
    return ''.join(ch if ord(ch) < 128 else urllib.parse.quote(ch) for ch in u)


def fetch(url, timeout=12):
    url = enc_url(url)
    fd, tmp = tempfile.mkstemp(suffix='.html')
    os.close(fd)
    cmd = ['curl', '-sSL', '--http1.1', '-m', str(timeout), '-A', UA,
           '-H', 'Accept-Language: ar-EG,ar;q=0.9', '-o', tmp, '-w', '%{http_code}', url]
    try:
        out = subprocess.run(cmd, capture_output=True, timeout=timeout + 5)
        code = int(out.stdout.decode().strip()[-3:])
    except Exception:
        code = 0
    body = ''
    try:
        with open(tmp, encoding='utf-8', errors='ignore') as f:
            body = f.read()
    except Exception:
        pass
    finally:
        try:
            os.unlink(tmp)
        except Exception:
            pass
    return body, code


def num(s):
    m = re.search(r'([0-9]+(?:\.[0-9]+)?)', str(s).replace(',', ''))
    return float(m.group(1)) if m else None


def offer_prices(h, key):
    """{offer_id: price} for marketplace pages, using the given price key."""
    h2 = h.replace('\\', '')
    pos = [m.start() for m in re.finditer(r'"offer_id":"', h2)]
    out = {}
    if pos:
        for i, p in enumerate(pos):
            seg = h2[p:pos[i + 1] if i + 1 < len(pos) else p + 8000]
            oid = re.search(r'"offer_id":"([^"]+)"', seg)
            m = re.search(r'"%s":([0-9.]+)' % key, seg)
            if oid and m and float(m.group(1)) > 0:
                out[oid.group(1)] = float(m.group(1))
        return out
    for m in re.finditer(r'"%s"\s*:\s*"?([0-9]+(?:\.[0-9]+)?)' % key, h2):
        v = float(m.group(1))
        if v > 0:
            out[str(len(out))] = v
    return out


def nuxt_price(h):
    """hyperone (Nuxt/devalue): the page embeds a flat array and objects hold
    indices into it. The first "price" in the HTML belongs to a related item,
    so resolve the product object instead of regexing the first number."""
    import json as _json
    m = re.search(r'<script[^>]*id="__NUXT_DATA__"[^>]*>(.*?)</script>', h, re.S)
    if not m:
        return None
    try:
        arr = _json.loads(m.group(1))
    except Exception:
        return None
    for v in arr:
        if not isinstance(v, dict) or 'price' not in v:
            continue
        if 'sku' not in v and 'name' not in v:
            continue
        p = v['price']
        if isinstance(p, int) and 0 <= p < len(arr):
            p = arr[p]
        if isinstance(p, (int, float)) and p > 0:
            return round(float(p), 2)
    return None


# ---------------------------------------------------------------- JSON-LD product offers
# The one structured block most stores publish whatever their theme is. A price is taken only
# when the page's own offers agree with it: a page that carries several different offers and
# none equal to the price we hold returns nothing, because picking one of them would put a
# price on the card that the product does not have.
LD_RX = re.compile(r'<script[^>]*type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', re.S | re.I)
LD_IN = ('InStock', 'LimitedAvailability', 'OnlineOnly', 'PreOrder', 'InStoreOnly')
LD_OUT = ('OutOfStock', 'SoldOut', 'Discontinued')


def _ld_url_key(u):
    u = str(u or '').strip().lower()
    u = re.sub(r'^[a-z]+://', '', u)
    u = re.sub(r'^www\.', '', u)
    return u.split('#')[0].split('?')[0].rstrip('/')


def _ld_walk(o, out):
    if isinstance(o, dict):
        t = o.get('@type')
        ts = t if isinstance(t, list) else [t]
        if 'Product' in ts or 'ProductGroup' in ts:
            out.append(o)
        for v in o.values():
            _ld_walk(v, out)
    elif isinstance(o, list):
        for v in o:
            _ld_walk(v, out)


def _ld_num(v):
    try:
        return float(str(v).replace(',', '').strip())
    except Exception:
        return None


def ld_offers(body, url=''):
    """[(price, availability word)] for the offers on this page, [] when it carries none.

    A page that also embeds offers for recommended products is filtered down to the product
    whose own url is the page's url, so a neighbour's price never stands in for this one.
    """
    prods = []
    for m in LD_RX.finditer(body or ''):
        try:
            _ld_walk(json.loads(m.group(1).strip()), prods)
        except Exception:
            continue
    if not prods:
        return []
    key = _ld_url_key(url)
    if key:
        mine = [p_ for p_ in prods if _ld_url_key(p_.get('url') or p_.get('@id')) == key]
        if mine:
            prods = mine
    res = []
    for pr in prods:
        offs = pr.get('offers')
        if isinstance(offs, dict):
            offs = [offs]
        for o in offs or []:
            if not isinstance(o, dict):
                continue
            subs = o.get('offers') if isinstance(o.get('offers'), list) else [o]
            for x in subs:
                if not isinstance(x, dict):
                    continue
                p_ = _ld_num(x.get('price'))
                if p_ is None or p_ <= 0:
                    continue
                res.append((p_, str(x.get('availability') or '').rstrip('/').split('/')[-1]))
    return res


def ld_ranges(body, url=''):
    """[(low, high)] for every offer that states a price RANGE instead of one price.

    A product sold in sizes states an aggregate offer: the cheapest size and the dearest one.
    Neither of them is the price of the row we hold, so a page like that never writes a price
    of its own; it may only confirm a price we already have.
    """
    prods = []
    for m in LD_RX.finditer(body or ''):
        try:
            _ld_walk(json.loads(m.group(1).strip()), prods)
        except Exception:
            continue
    if not prods:
        return []
    key = _ld_url_key(url)
    if key:
        mine = [p_ for p_ in prods if _ld_url_key(p_.get('url') or p_.get('@id')) == key]
        if mine:
            prods = mine
    out = []
    for pr in prods:
        offs = pr.get('offers')
        if isinstance(offs, dict):
            offs = [offs]
        for o in offs or []:
            if not isinstance(o, dict):
                continue
            subs = o.get('offers') if isinstance(o.get('offers'), list) else [o]
            for x in subs:
                if not isinstance(x, dict):
                    continue
                lo = _ld_num(x.get('lowPrice'))
                hi = _ld_num(x.get('highPrice'))
                if lo is None and hi is None:
                    continue
                if lo is None:
                    lo = hi
                if hi is None:
                    hi = lo
                if lo and hi and lo > 0 and hi > 0 and abs(hi - lo) >= 0.5:
                    out.append((lo, hi))
    return out


# not every store states its price in a product offer block: the ones built on woocommerce
# print it in an amount span, and others carry an itemprop="price" or a price meta tag. Those
# are read only when the page states exactly ONE price: two of them mean a range, a strikethrough
# original next to a sale price, or a related product, and then nothing is written at all.
RE_FB_WOO = re.compile(r'<span[^>]*class="[^"]*woocommerce-Price-amount[^"]*"[^>]*>(.*?)</span>',
                       re.I | re.S)
RE_FB_IP = re.compile(r'itemprop=["\']price["\'][^>]*?content=["\']([0-9.,]+)', re.I)
RE_FB_IP2 = re.compile(r'content=["\']([0-9.,]+)["\'][^>]*?itemprop=["\']price["\']', re.I)
RE_FB_META = re.compile(r'<meta[^>]+(?:property|name)=["\']'
                        r'(?:product:price:amount|og:price:amount|twitter:data1)["\'][^>]+'
                        r'content=["\']([0-9.,]+)', re.I)


def fb_nums(s):
    """The positive numbers in a markup fragment, Arabic digits read as Latin ones."""
    s = re.sub(r'<[^>]+>', ' ', s.translate(AR_DIGITS))
    out = []
    for m in re.finditer(r'[0-9][0-9.,\s]*', s):
        t = m.group(0).replace(' ', '').replace('\u00a0', '').replace(',', '')
        try:
            v = float(t)
        except Exception:
            continue
        if v > 0:
            out.append(round(v, 2))
    return out


def fb_price(body):
    """The single price the page markup states, or None when it states none or several."""
    if not body:
        return None
    found = set()
    for m in RE_FB_WOO.finditer(body):
        found.update(fb_nums(m.group(1)))
    for rx in (RE_FB_IP, RE_FB_IP2, RE_FB_META):
        for m in rx.finditer(body):
            found.update(fb_nums(m.group(1)))
    if len(found) != 1:
        return None
    return found.pop()


def ld_price(body, url, old):
    """The page's price, or None when the page does not settle on one."""
    offs = ld_offers(body, url)
    rng = ld_ranges(body, url)
    if old and any(abs(old - p) < 0.5 or abs(old - p) <= 0.01 * old for p, _ in offs):
        # the page still states the price we hold, so that price is confirmed whatever else it
        # also prints
        return old
    if rng:
        # a price range is not our product's price: the cheapest and the dearest size are both
        # wrong for a row that stands for one product. The only thing a range may do is confirm
        # a price we already hold when it names that price as one of its ends.
        if old and any(abs(old - lo) < 0.5 or abs(old - hi) < 0.5 for lo, hi in rng):
            return old
        return None
    if not offs:
        # no offer block on the page: fall back to the one price its markup states, under the
        # same ratio a real price move can explain. A page that states several prices writes
        # nothing, and the row stays as it was.
        p = fb_price(body)
        if p is None:
            return None
        if old and (p < old * 0.25 or p > old * 3.0):
            return None
        return p
    if len({round(p, 2) for p, _ in offs}) != 1:
        # several prices on the page and none of them is the one we hold: variants or a
        # neighbour's offer. Which one is our row is a guess, so nothing is written.
        return None
    # the page's own markup must agree with the offer block: two readers of the same page
    # stating two different prices means one of them is reading something else
    fb = fb_price(body)
    if fb is not None and abs(fb - offs[0][0]) > max(1.0, 0.01 * offs[0][0]):
        return None
    if any(abs(old - p) < 0.5 or (old and abs(old - p) <= 0.01 * old) for p, _ in offs):
        return old
    distinct = {round(p, 2) for p, _ in offs}
    if len(distinct) != 1:
        return None
    p = offs[0][0]
    # a page stating a quarter of our price, or three times it, is stating something else:
    # another product, another currency or a variant we did not record. Nothing is written.
    if old and (p < old * 0.25 or p > old * 3.0):
        return None
    return p


def ld_avail(body, url):
    """True buyable, False out of stock, None when the offers disagree or say nothing."""
    offs = ld_offers(body, url)
    words = {w for _, w in offs if w}
    if not words:
        return None
    if words & set(LD_OUT):
        return False if not (words & set(LD_IN)) else None
    if words & set(LD_IN):
        return True
    return None


def is_challenge(body):
    """A 200 that is really a bot wall: no price, no stock, nothing may be written from it."""
    if not body:
        return False
    head = body[:6000].lower()
    if '_cf_chl_opt' in head or 'cf-challenge' in head:
        return True
    if 'verifying your connection' in head:
        return True
    return ('just a moment' in head and 'cloudflare' in head)


def kenzz_promo(body, url=''):
    """(normal price, code price, code) from a kenzz product page, or None.

    kenzz prints the seller's original price, a sale price, and a box telling the shopper to
    copy the promo code that the sale price needs. The sale price is therefore not a price
    anyone can pay without the code, so the normal price is the original one.
    """
    if not body:
        return None
    # the page carries recommendation cards too, so the pair is read from the block of the
    # product this url names, never from whichever pair happens to come first
    seg = body
    pid = re.search(r"/product/([A-Za-z0-9]+)", str(url or ""))
    if pid:
        at = body.find(chr(34) + "id" + chr(34) + ":" + chr(34) + pid.group(1) + chr(34))
        if at > 0:
            seg = body[at:at + 4000]
    o_ = re.search(r'"originalPrice"\s*:\s*"([0-9.]+)"', seg)
    s_ = re.search(r'"salePrice"\s*:\s*"([0-9.]+)"', seg)
    c_ = re.search(r'promo_container_codeText[^>]*>\s*([A-Za-z0-9\-]{3,20})\s*<', body)
    if not (o_ and s_ and c_):
        return None
    o_v, s_v = num(o_.group(1)), num(s_.group(1))
    if not o_v or not s_v or o_v <= s_v:
        return None
    return o_v, s_v, c_.group(1).strip()


def read_price(store, body, url, old):
    if store == 'btech':
        off = offer_prices(body, 'final_price')
        pin = re.search(r'offering_id=([0-9a-fA-F-]+)', url or '')
        if pin and pin.group(1) in off:
            return off[pin.group(1)]
        vals = list(off.values())
        if not vals:
            return None
        if any(abs(old - v) < 0.5 for v in vals):
            return old
        return vals[0]
    if store == 'dream2000':
        # the theme prints an out-of-stock badge on the product; the i18n dictionary also
        # carries the same words on every page, so only the badge element counts
        m = re.search(r"x-badges-content='([^']*)'", body)
        if m and '\u0646\u0641\u062f' in m.group(1):
            return False
        m = re.search(r'"availability"\s*:\s*"([^"]+)"', body)
        if m and m.group(1) in SCHEMA_IN:
            return True
        return None
    if store == 'unionaire':
        if re.search(r'class="stock out-of-stock"', body) or 'stock-status__out-of-stock' in body:
            return False
        if re.search(r'class="stock in-stock"', body):
            return True
        return None
    if store == 'amazon':
        off = offer_prices(body, 'priceAmount')
        vals = list(off.values())
        if not vals:
            return None
        if any(abs(old - v) < 0.5 for v in vals):
            return old
        distinct = {round(v, 2) for v in vals}
        return vals[0] if len(distinct) == 1 else None
    if store == 'rayashop':
        m = re.search(r'\\?"price\\?":([0-9.]+),\\?"itemCondition', body)
        return num(m.group(1)) if m else None
    if store == 'dream2000':
        m = re.search(r'\\?"price\\?":\{\\?"amount\\?":([0-9.]+)', body)
        return num(m.group(1)) if m else None
    if store == 'hyperone':
        return nuxt_price(body)
    if store == 'cairosales':
        m = re.search(r'id="our_price_display"[^>]*content="([0-9.]+)"', body)
        return num(m.group(1)) if m else None
    if store == 'kenzz':
        pr = kenzz_promo(body, url)
        if pr:
            # the normal price is what the row stores; the code price travels beside it
            KENZZ_PROMO[str(url or '').strip()] = (pr[1], pr[2])
            return pr[0]
        KENZZ_PROMO.pop(str(url or '').strip(), None)
        return ld_price(body, url, old)
    if ld_store(store):
        return ld_price(body, url, old)
    return None


SCHEMA_IN = ('https://schema.org/InStock', 'https://schema.org/LimitedAvailability',
             'https://schema.org/OnlineOnly', 'https://schema.org/PreOrder')


def parse_ts(v):
    """Tolerant timestamp parser: the catalogue carries '2026-12-08T13:52+02:00' from this
    script, '...T10:00:00Z' from the scrapers and history points. The old minute-only
    parser silently failed on the second-precision form, which made every row look ancient
    to the queue and made a row with a timestamp count as having none."""
    if not v:
        return None
    t = str(v).strip()
    if t.endswith('Z'):
        t = t[:-1] + '+00:00'
    try:
        d = datetime.fromisoformat(t)
    except Exception:
        d = None
    if d is None:
        for fmt in ('%Y-%m-%dT%H:%M%z', '%Y-%m-%dT%H:%M:%S%z', '%Y-%m-%dT%H:%M', '%Y-%m-%d'):
            try:
                d = datetime.strptime(t, fmt)
                break
            except Exception:
                continue
    if d is None:
        return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return d


def canon_ts(v):
    """A timestamp in the one shape the app is promised: Cairo wall clock, minute precision,
    '+02:00' offset. The catalogue still carries three older shapes (the scrapers' '+0200', the
    runner's 'Z', and minute-only), and a browser that accepts only the standard ISO form reads
    the old ones as an invalid date, which shows up as an empty «آخر تأكيد» on the card."""
    d = v if isinstance(v, datetime) else parse_ts(v)
    if d is None:
        return None
    return d.astimezone(timezone(timedelta(hours=2))).strftime('%Y-%m-%dT%H:%M:%S+02:00')


def row_age_days(r, now_utc=None):
    """Days since this row's price was last confirmed, or None when it has no timestamp."""
    d = parse_ts(r.get('v'))
    if d is None:
        return None
    return ((now_utc or datetime.now(timezone.utc)) - d).total_seconds() / 86400.0


def seen_day(seen, rid):
    """The day this row was last read, as a date, or None when we have no record."""
    s_ = seen.get(rid)
    if not s_:
        return None
    return parse_day(s_)


def row_age_days_seen(r, seen, now_utc):
    """Days since this row was last confirmed: the younger of the price's own age and the
    last successful read. `v` keeps its meaning and is never rewritten to fake freshness."""
    a = row_age_days(r, now_utc)
    d = seen_day(seen, str(r.get('id') or ''))
    if d is None:
        return a
    b = float((now_utc.date() - d).days)
    return b if a is None else min(a, b)


def is_bank(r):
    """A bank / instalment offer is not a product.

    It has no price to confirm, no discount to count, no age to mark and no «آخر تأكيد»
    badge. It lives in the same chunk files with ty:"bank", v:0 and its own terms,
    months, min and endsAt, and it never enters a discount counter or a stale counter.
    """
    return str(r.get('ty') or '') == 'bank'


def parse_day(v):
    """A calendar day (an offer's endsAt) as a date, or None when there is no usable date."""
    if not v:
        return None
    d = parse_ts(v)
    if d is not None:
        return d.date()
    try:
        return datetime.strptime(str(v).strip()[:10], '%Y-%m-%d').date()
    except Exception:
        return None


def read_avail(store, body, url=''):
    """True = the store page says buyable, False = out of stock, None = page does not say.

    Every store is read through its own structured signal. A plain text search for
    the Arabic "out of stock" words is worthless: the theme dictionary carries them on
    every page (a naive probe once called 93 of 120 pages sold out, all template text).
    If a reader ever breaks, the per-store sanity guard in main() drops its writes
    instead of marking a whole store dead.
    """
    if not body:
        return None
    if ld_store(store):
        return ld_avail(body, url)
    if store in ('rayashop', 'btech', 'shorouk'):
        m = re.search(r'"availability"\s*:\s*"([^"]+)"', body)
        if not m:
            return None
        v = m.group(1)
        if v in SCHEMA_IN:
            return True
        if 'OutOfStock' in v or 'SoldOut' in v or 'Discontinued' in v:
            return False
        return None
    if store == 'cairosales':
        m = re.search(r'property="product:availability"\s+content="([^"]+)"', body)
        if m:
            v = m.group(1).strip().lower()
            if v in ('instock', 'in stock', 'available'):
                return True
            if v in ('outofstock', 'oos', 'unavailable', 'soldout'):
                return False
        return None
    if store == 'hyperone':
        m = re.search(r'<script[^>]*id="__NUXT_DATA__"[^>]*>(.*?)</script>', body, re.S)
        if not m:
            return None
        try:
            arr = json.loads(m.group(1))
        except Exception:
            return None
        for v in arr:
            if not isinstance(v, dict) or 'stock' not in v:
                continue
            if 'sku' not in v and 'name' not in v:
                continue
            q = v['stock']
            if isinstance(q, int) and 0 <= q < len(arr):
                q = arr[q]
            if isinstance(q, (int, float)):
                return q > 0
        return None
    if store == 'amazon':
        i = body.find('id="availability"')
        if i > 0:
            seg = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', body[i:i + 900]))
            if re.search('غير متوفر|Currently unavailable', seg):
                return False
            if re.search('تبقى|متوفر|Only \\d+ left|In Stock', seg):
                return True
        if 'id="outOfStock"' in body:
            return False
        if 'id="add-to-cart-button"' in body:
            return True
        return None
    return None


def plan_clock(cache, proc_t0):
    """Pick this process's reading clock.

    A rejected push makes the workflow reset to origin/main and run the script again inside
    the same job. That retry must NOT read pages again: it re-applies what the first attempt
    already read and gets the commit out. Reading a second time is what ran two rounds past
    the 20-minute job timeout on 2026-12-08 and lost them entirely.
    """
    if 'job_t0' not in cache:
        cache['job_t0'] = proc_t0
        cache['t0'] = proc_t0
        return 'first attempt'
    cache['no_read'] = True
    left = (cache['job_t0'] + JOB_BUDGET_MIN * 60 - proc_t0) / 60.0
    return 'retry with %.1f min left in the job: re-applying cached reads, no new requests' % left


def reading_deadline(cache):
    # never read past the job's own end: SAFETY_MIN is kept back for the shard rewrite,
    # the index rebuild, the commit and the push
    return min(cache['t0'] + DEADLINE_MIN * 60,
               cache['job_t0'] + (JOB_BUDGET_MIN - SAFETY_MIN) * 60)


def page_text(body):
    """The page as the reader sees it: tags and scripts out, whitespace collapsed.

    A store that writes «احصل على خصم 5% عند استخدام كود الخصم» across two elements puts a tag
    between the percent and the code, so the phrases are looked for in this text as well.
    """
    s_ = re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', body)
    s_ = re.sub(r'(?s)<[^>]+>', ' ', s_)
    return re.sub(r'\s+', ' ', s_)


def extra_kind(body):
    """'coupon' when the page states the stacked discount through a coupon code."""
    if not body:
        return None
    for text in (body, page_text(body)):
        for rx in RE_EXTRA_COUPON:
            if rx.search(text):
                return 'coupon'
    return None


def read_extra(store, body, url=''):
    """The extra stacked discount, as a whole percentage, or None.

    Only the number is kept: the wording around it is the store's own. A row without the
    badge has no `extra` key at all, so nothing downstream has to tell 0 from absent.
    """
    if not body:
        return None
    for text in (body, page_text(body)):
        for rx in RE_EXTRA:
            m = rx.search(text)
            if not m:
                continue
            try:
                v = int(m.group(1).translate(AR_DIGITS))
            except Exception:
                continue
            if 1 <= v <= 90:
                return v
    return None


def snap_write(rows):
    """Daily price archive on the `snap` branch, never on the Pages branch.

    One gzipped file per day: [[date, id, store, p, o, pct], ...] for every discounted row.
    A round that changes something rewrites the day's file, so it always holds the last price
    seen that day; a 120-day window is kept. Built with plumbing (hash-object, mktree-free
    index, commit-tree) so no worktree, checkout or extra remote is involved, and pushed
    straight to refs/heads/snap. It can never fail the round: every error is printed and the
    prices are still committed.
    """
    import gzip, tempfile
    BR = 'snap'
    env = dict(os.environ)

    def git(*a, **kw):
        return subprocess.run(['git'] + list(a), cwd=ROOT, capture_output=True, text=True,
                              timeout=kw.get('timeout', 120), env=kw.get('env', env))

    try:
        # FETCH_HEAD, not origin/snap: the remote-tracking ref is not guaranteed to exist
        # for a branch that was never checked out in this clone
        git('fetch', 'origin', BR, timeout=90)
        ftip = git('rev-parse', '--verify', 'FETCH_HEAD')
        has = ftip.returncode == 0 and ftip.stdout.strip() != ''
        parent = ftip.stdout.strip() if has else ''
        day = datetime.now(timezone(timedelta(hours=2))).strftime('%Y-%m-%d')
        cutoff = (datetime.now(timezone(timedelta(hours=2))) - timedelta(days=120)).strftime('%Y-%m-%d')
        keep = {}
        if has:
            listing = git('ls-tree', '-r', parent).stdout.splitlines()
            for line in listing:
                meta, path = line.split('\t', 1)
                sha = meta.split()[2]
                if path.startswith('snap/') and path.endswith('.json.gz') and path[5:15] < cutoff:
                    continue
                keep[path] = sha
        print('snap branch before:', len(keep), 'files, day', day)
        data = [[day, r['id'], r.get('s'), r.get('p'), r.get('o'), r['pct']]
                for r in rows if (r.get('pct') or 0) > 0]
        tmp = tempfile.mkstemp(suffix='.json.gz')[1]
        with open(tmp, 'wb') as raw:
            # mtime=0 keeps the gzip byte-identical for identical prices, so a round that
            # changed nothing else cannot add an empty commit to the snap branch
            with gzip.GzipFile(fileobj=raw, mode='wb', mtime=0) as f:
                f.write(json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode('utf-8'))
        blob = git('hash-object', '-w', tmp).stdout.strip()
        os.unlink(tmp)
        if not blob:
            print('snapshot skipped: hash-object failed')
            return
        if keep.get('snap/' + day + '.json.gz') == blob:
            print('snapshot unchanged for', day)
            return
        keep['snap/' + day + '.json.gz'] = blob
        idx = '/tmp/laqta-snap-index'
        try:
            os.unlink(idx)
        except OSError:
            pass
        ienv = dict(env)
        ienv['GIT_INDEX_FILE'] = idx
        if git('read-tree', '--empty', env=ienv).returncode:
            print('snapshot skipped: read-tree failed')
            return
        info = ''.join('100644 blob %s\t%s\n' % (sha, path) for path, sha in sorted(keep.items()))
        r = subprocess.run(['git', 'update-index', '--add', '--index-info'], cwd=ROOT, input=info,
                           capture_output=True, text=True, env=ienv, timeout=120)
        if r.returncode:
            print('snapshot skipped: update-index failed', (r.stderr or '').strip()[:160])
            return
        tree = git('write-tree', env=ienv).stdout.strip()
        if not tree:
            print('snapshot skipped: write-tree failed')
            return
        args = ['commit-tree', tree]
        if parent:
            args += ['-p', parent]
        cenv = dict(env)
        cenv.update({'GIT_AUTHOR_NAME': 'laqta-bot', 'GIT_AUTHOR_EMAIL': 'actions@users.noreply.github.com',
                     'GIT_COMMITTER_NAME': 'laqta-bot', 'GIT_COMMITTER_EMAIL': 'actions@users.noreply.github.com'})
        commit = git(*(args + ['-m', 'snap %s (%d rows)' % (day, len(data))]), env=cenv).stdout.strip()
        if not commit:
            print('snapshot skipped: commit-tree failed')
            return
        pr = git('push', 'origin', commit + ':refs/heads/' + BR, timeout=240)
        if pr.returncode:
            print('snapshot push failed:', (pr.stderr or '').strip()[:200])
        else:
            print('snapshot pushed', day, len(data), 'rows, files kept', len(keep))
    except Exception as e:
        print('snapshot failed (prices are still committed):', e)


def id_for(store, url, by_url, pref):
    """A stable row id in the shape the catalogue already uses for that store:
    the store's own letter plus the first 8 hex of the product url's md5."""
    if not url:
        return ''
    if (store, url) in by_url:
        return by_url[(store, url)]
    if store == 'amazon':
        # amazon rows in this catalogue are keyed by their own asin ('a' + B0DG72FQR6), so a
        # row that comes back from the aggregator lands on the same id as the one we had
        m_ = re.search(r'/(?:dp|gp/product)/([A-Z0-9]{10})', url)
        if m_:
            return 'a' + m_.group(1)
    return (pref or STORE_PREFIX.get(store) or store[:1]) + hashlib.md5(url.encode('utf-8')).hexdigest()[:8]


_HIST_CACHE = {'d': None}


def hist_map():
    if _HIST_CACHE['d'] is None:
        try:
            _HIST_CACHE['d'] = json.load(open(os.path.join(APP, 'history.json'), encoding='utf-8'))
        except Exception:
            _HIST_CACHE['d'] = {}
    return _HIST_CACHE['d']


def hist_proves(rid, o_v):
    # True when our own price history really carried a price near the claimed before price
    pts = hist_map().get(str(rid or ''))
    if not isinstance(pts, list) or len(pts) < 2 or not o_v:
        return False
    ts = [parse_ts(x.get('t')) for x in pts if isinstance(x, dict)]
    ps = [num(x.get('p')) for x in pts if isinstance(x, dict)]
    ts = [t for t in ts if t is not None]
    ps = [x for x in ps if x]
    if len(ts) < 2 or not ps:
        return False
    if max(ps) < float(o_v) * 0.8:
        return False
    return (max(ts) - min(ts)).days >= HIST_REAL_MIN_SPAN


CATFIX_MOVED = [0]


def relocate_stray(man, chunks, rows):
    """Move every row into the shard named after its own category.

    A catfix moves the row in the same pass it rewrites c, but a correction written straight
    into the chunk files leaves the row sitting in the shard named after its OLD category, and
    a section page reads a shard by its name - so the row keeps showing in the section it was
    moved out of. build_search.js reads the row's own c (line 69), so the search index and the
    section pages can disagree about the same row until it physically moves.
    """
    files = set()
    moved = 0
    for fn_ in list(chunks):
        m_ = re.match(r'^c-([a-z]+)-\d+\.json$', fn_)
        if not m_:
            continue
        cat_ = m_.group(1)
        keep = []
        for r_ in chunks[fn_]:
            c_ = str(r_.get('c') or '').strip().lower()
            if not c_ or c_ == cat_ or c_ not in CATS:
                keep.append(r_)
                continue
            cand_ = [c['f'] for c in man['chunks'] if str(c.get('f', '')).startswith('c-%s-' % c_)]
            if not cand_:
                cand_ = ['c-%s-0.json' % c_]
            tgt = min(cand_, key=lambda f: len(chunks.get(f, [])))
            if tgt == fn_:
                keep.append(r_)
                continue
            if tgt not in chunks:
                chunks[tgt] = []
                if not any(str(c.get('f')) == tgt for c in man['chunks']):
                    man['chunks'].append({'f': tgt})
            chunks[tgt].append(r_)
            rid_ = r_.get('id')
            if rid_ in rows:
                rows[rid_] = (tgt, r_)
            files.add(tgt)
            moved += 1
        if len(keep) != len(chunks[fn_]):
            chunks[fn_] = keep
            files.add(fn_)
    return files, moved


def dedupe_ids(man, chunks, rows):
    """One id, one row.

    The same product can sit in two shard files: a store id that changed (andia -> andiam,
    lit -> little) is crawled again under the new id while the old rows stay behind, and a
    shard written twice carries two copies of one id. `rows` is keyed by id, so only one copy
    is visible to every count - but the other copy still ships inside its shard file, which is
    how the manifest total and the sum of the shard counts drift apart. The copy `rows` does
    not point at is dropped here, keeping the one whose v is newest, and its file is marked so
    the shard is rewritten without it. Nothing is removed from the catalogue: the id keeps one
    row, and a product that only ever had one copy is not touched.
    """
    files = set()
    dropped = 0
    # pass 1: the winner for an id is the copy whose v is newest
    for fn_ in list(chunks):
        for r_ in chunks[fn_]:
            rid_ = r_.get('id')
            w_ = rows.get(rid_)
            if w_ is None:
                rows[rid_] = (fn_, r_)
                continue
            if w_[1] is r_:
                continue
            t_new = parse_ts(r_.get('v'))
            t_cur = parse_ts(w_[1].get('v'))
            if t_new is not None and (t_cur is None or t_new > t_cur):
                rows[rid_] = (fn_, r_)
    # pass 2: every copy that is not the winner leaves its file
    for fn_ in list(chunks):
        keep = [r_ for r_ in chunks[fn_] if rows.get(r_.get('id'), (None, None))[1] is r_]
        if len(keep) != len(chunks[fn_]):
            dropped += len(chunks[fn_]) - len(keep)
            chunks[fn_] = keep
            files.add(fn_)
    return files, dropped


def ingest_incoming(man, chunks, rows):
    """Rows another reader produced for us land in apps/laqta/incoming/*.json.

    A store the runner cannot open (jumia answers 403) is read elsewhere, and the rows come
    in here. They are validated against the same schema the catalogue uses, merged into the
    chunks by id, and the file is consumed so an old price in it can never overwrite a newer
    one on the next round. One commit still carries prices, shards, manifest and index.
    """
    inc_dir = os.path.join(APP, 'incoming')
    if not os.path.isdir(inc_dir):
        return set(), 0, set(), 0, 0
    files = set()
    taken = 0
    accepted_all = set()
    inc_lv = 0
    inc_dead = 0
    patches = []
    # a correction must win over a batch that came in the same round. Files are applied in a
    # fixed order: every batch first, then every catfix/fix file, each group by name, so which
    # write survives is decided by that order and not by how the filesystem listed the
    # directory. (fix8 lost 218 of its 9575 rows to shop_batch15 before this.)
    def _inc_rank(n_):
        try:
            _h = json.load(open(os.path.join(inc_dir, n_), encoding='utf-8'))
        except Exception:
            return 1
        if isinstance(_h, dict):
            _m = str(_h.get('mode') or '').strip().lower()
            _l = str(_h.get('label') or '').strip().lower()
            if _m == 'catfix' or _l.startswith('catfix') or _l.startswith('fix'):
                return 2
        return 1
    _inc_files = [n for n in os.listdir(inc_dir) if n.endswith('.json')]
    for name in sorted(_inc_files, key=lambda n_: (_inc_rank(n_), n_)):
        p_ = os.path.join(inc_dir, name)
        try:
            items = json.load(open(p_, encoding='utf-8'))
        except Exception as e:
            print('incoming: cannot read', name, e)
            continue
        mode = 'upsert'; scope = 'all'; store_scope = ''; remove_ids = []; label = 'catfix'
        allow_blocked = False
        if isinstance(items, dict):
            mode = str(items.get('mode') or 'upsert').strip().lower()
            scope = str(items.get('scope') or 'all').strip().lower()
            store_scope = str(items.get('store') or '').strip().lower()
            # `remove` is for rows an earlier file created under the wrong id: the ids are
            # dropped before anything else, so a corrected file can replace them without
            # leaving a duplicate product behind
            remove_ids = [str(x).strip() for x in (items.get('remove') or []) if str(x).strip()]
            label = str(items.get('label') or 'catfix').strip().lower() or 'catfix'
            # one-off: rows that were already ours and were read by us, coming back after they
            # were lost with an old shard. Never set this for a file from a third party
            allow_blocked = flag_on(items.get('allow_blocked'))
            items = items.get('rows') or []
        if mode == 'srcpage':
            # a crawl pass sends {u, src_page} for rows whose store page we now know. The url is
            # the key: a store's product path is stable even when its id prefix changes. Only
            # src_page is written, nothing else on the row changes
            by_u = {}
            for rid_, (fn_, r_) in rows.items():
                u_ = str(r_.get('u') or '').strip()
                if u_:
                    by_u.setdefault(u_, rid_)
            setn = 0
            same = 0
            miss = 0
            for it in items:
                if not isinstance(it, dict):
                    miss += 1
                    continue
                v_ = str(it.get('src_page') or '').strip()
                rid_ = by_u.get(str(it.get('u') or '').strip())
                if not rid_:
                    cand_ = str(it.get('id') or '').strip()
                    rid_ = cand_ if cand_ in rows else None
                if not rid_ or not v_:
                    miss += 1
                    continue
                fn_, r_ = rows[rid_]
                if str(r_.get('src_page') or '') == v_:
                    same += 1
                    continue
                r_['src_page'] = v_
                files.add(fn_)
                setn += 1
            man.setdefault('counts', {}).setdefault('srcpage', {})[name] = {
                'set': setn, 'same': same, 'miss': miss}
            os.remove(p_)
            print('incoming: srcpage %s set %d rows, %d already right, %d not in the catalogue'
                  % (name, setn, same, miss))
            continue
        if mode == 'catfix':
            # a review pass sends id -> category for rows whose category is wrong. The shard a
            # row lives in is named after its category, so a corrected row is moved into the
            # target category's shard and both files are marked touched; nothing else on the
            # row changes and nothing is added or removed
            moved = collections.Counter()
            same = 0
            miss = 0
            for it in items:
                rid_ = str(it.get('id') or '').strip()
                c_ = str(it.get('c') or '').strip().lower()
                hit = rows.get(rid_) if rid_ else None
                if hit is None or c_ not in CATS:
                    miss += 1
                    continue
                fn_, r_ = hit
                old_ = str(r_.get('c') or '').strip().lower()
                if old_ == c_:
                    same += 1
                    continue
                try:
                    chunks[fn_].remove(r_)
                except ValueError:
                    miss += 1
                    continue
                cand_ = [c for c in man['chunks'] if str(c.get('f', '')).startswith('c-%s-' % c_)]
                if cand_:
                    new_fn = min(cand_, key=lambda c: len(chunks.get(c['f'], [])))['f']
                else:
                    new_fn = 'c-%s-0.json' % c_
                    man['chunks'].append({'f': new_fn})
                    chunks[new_fn] = []
                r_['c'] = c_
                chunks[new_fn].append(r_)
                rows[rid_] = (new_fn, r_)
                files.add(fn_)
                files.add(new_fn)
                moved['%s>%s' % (old_ or '-', c_)] += 1
            if moved:
                man.setdefault('counts', {}).setdefault(label, {})[name] = dict(sorted(moved.items()))
                # a category that moved is an index change: rows.bin carries a category code per
                # row, so without this the index keeps serving the old section forever
                CATFIX_MOVED[0] += sum(moved.values())
            os.remove(p_)
            print('incoming: catfix %s moved %d rows %s; %d already right, %d ids not in the catalogue'
                  % (name, sum(moved.values()), dict(sorted(moved.items())), same, miss))
            continue
        if isinstance(items, list) and items and all(
                isinstance(x, dict) and x.get('id') and not x.get('t') for x in items):
            # a backfill file carries id -> last_verified only, with no title and no price. It is
            # held to the end of the round so it can also reach rows this same round created
            patches.append((name, p_, items))
            continue
        by_url = {}
        pref = ''
        for rid_, (fn_, r_) in rows.items():
            u_ = str(r_.get('u') or '').strip()
            if u_:
                by_url.setdefault((str(r_.get('s')), u_), rid_)
            if not pref and store_scope and str(r_.get('s')) == store_scope:
                pref = rid_[0]
        ok = 0
        srcs = collections.Counter()
        accepted_ids = set()
        dead_ids = set()
        agg_disc = [0]
        undet = 0
        why = collections.Counter()
        for r_ in items:
            if not isinstance(r_, dict) or not r_.get('t'):
                why['no id or title'] += 1
                continue
            c_, cat_src_ = cat_from_row(r_)
            srcs[cat_src_] += 1
            if cat_src_ == 'undetermined':
                # cat_from_row falls back to home, so this row still enters the catalogue:
                # nothing is lost by it, and it must never keep the file. Before 2026-12-10
                # this counter sat in `why`, which made `hard` non-empty, so the file was kept
                # for ever and its last_verified was re-applied over a fresher read every round.
                # counts.catsrc already records it as 'undetermined' for the category pass.
                undet += 1
            s_ = str(r_.get('s') or '').strip().lower()
            if s_ not in STORES:
                s_ = store_from_url(r_.get('u')) or ''
            if s_ not in STORES:
                why['no store'] += 1
                continue
            if s_ in BLOCKED_STORES and not allow_blocked:
                # a store whose links we know go dead is not allowed back in by a file
                why['store blocked'] += 1
                continue
            row = dict(r_)
            row['c'] = c_
            row['s'] = s_
            # the item type is a filter key in the app: one spelling per type, so 'Perfumes' and
            # 'perfumes' never split one filter in two
            tp_raw = re.sub(r'\s+', ' ', str(row.get('type') or '').strip())
            # a collection tag is not an item type: a campaign, season or promo code would
            # otherwise show up as a filter value, so the row simply carries no type
            if tp_raw and (tp_raw[0] in "'-" or tp_raw.count('-') >= 2
                           or re.search(r'(?i)promotion|sale\d|ss2\d|ws2\d|bf2\d|collection|outlet', tp_raw)):
                tp_raw = ''
            # a latin type is folded to one spelling; an arabic one has no case to fold and is
            # left exactly as the store printed it
            tp_ = tp_raw if re.search(r'[\u0600-\u06FF]', tp_raw) else tp_raw.lower()
            if tp_:
                row['type'] = tp_
            else:
                row.pop('type', None)
            rid_ = str(row.get('id') or '').strip()
            if not rid_:
                rid_ = id_for(s_, str(row.get('u') or '').strip(), by_url, pref if s_ == store_scope else '')
            if not rid_:
                why['no id'] += 1
                continue
            row['id'] = rid_
            if flag_on(row.get('dead')) or flag_on(row.get('is_expired')):
                # the reader opened the page and the product is gone, or the offer it published
                # has ended: either way the row leaves the catalogue instead of sitting there
                # with an old price, and it is not accepted, so a second copy of the same id in
                # the same file stays put
                dead_ids.add(rid_)
                continue
            # a row the aggregator read carries its source and the fact that its price is
            # advertised rather than confirmed: both are kept on the row so the app can say so
            if row.get('src'):
                row['src'] = str(row['src']).strip().lower()
            if row.get('price_unverified'):
                row['price_unverified'] = True
            else:
                row.pop('price_unverified', None)
            p_v = num(row.get('p'))
            o_v = num(row.get('o'))
            if p_v and p_v > 0:
                row['p'] = p_v
            else:
                # a price we cannot read is not a zero price: the row stays, without a price
                row.pop('p', None)
            if p_v and o_v and p_v > 0 and o_v > p_v:
                pct_v = max(1, round((o_v - p_v) / o_v * 100))
                if (pct_v >= 85 or o_v > p_v * 5) and not hist_proves(row.get('id'), o_v):
                    # main's rule 2026-12-09: a claim this deep is never shown as a discount
                    # unless our own price history proves the higher price really stood
                    row['price_unverified'] = True
                    why['deep claim marked unverified'] += 1
                if pct_v > DISC_MAX:
                    if from_agg(row):
                        # an aggregator row is kept, because its price is marked as advertised
                        # rather than confirmed. What it cannot keep is a discount claim deep
                        # enough to render as a broken badge: the row stays, the claim goes
                        row.pop('o', None)
                        row.pop('pct', None)
                        agg_disc[0] += 1
                    else:
                        # refused, not clipped: the old price is the reader's claim, so a row
                        # that claims a discount deeper than the cap is left out
                        why['discount above %d%%' % DISC_MAX] += 1
                        continue
                elif pct_v < MIN_DISC:
                    # a discount this shallow is not an offer: the row is left out
                    why['discount below %d%%' % MIN_DISC] += 1
                    continue
                else:
                    row['o'] = o_v
                    row['pct'] = pct_v
            else:
                # no old price means no discount claim: a plain row that keeps its price
                row.pop('o', None)
                row.pop('pct', None)
            ex_ = num(row.get('extra'))
            if ex_ is not None and 1 <= ex_ <= 90:
                row['extra'] = int(ex_)
            else:
                row.pop('extra', None)
            mx_ = num(row.get('extraMax'))
            if mx_ and 0 < mx_ <= 1000000:
                row['extraMax'] = int(mx_)
            else:
                row.pop('extraMax', None)
            # v is the date this price was first confirmed, not the date this file was merged.
            # A merge that carries the same price must leave v exactly where it was, otherwise
            # every row an import touches looks freshly confirmed for ever and the «آخر تحقق»
            # line in the app never tells the truth.
            prev_ = rows.get(rid_)
            if prev_ is not None and prev_[1].get('v'):
                p_old = num(prev_[1].get('p'))
                p_new = num(row.get('p'))
                if p_old is not None and p_new is not None and abs(p_old - p_new) < 0.5:
                    row['v'] = prev_[1]['v']
            if not row.get('v'):
                # a row we never had, or one whose price really moved: this file's read is the
                # first confirmation of the price it carries
                row['v'] = now_iso()
            # the file's read is also the moment the row's link and price were last checked.
            # A reader that stamps its own `last_verified` is believed, because its pull is
            # when the page was really opened; a file without one falls back to `v`.
            lv_in_ = parse_ts(row.get('last_verified'))
            if lv_in_ is not None:
                row['last_verified'] = canon_ts(lv_in_)
                inc_lv += 1
            else:
                row['last_verified'] = row['v']
            of_ = clean_of(row.get('of'))
            if of_:
                row['of'] = of_
            else:
                row.pop('of', None)
            if row['id'] in rows:
                fn_, old_ = rows[row['id']]
                old_.update(row)
                if not row.get('price_unverified'):
                    old_.pop('price_unverified', None)
                if row.get('fromPrice'):
                    # a «من …» price is a starting price, not the product's price: the row
                    # keeps it as it is and carries no discount claim at all, so an older
                    # percentage on the same row is dropped instead of being left behind
                    old_.pop('o', None)
                    old_.pop('pct', None)
            else:
                cand_ = [c for c in man['chunks'] if str(c.get('f', '')).startswith('c-%s-' % c_)]
                if cand_:
                    fn_ = min(cand_, key=lambda c: len(chunks.get(c['f'], [])))['f']
                else:
                    fn_ = 'c-%s-0.json' % c_
                    man['chunks'].append({'f': fn_})
                    chunks[fn_] = []
                chunks[fn_].append(row)
                rows[row['id']] = (fn_, row)
            files.add(fn_)
            accepted_ids.add(row['id'])
            accepted_all.add(row['id'])
            ok += 1
        if dead_ids:
            # a row the reader found gone is treated exactly like an id an earlier file asked
            # us to drop: removed from the chunk, the search index and the offers feed together
            remove_ids = list(dict.fromkeys(list(remove_ids) + sorted(dead_ids)))
            inc_dead += len(dead_ids)
            print('incoming: %d rows in %s are marked dead by the reader' % (len(dead_ids), name))
        if remove_ids:
            gone = 0
            for fn_, d_ in chunks.items():
                keep_ = []
                for r_ in d_:
                    if r_['id'] in remove_ids and r_['id'] not in accepted_ids:
                        gone += 1
                        rows.pop(r_['id'], None)
                        files.add(fn_)
                        continue
                    keep_.append(r_)
                if len(keep_) != len(d_):
                    chunks[fn_] = keep_
            if gone:
                print('incoming: removed %d rows listed in %s' % (gone, name))
        if mode == 'replace' and store_scope:
            # a refresh of a whole store: every row of that store that the file does not
            # carry is gone. `scope: discounted` touches only the rows that claim a discount,
            # so plain prices that the file never covered stay exactly as they are.
            gone = 0
            for fn_, d_ in chunks.items():
                keep_ = []
                for r_ in d_:
                    if (str(r_.get('s')) == store_scope and r_['id'] not in accepted_ids
                            and (scope == 'all' or r_.get('pct'))):
                        gone += 1
                        files.add(fn_)
                        continue
                    keep_.append(r_)
                if len(keep_) != len(d_):
                    chunks[fn_] = keep_
            if gone:
                print('incoming: replace %s (%s) removed %d old rows' % (store_scope, scope, gone))
            rows.clear()
            for fn_, d_ in chunks.items():
                for r_ in d_:
                    rows[r_['id']] = (fn_, r_)
        taken += ok
        # a row refused for a discount above the cap is refused for good: keeping the file for
        # it would re-merge the same rows every round and never clear the directory
        soft = 'discount above %d%%' % DISC_MAX
        low = 'discount below %d%%' % MIN_DISC
        # a row whose deep claim was marked unverified is still merged, with the flag on it,
        # so it is not a reason to keep the file: only rows that were left out entirely are
        softs = (soft, low, 'store blocked', 'deep claim marked unverified')
        hard = {k: v for k, v in why.items() if k not in softs}
        if why.get(soft):
            print('incoming:', name, 'dropped', why[soft], 'rows with a discount above',
                  '%d%%' % DISC_MAX, '- that badge would read as a bug')
        if why.get(low):
            print('incoming:', name, 'dropped', why[low], 'rows with a discount below',
                  '%d%%' % MIN_DISC, '- not an offer')
        if agg_disc[0]:
            # the row stays and its price stays; only the discount claim was impossible to show
            print('incoming: kept', agg_disc[0], 'aggregator rows and dropped a discount claim',
                  'above %d%% on them' % DISC_MAX)
        if undet:
            # informational only: the row went in under home, so the file can be consumed
            print('incoming:', name, 'kept', undet,
                  'rows with no recognised category - they enter home, counts.catsrc records it')
        if not hard:
            os.remove(p_)        # consumed: the same file must never re-apply a stale price
            man.setdefault('counts', {}).setdefault('inc', {})[name] = {
                'ok': ok, 'dropped': dict(why), 'lv': dict(hard)}
            man.setdefault('counts', {}).setdefault('catsrc', {})[name] = dict(srcs)
            if allow_blocked:
                man['counts'].setdefault('allowBlocked', {})[name] = ok
            print('incoming: merged', ok, 'rows from', name, 'and removed the file', dict(srcs))
        else:
            print('incoming:', name, ok, 'rows merged,', dict(hard),
                  '- file kept so nothing is lost')
    for name, p_, items in patches:
        lv_set = 0
        lv_keep = 0
        lv_miss = 0
        for it in items:
            rid_ = str(it.get('id') or '').strip()
            d_ = parse_ts(it.get('last_verified'))
            hit = rows.get(rid_) if rid_ else None
            if d_ is None or hit is None:
                lv_miss += 1
                continue
            fn_, r_ = hit
            cur = parse_ts(r_.get('last_verified'))
            if cur is not None and cur >= d_:
                # a row that already carries a stamp at least as fresh keeps it: a backfill
                # must never make a newer check look older than it is
                lv_keep += 1
                continue
            r_['last_verified'] = canon_ts(d_)
            files.add(fn_)
            lv_set += 1
        inc_lv += lv_set
        os.remove(p_)
        print('incoming: last_verified patch %s set %d rows, kept %d newer stamps, %d ids not in '
              'the catalogue' % (name, lv_set, lv_keep, lv_miss))
    return files, taken, accepted_all, inc_lv, inc_dead


# a product url ends with the store's own sku (jumia: ...-73065194.html). The commission
# link a row carries is keyed by that sku, never by the row id, so a link survives a price
# change, a re-read and a rebuild
SKU_RX = re.compile(r'-(\d{5,})\.html')


def sku_of(r):
    """The store's own product sku, read out of the product url."""
    found = SKU_RX.findall(str(r.get('u') or ''))
    return found[-1] if found else ''


def apply_aff(chunks, touched):
    """Stamp the commission link on the rows whose sku the map knows.

    The map is apps/laqta/aff.json, sku -> short link, so the links are data that lives in
    the repo instead of a one-off edit inside the shards: every rebuild re-applies them, and
    removing a sku from the file takes its link off the row on the next round.
    """
    aff_rows = 0
    aff_map = {}
    path = os.path.join(APP, 'aff.json')
    if os.path.exists(path):
        try:
            doc = json.load(open(path, encoding='utf-8'))
        except Exception as e:
            print('affiliate map not read:', e)
            doc = {}
        if isinstance(doc, dict):
            aff_map = {str(k).strip(): str(v).strip() for k, v in doc.items()
                       if str(k).strip() and str(v).strip()}
    hit = set()
    for fn_, d_ in chunks.items():
        for r_ in d_:
            link_ = aff_map.get(sku_of(r_)) if aff_map else None
            if link_:
                hit.add(sku_of(r_))
                aff_rows += 1
                if r_.get('aff') != link_:
                    r_['aff'] = link_
                    touched.add(fn_)
            elif r_.get('aff'):
                r_.pop('aff', None)
                touched.add(fn_)
    return aff_rows, len([k for k in aff_map if k not in hit])


def write_index_lite(chunks, ch_dir, prefix='index-lite'):
    """id -> which shard holds it, split into one small file per first character of the id.

    The product page has an id and needs one shard; loading the search index (megabytes) just
    to learn that was the slow part. Each file carries the shard names once in `f` and the
    rows as id -> position in `f`, so the page reads `lite.f[lite.m[id]]` after downloading a
    few dozen kilobytes instead of a megabyte. One file per letter keeps every single request
    small, and the letter is the id's own first character, so the page knows which file it
    needs before it asks for it.
    """
    names = sorted(chunks)
    pos = {fn_: i for i, fn_ in enumerate(names)}
    buckets = {}
    for fn_, d_ in chunks.items():
        for r_ in d_:
            rid = str(r_.get('id') or '')
            if not rid:
                continue
            buckets.setdefault(rid[0], {})[rid] = pos[fn_]
    out = {}
    for p_, m_ in sorted(buckets.items()):
        path = os.path.join(ch_dir, '%s-%s.json' % (prefix, p_))
        tmp = path + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as fh:
            json.dump({'f': names, 'm': m_}, fh, ensure_ascii=False, separators=(',', ':'))
        os.replace(tmp, path)
        out[p_] = len(m_)
    # the single big file this replaced would be stale the moment a shard changes size: it
    # points at shards by position, so it goes instead of misleading whoever still reads it
    stale = os.path.join(ch_dir, '%s.json' % prefix)
    if os.path.exists(stale):
        try:
            os.remove(stale)
            print('index-lite.json removed: the page reads the per-letter files now')
        except Exception as e:
            print('could not remove the old index-lite.json:', e)
    return out, len(names)


HIST_DIR = os.path.join(APP, 'hist')
STAT_DIR = os.path.join(HIST_DIR, 'stat')
HIST_KEEP_DAYS = float(os.environ.get('LAQTA_HIST_KEEP_DAYS', '120'))
HIST_WINDOW_DAYS = 30.0
HIST_REAL_MIN_SPAN = float(os.environ.get('LAQTA_HIST_REAL_MIN_SPAN', '14'))
# how many points one product may keep. A daily reading is what makes «انخفض السعر» and
# the 30-day low computable; the cap is what stops the file growing forever.
HIST_MAX_POINTS = int(os.environ.get('LAQTA_HIST_MAX_POINTS', '8'))
CAIRO = timezone(timedelta(hours=2))


def _hist_t(t):
    return datetime.strptime(t, '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)


def _hist_day(t):
    # points are written with a trailing Z, but a row's last_verified may carry a +02:00 offset
    s_ = str(t or '')
    try:
        return _hist_t(s_).astimezone(CAIRO).date().isoformat()
    except ValueError:
        try:
            return (datetime.fromisoformat(s_.replace('Z', '+00:00'))
                    .astimezone(CAIRO).date().isoformat())
        except ValueError:
            return s_[:10]


def _hist_point(ts, p, o):
    pt = {'t': ts, 'p': p}
    if o:
        pt['o'] = o
    return pt


def _hist_write(path, obj):
    data = json.dumps(obj, ensure_ascii=False, separators=(',', ':'))
    try:
        if open(path, encoding='utf-8').read() == data:
            return False
    except OSError:
        pass
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'w', encoding='utf-8').write(data)
    return True


_EPOCH_DATE = datetime(1970, 1, 1, tzinfo=timezone.utc).date()


def _daynum(ts):
    """A point's Cairo day as a day number: the on-disk form of a timestamp."""
    try:
        d = datetime.fromisoformat(str(ts).replace('Z', '+00:00'))
    except ValueError:
        return 0
    return (d.date() - _EPOCH_DATE).days


def _dayts(n):
    return (_EPOCH_DATE + timedelta(days=int(n))).isoformat() + 'T00:00:00Z'


def _hist_pack(sh):
    """id -> [[day, price(, old price)], …]. A point is 13 bytes on disk instead of 62."""
    out = {}
    for rid, pts in sh.items():
        row = []
        for pt in pts:
            try:
                p_ = round(float(pt.get('p')), 2)
            except (TypeError, ValueError):
                continue
            a = [_daynum(pt.get('t')), p_]
            try:
                o_ = float(pt.get('o') or 0)
            except (TypeError, ValueError):
                o_ = 0.0
            if o_:
                a.append(round(o_, 2))
            row.append(a)
        out[rid] = row
    return out


def _hist_unpack(obj):
    """Back to {'t','p'[,'o']} points; an older shard of dict points is taken as it is."""
    out = {}
    for rid, pts in (obj or {}).items():
        row = []
        for a in pts:
            if isinstance(a, dict):
                row.append(a)
                continue
            if not isinstance(a, list) or len(a) < 2:
                continue
            pt = {'t': _dayts(a[0]), 'p': float(a[1])}
            if len(a) > 2 and a[2]:
                pt['o'] = float(a[2])
            row.append(pt)
        out[rid] = row
    return out


def _hist_write_gz(path, obj):
    """gzip shard, written only when the bytes change (mtime 0 keeps the bytes stable)."""
    data = gzip.compress(json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8'),
                         compresslevel=9, mtime=0)
    try:
        if open(path, 'rb').read() == data:
            return False
    except OSError:
        pass
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(data)
    return True


HIST_PART_LIMIT = 60 * 1024


def _hist_part(rid, n):
    try:
        return int(str(rid)[-2:], 16) % n
    except ValueError:
        return 0


def _hist_write_prefix(pre, data):
    """One prefix: a single gzip shard, or parts behind a {"_parts":N} marker when it is big.

    hist/sh.jz reached 1.9 MB on one product prefix; a page that opens one product must never
    pull that. The id's last two hex digits pick the part, so it is one file per product.
    """
    body = _hist_pack(data)
    base = os.path.join(HIST_DIR, pre)
    one = gzip.compress(json.dumps(body, ensure_ascii=False, separators=(',', ':')).encode('utf-8'),
                        compresslevel=9, mtime=0)
    if len(one) <= HIST_PART_LIMIT:
        n_written = 1 if _hist_write_gz(base + '.jz', body) else 0
        for f_ in glob.glob(base + '-*.jz'):
            os.remove(f_)
        return n_written
    for n in (2, 4, 8, 16, 32, 64, 128):
        parts = {}
        for rid, pts in body.items():
            parts.setdefault(_hist_part(rid, n), {})[rid] = pts
        blobs = {i: gzip.compress(json.dumps(p_, ensure_ascii=False, separators=(',', ':')).encode('utf-8'),
                                  compresslevel=9, mtime=0) for i, p_ in parts.items()}
        if max(len(b_) for b_ in blobs.values()) <= HIST_PART_LIMIT:
            n_written = 0
            for i, p_ in parts.items():
                n_written += 1 if _hist_write_gz('%s-%d.jz' % (base, i), p_) else 0
            n_written += 1 if _hist_write_gz(base + '.jz', {'_parts': n}) else 0
            for f_ in glob.glob(base + '-*.jz'):
                try:
                    i_ = int(f_.rsplit('-', 1)[1][:-3])
                except (IndexError, ValueError):
                    continue
                if i_ not in parts:
                    os.remove(f_)
            return n_written
    return 1 if _hist_write_gz(base + '.jz', body) else 0


def hist_stats(pts, now):
    """[min30, max30, avg30, is_low, span_days] for one product, or None.

    The price in force at each moment of the last 30 days is the latest point at or before it,
    so the average is weighted by time, not by the number of points. A product with a single
    point has no price movement to describe and gets no entry.
    """
    if len(pts) < 2:
        return None
    # the clock is the start of the Cairo day (or the last point, if later) so the average of a
    # product that did not move is the same on every round of the day and its file stays put
    now = max(now, _hist_t(pts[-1]['t']))
    start = now - timedelta(days=HIST_WINDOW_DAYS)
    first = _hist_t(pts[0]['t'])
    lo = max(start, first)
    segs = []
    for i, pt in enumerate(pts):
        a = _hist_t(pt['t'])
        b = _hist_t(pts[i + 1]['t']) if i + 1 < len(pts) else now
        a = max(a, lo)
        if b > a:
            segs.append((float(pt['p']), (b - a).total_seconds()))
    if not segs:
        return None
    tot = sum(w for _, w in segs)
    avg = sum(p_ * w for p_, w in segs) / tot if tot else segs[-1][0]
    cur = float(pts[-1]['p'])
    mn = min([cur] + [p_ for p_, _ in segs])
    mx = max([cur] + [p_ for p_, _ in segs])
    span = max(0.0, (now - first).total_seconds() / 86400.0)
    return [round(mn, 2), round(mx, 2), round(avg, 2), 1 if cur <= mn + 0.001 else 0, round(span, 1)]


def history_round(chunks, rebased=None):
    """One price point per product per Cairo day, change-only, kept out of the catalogue.

    hist/<id[:2]>.jz    gzip, id -> [[day, price(, old price)]] ascending: the first reading is a
                        point, then a reading per Cairo day the row was verified (even when the
                        price stood still), and every price change; at most HIST_MAX_POINTS kept.
                        only a changed price (a second change on the same day replaces that day's
                        point). Points older than HIST_KEEP_DAYS go, keeping the last one before
                        the cut so the chart still has a starting price.
    hist/stat/<xx>.json id -> [min30, max30, avg30, is_low, span_days], only for products whose
                        price has moved.
    hist/lowest30.json  ids priced at their 30-day low after a real drop inside the window, with
                        at least HIST_REAL_MIN_SPAN days of history: the "real offer" set.
    Nothing here reads or changes a catalogue row. A price_unverified or unavailable row is not
    recorded: a wrong price must not become history.
    """
    ts = now_iso()
    now = _hist_t(ts)
    today = _hist_day(ts)
    day0 = datetime.strptime(today, '%Y-%m-%d').replace(tzinfo=CAIRO).astimezone(timezone.utc)
    os.makedirs(HIST_DIR, exist_ok=True)
    sh = {}
    legacy_shards = set()
    for fn_ in os.listdir(HIST_DIR):
        path_ = os.path.join(HIST_DIR, fn_)
        if fn_.endswith('.jz') and len(fn_) == 5:
            try:
                obj_ = json.loads(gzip.decompress(open(path_, 'rb').read()).decode('utf-8'))
                if isinstance(obj_, dict) and '_parts' in obj_:
                    merged = {}
                    for f2 in glob.glob(os.path.join(HIST_DIR, fn_[:2] + '-*.jz')):
                        try:
                            merged.update(json.loads(gzip.decompress(open(f2, 'rb').read()).decode('utf-8')))
                        except (OSError, ValueError):
                            pass
                    obj_ = merged
                sh[fn_[:2]] = _hist_unpack(obj_)
            except (OSError, ValueError):
                sh[fn_[:2]] = {}
        elif fn_.endswith('.json') and len(fn_) == 7 and fn_ != 'lowest30.json':
            # a plain shard from before the packed form: read it once, then it is rewritten as .jz
            try:
                sh[fn_[:2]] = _hist_unpack(json.load(open(path_, encoding='utf-8')))
                legacy_shards.add(fn_[:2])
            except (OSError, ValueError):
                sh[fn_[:2]] = {}
    legacy = os.path.join(APP, 'history.json')
    legacy_used = False
    dirty = set()
    if os.path.exists(legacy):
        # the old single file is folded into the shards once, then dropped
        old = json.load(open(legacy, encoding='utf-8'))
        for rid, pts in old.items():
            cur = sh.setdefault(rid[:2], {}).get(rid)
            if cur is None or len(cur) < len(pts):
                sh[rid[:2]][rid] = pts
                dirty.add(rid[:2])
        legacy_used = True
    live = {}
    added = changed_pts = daily_pts = capped = 0
    for fn_ in chunks:
        for r in chunks[fn_]:
            rid = r.get('id')
            p = num(r.get('p'))
            if not rid or p is None or p <= 0 or r.get('price_unverified') or r.get('av') == 0:
                continue
            live[rid] = p
            o = num(r.get('o'))
            o = o if o and o > p else None
            pts = sh.setdefault(rid[:2], {}).setdefault(rid, [])
            last = pts[-1] if pts else None
            if rebased and rid in rebased and last is not None:
                # the row's price moved because it now tracks the store's normal price instead
                # of a code price, not because the store changed anything. The last point takes
                # the new baseline in place, so no invented increase lands in the chart and the
                # «اقل سعر في ٩٠ يوم» reading stays honest.
                if abs(float(last['p']) - p) > 0.001:
                    last['p'] = p
                    last.pop('o', None)
                    dirty.add(rid[:2])
                continue
            lv = str(r.get('last_verified') or r.get('v') or '')
            verified_today = bool(lv) and _hist_day(lv) == today
            if last is None:
                pts.append(_hist_point(ts, p, o)); added += 1
            else:
                moved = abs(float(last['p']) - p) > 0.001
                if not moved and 'o' in last and abs(float(last.get('o') or 0) - (o or 0)) > 0.001:
                    moved = True
                if not moved:
                    # a price that stood still is still a reading: one point per Cairo day for a
                    # row verified that day, so the series has a baseline to compare against
                    if verified_today and _hist_day(last['t']) != today:
                        pts.append(_hist_point(ts, p, o)); daily_pts += 1
                        dirty.add(rid[:2])
                    continue
                if _hist_day(last['t']) == today:
                    pts[-1] = _hist_point(ts, p, o)
                else:
                    pts.append(_hist_point(ts, p, o))
                changed_pts += 1
            dirty.add(rid[:2])
    if HIST_MAX_POINTS > 0:
        for pre, d_ in sh.items():
            for rid, pts in d_.items():
                if len(pts) > HIST_MAX_POINTS:
                    del pts[:len(pts) - HIST_MAX_POINTS]
                    capped += 1
                    dirty.add(pre)
    cut = now - timedelta(days=HIST_KEEP_DAYS)
    pruned = 0
    for pre, d_ in sh.items():
        for rid in list(d_):
            pts = d_[rid]
            if len(pts) > 1:
                k = 0
                while k + 1 < len(pts) and _hist_t(pts[k + 1]['t']) <= cut:
                    k += 1
                if k:
                    del pts[:k]; pruned += k; dirty.add(pre)
            if rid not in live and pts and _hist_t(pts[-1]['t']) <= cut:
                del d_[rid]; dirty.add(pre)
    shards_written = 0
    for pre in sorted(dirty | legacy_shards):
        shards_written += _hist_write_prefix(pre, sh.get(pre, {}))
        plain = os.path.join(HIST_DIR, pre + '.json')
        if os.path.exists(plain):
            os.remove(plain)
    if legacy_used and old:
        # the workflow stages this path by name and git add fails when it does not exist, so
        # the file is emptied, never deleted
        open(legacy, 'w', encoding='utf-8').write('{}')
    # statistics: recomputed in full when the day turns or a price moved, written only where
    # the bytes differ so a quiet round commits nothing
    marker = os.path.join(STAT_DIR, '_day.json')
    try:
        day_seen = json.load(open(marker, encoding='utf-8')).get('d')
    except (OSError, ValueError):
        day_seen = None
    wrote = 0
    low_ids = []
    if dirty or day_seen != today:
        stat = {}
        for pre, d_ in sh.items():
            for rid, pts in d_.items():
                if rid not in live:
                    continue
                s_ = hist_stats(pts, day0)
                if s_ is None:
                    continue
                stat.setdefault(pre, {})[rid] = s_
                if s_[3] and s_[1] > live[rid] + 0.001 and s_[4] >= HIST_REAL_MIN_SPAN:
                    low_ids.append(rid)
        os.makedirs(STAT_DIR, exist_ok=True)
        for pre in sorted(set(stat) | {f_[:2] for f_ in os.listdir(STAT_DIR) if f_.endswith('.jz')}):
            body = {k: stat[pre][k] for k in sorted(stat.get(pre, {}))}
            path = os.path.join(STAT_DIR, pre + '.jz')
            if body:
                wrote += _hist_write_gz(path, body)
            elif os.path.exists(path):
                os.remove(path)
            plain = os.path.join(STAT_DIR, pre + '.json')
            if os.path.exists(plain):
                os.remove(plain)
        _hist_write(os.path.join(HIST_DIR, 'lowest30.json'),
                    {'asOf': ts, 'ids': sorted(low_ids)})
        _hist_write(marker, {'d': today})
    multi = sum(1 for d_ in sh.values() for pts in d_.values() if len(pts) > 1)
    allpts = sum(len(pts) for d_ in sh.values() for pts in d_.values())
    print('history: %d first points, %d price moves, %d daily readings, %d pruned, %d capped, '
          '%d shards written, %d stat shards written, %d real-low ids · %d ids with 2+ points '
          'of %d · %d points total'
          % (added, changed_pts, daily_pts, pruned, capped, shards_written, wrote, len(low_ids),
             multi, sum(1 for d_ in sh.values() for _ in d_), allpts))
    return added, changed_pts



def publish_guard(prev_total, prev_stores, new_total, new_stores, processed_stores, elapsed,
                  declared_shrink=None, sum_n=None, store_ids=None, prev_sum_n=None,
                  shrink_reason=''):
    """Return the reasons this round must not publish, or [] when it looks like a real round.

    A price round that reads a slice of the catalogue and publishes anyway is worse than a
    failed round: the app drops every store the slice did not cover. On 2026-12-10 a
    70-second round wrote a manifest with 5,786 rows over 20 stores and the live catalogue
    lost 341,818 rows until the commit was reverted. So the shape of the result is checked
    against the manifest already on disk before that manifest is replaced."""
    out = []
    if prev_total and prev_total > 1000:
        if not new_total:
            out.append('no rows at all (previous manifest had %d)' % prev_total)
        elif new_total < prev_total * 0.90:
            out.append('rows %d -> %d (-%.1f%%)' % (
                prev_total, new_total, 100.0 * (prev_total - new_total) / prev_total))
    if prev_stores:
        if len(new_stores) < len(prev_stores) * 0.90:
            out.append('stores %d -> %d (%d gone)' % (
                len(prev_stores), len(new_stores), len(prev_stores - new_stores)))
        if processed_stores is not None and len(new_stores) and processed_stores < len(new_stores) * 0.90:
            out.append('only %d of %d stores were read' % (processed_stores, len(new_stores)))
    # rows leaving the catalogue are counted in shard rows: the sum of the chunk counts is what
    # a shrink is declared against, and both the declared and the actual number are printed so a
    # declaration that does not match cannot hide under one number
    if prev_sum_n and sum_n is not None and sum_n < prev_sum_n:
        drop = prev_sum_n - sum_n
        if declared_shrink and drop <= declared_shrink:
            print('declared shrink: shard rows %d -> %d (drop %d, declared %d, reason %r)'
                  % (prev_sum_n, sum_n, drop, declared_shrink, shrink_reason))
        else:
            out.append('shard rows %d -> %d (drop %d, %s declared)'
                       % (prev_sum_n, sum_n, drop, declared_shrink or 'none'))
    # two invariants that must hold in every manifest, not just this round: the total is the sum
    # of the chunk counts it ships, and a merged-away store id never comes back in the list
    if sum_n is not None and new_total is not None and new_total != sum_n:
        out.append('total %s != sum of chunk counts %s' % (new_total, sum_n))
    if store_ids:
        bad = sorted(set(store_ids) & set(RETIRED_STORES))
        if bad:
            out.append('retired store ids in the store list: %s' % ','.join(bad))
    return out


class IndexTreeError(RuntimeError):
    """the id -> row tree could not be built from the index this round wrote."""


def build_id_tree(env, round_no=0):
    """Regenerate apps/laqta/chunks/p from the slots.txt the index just wrote.

    The tree maps a product id to its index row, so it is only valid for the catalogue rows.bin
    was built from. It is generated in the same round, and the row count it was built from is
    stamped into split.json: if that disagrees with pmap.rows the round fails instead of
    publishing a tree that points product links at the wrong rows.
    """
    ch = env['LAQTA_UP']
    slots = os.path.join(ch, 'mp', 'slots.txt')
    pmap = os.path.join(ch, 'mp', 'pmap.json')
    out = os.path.join(ch, 'p')
    try:
        rr = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'build_idmap.py'),
                             '--slots', slots, '--out', out],
                            capture_output=True, text=True, timeout=INDEX_TIMEOUT_S, env=env)
    except Exception as e:
        raise IndexTreeError('build_idmap.py did not run: %s' % e)
    print('id tree rc=%s %s %s' % (rr.returncode, (rr.stdout or '').strip()[-300:],
                                   (rr.stderr or '').strip()[-300:]))
    if rr.returncode != 0:
        raise IndexTreeError('build_idmap.py exited %s' % rr.returncode)
    try:
        with open(os.path.join(out, 'split.json'), encoding='utf-8') as f:
            tree_rows = int(json.load(f).get('rows') or 0)
        with open(pmap, encoding='utf-8') as f:
            idx_rows = int(json.load(f).get('rows') or 0)
    except Exception as e:
        raise IndexTreeError('cannot read the row counts back: %s' % e)
    if not idx_rows or tree_rows != idx_rows:
        raise IndexTreeError('id tree built on %s rows, index has %s' % (tree_rows, idx_rows))
    print('id tree rows %d = index rows %d' % (tree_rows, idx_rows))
    # the id list the index was built from, in index order. acc.bin marks row positions, so it
    # is only valid for this list: its md5 is handed to mkacc.mjs, echoed back, and compared
    # with what the index really holds before anything is published.
    try:
        with open(slots, encoding='utf-8') as f:
            _acc_ids = [ln.strip() for ln in f if ln.strip()]
    except Exception as e:
        raise IndexTreeError('cannot read the index id list back: %s' % e)
    acc_ids_md5 = hashlib.md5('\n'.join(_acc_ids).encode('utf-8')).hexdigest()
    if len(_acc_ids) != idx_rows:
        # not a gate: slots.txt is the index's own file and its shape is the index builder's
        # business. The gate below is the md5 the acc echoes back, which needs no format guess.
        print('note: index id list has %d lines, pmap has %d rows' % (len(_acc_ids), idx_rows))
    # acc.bin: the accessory bitset the engine reads for device queries. Same rule as the tree -
    # built from the rows this round wrote, and its word list comes from the shipped search.js,
    # so a word that lost its shard exits 1 instead of writing a file that says "no rows".
    try:
        ar = subprocess.run(['node', os.path.join(ROOT, 'tools', 'mkacc.mjs'),
                             '--root', ch, '--engine', os.path.join(APP, 'search.js'),
                             '--out', os.path.join(ch, 'mp', 'acc.bin'),
                             '--idmd5', acc_ids_md5, '--round', str(round_no)],
                            capture_output=True, text=True, timeout=INDEX_TIMEOUT_S, env=env)
    except Exception as e:
        raise IndexTreeError('mkacc.mjs did not run: %s' % e)
    print('acc rc=%s %s %s' % (ar.returncode, (ar.stdout or '').strip()[-300:],
                               (ar.stderr or '').strip()[-300:]))
    if ar.returncode != 0:
        raise IndexTreeError('mkacc.mjs exited %s' % ar.returncode)
    try:
        line = [l for l in (ar.stdout or '').strip().splitlines() if l.startswith('{')][-1]
        st = json.loads(line)
    except Exception as e:
        raise IndexTreeError('mkacc.mjs printed no status line: %s' % e)
    if int(st.get('rows') or 0) != idx_rows:
        raise IndexTreeError('acc.bin built on %s rows, index has %s'
                             % (st.get('rows'), idx_rows))
    if str(st.get('idMd5') or '') != acc_ids_md5:
        raise IndexTreeError('acc.bin was built on another id list (acc %s, index %s)'
                             % (st.get('idMd5'), acc_ids_md5))
    if int(st.get('round') or -1) != int(round_no):
        raise IndexTreeError('acc.bin says round %s, this round is %s'
                             % (st.get('round'), round_no))
    if st.get('empty'):
        raise IndexTreeError('acc.bin: words with no shard: %s' % st.get('empty'))
    if not int(st.get('accRows') or 0):
        raise IndexTreeError('acc.bin marked no rows')
    print('acc rows %s (%s) words %s md5 %s ids md5 %s round %s'
          % (st.get('accRows'), st.get('pct'), st.get('words'), st.get('md5'),
             acc_ids_md5, round_no))
    return {'rows': int(st.get('rows') or 0), 'accRows': int(st.get('accRows') or 0),
            'md5': st.get('md5'), 'idMd5': acc_ids_md5, 'round': int(round_no),
            'words': st.get('words')}


def main():
    man = json.load(open(os.path.join(CH, 'manifest.json'), encoding='utf-8'))
    # the round number: one more than the manifest we are replacing. It is stamped into the
    # manifest and into the acc sidecar so an acc built by another round can be told apart
    # from this one even when its row count happens to match.
    man['round'] = int(man.get('round') or 0) + 1
    # what the live manifest says before this round touches anything: the publish gate
    # below refuses a result that looks like a slice of the catalogue instead of all of it
    _prev_total = man.get('total') or 0
    # a round that is meant to lose rows says so here before it runs: shrink:{rows:N,reason:'…'}
    _declared_shrink = int((man.get('shrink') or {}).get('rows') or 0)
    # the declaration is counted in shard rows (sum of the chunk counts), which is the number
    # that actually leaves the catalogue; `total` and sum_n are kept equal by the gate below
    _prev_sum_n = sum(int(c.get('n') or 0) for c in man.get('chunks') or [])
    _prev_stores = {x['id'] for x in (man.get('stores') or [])
                    if isinstance(x, dict) and x.get('id')}
    _round_t0 = time.time()
    chunks = {}
    rows = {}
    for c in man['chunks']:
        d = jsonbr.load(os.path.join(CH, c['f']))
        chunks[c['f']] = d
        for r in d:
            rows[r['id']] = (c['f'], r)
    # rows an intermediary priced that left the catalogue in an earlier round wait in
    # src_hold.json. Each round tries their own page again, and one that states a price is
    # written back through the same incoming path every other reader uses, so it returns to the
    # catalogue as an ordinary row with the store's own price and no src.
    _hold_path = os.path.join(APP, 'src_hold.json')
    try:
        _hold = json.load(open(_hold_path, encoding='utf-8'))
        if not isinstance(_hold, dict):
            _hold = {}
    except Exception:
        _hold = {}
    if _hold:
        try:
            _no_read = bool(json.load(open(os.environ.get(
                'LAQTA_CACHE', '/tmp/laqta_verify_cache.json'), encoding='utf-8')).get('no_read'))
        except Exception:
            _no_read = False
        _own = own_hosts(rows)
        _bad = bad_hosts(rows, _own)
        _tried = 0
        _back = []
        _stop = time.time() + SRC_RESTORE_SECS
        for _rid, _h in list(_hold.items()):
            if _rid in rows:
                _hold.pop(_rid, None)      # already back in the catalogue: nothing to restore
                continue
            if _tried >= SRC_RESTORE or time.time() > _stop or _no_read:
                break
            _u = str(_h.get('u') or '').strip()
            _hh = url_host(_u)
            if not _hh or _hh in _bad:
                continue
            _tried += 1
            time.sleep(MIN_GAP)
            _b, _c = fetch(_u)
            _p = None
            if _c == 200 and not is_challenge(_b):
                _p = ld_price(_b, _u, float(_h.get('p') or 0))
            if not _p:
                continue
            _row = {'id': _rid, 't': _h.get('t') or '', 'p': _p, 'c': _h.get('c') or '',
                    's': _h.get('s') or '', 'u': _u, 'v': now_iso(),
                    'last_verified': now_iso(), 'img': _h.get('img') or ''}
            if _h.get('type'):
                _row['type'] = _h['type']
            _back.append(_row)
            _hold.pop(_rid, None)
        if _back:
            _inc = os.path.join(APP, 'incoming')
            os.makedirs(_inc, exist_ok=True)
            json.dump({'mode': 'upsert', 'label': 'srcrestore', 'allow_blocked': True,
                       'rows': _back},
                      open(os.path.join(_inc, 'src_restore.json'), 'w', encoding='utf-8'),
                      ensure_ascii=False)
            print('source restore: %d rows read from their own page are coming back' % len(_back))
        try:
            json.dump(_hold, open(_hold_path, 'w', encoding='utf-8'), ensure_ascii=False,
                      separators=(',', ':'))
        except Exception as e:
            print('src hold file not written:', e)
        print('source restore: %d held rows tried, %d still held' % (_tried, len(_hold)))
    incoming_files, incoming_rows, incoming_ok, incoming_lv, incoming_dead = ingest_incoming(
        man, chunks, rows)
    # a row whose c disagrees with its file name shows in the section it was moved out of, so
    # repair the shard placement every round; a round with no stray row writes nothing
    stray_files, stray_moved = relocate_stray(man, chunks, rows)
    if stray_moved:
        print('category shards repaired: %d rows moved across %d files'
              % (stray_moved, len(stray_files)))
    # a row a shard file ships but `rows` does not point at is invisible to every count while
    # still being published: drop it so the shard total and the manifest total agree
    dupe_files, dupe_dropped = dedupe_ids(man, chunks, rows)
    if dupe_dropped:
        print('duplicate rows dropped: %d across %d files' % (dupe_dropped, len(dupe_files)))
    # a merged-away store id must not survive on a row: if one does, the store comes back in the
    # list and the phone shows the same shop twice. Fail the round here rather than publish it.
    _retired = {}
    for _rid, (_fn, _r) in rows.items():
        _s_ = str(_r.get('s') or '')
        if _s_ in RETIRED_STORES:
            _retired.setdefault(_s_, []).append(_rid)
    if _retired:
        raise RuntimeError('retired store ids still on rows: %s'
                           % {k: len(v) for k, v in sorted(_retired.items())})
    loaded = len(rows)
    # a code-gated price is not a price anyone sees: rows of a store in PROMO_CODES move their
    # code price into promo_price and keep the store's normal price in p, with no discount claim
    # of their own. Runs after incoming rows are merged, so a file cannot put one back.
    promo_fixed = 0
    promo_files = set()
    promo_fixed_ids = set()
    for _f_, _r_ in rows.values():
        _code = PROMO_CODES.get(str(_r_.get('s') or ''))
        if not _code:
            continue
        _p_, _o_ = _r_.get('p'), _r_.get('o')
        try:
            _p_, _o_ = float(_p_), float(_o_)
        except (TypeError, ValueError):
            continue
        if _o_ > _p_ + 0.001:
            _r_['promo_price'] = _p_
            _r_['promo_code'] = _code
            _r_['p'] = _o_
            _r_.pop('o', None)
            _r_.pop('pct', None)
            promo_files.add(_f_)
            promo_fixed_ids.add(_r_['id'])
            promo_fixed += 1
    if promo_fixed:
        print('code-gated prices moved out of p:', promo_fixed, 'rows,',
              ', '.join('%s=%s' % (k, v) for k, v in PROMO_CODES.items()))
    global OWN_HOSTS, BAD_HOSTS
    OWN_HOSTS = own_hosts(rows)
    BAD_HOSTS = bad_hosts(rows, OWN_HOSTS)
    src_held = collections.OrderedDict()
    _bys = collections.defaultdict(list)
    for _rid, (_fn, _r) in rows.items():
        if not str(_r.get('src') or '').strip():
            continue
        _h = url_host(_r.get('src_page'))
        if _h and _h != url_host(_r.get('u')):
            _bys[str(_r.get('s'))].append(_rid)
    # the biggest group is tried first, so a store that answers gets its rows back before the
    # round's slice runs out
    for _s_ in sorted(_bys, key=lambda k: (-len(_bys[k]), k)):
        for _rid in _bys[_s_]:
            src_held[_rid] = rows[_rid]
    # a store whose page no longer states the price we hold: its rows keep their place in the
    # catalogue but lose the discount claim, because the sale we recorded has ended and there is
    # no reader there we can trust yet. The same treatment as any other unconfirmed price.
    # adidas states a price per size: the page settled on a size's price, not the product's, and
    # every one of its rows came in at a 45-70% discount it does not really have. Its rows keep
    # their place but lose the discount claim until a reader that understands the size variants
    # exists. mazaya left this list once its own product pages could be read: a price read from
    # the store itself needs no «سعر معلن» label.
    UV_STORES = ('adidas',)
    uv_marked = 0
    for f_, r_ in rows.values():
        if r_.get('s') in UV_STORES and not r_.get('price_unverified'):
            r_['price_unverified'] = True
            uv_marked += 1
    if uv_marked:
        print('price_unverified set on', uv_marked, 'rows of stores we cannot confirm:',
              ', '.join(UV_STORES))
    # Amazon is read by its own hourly trickle (apps/laqta/tools/amazon_trickle.py) because
    # amazon.eg 503s the runner on bursts. That script no longer writes the catalogue: it
    # drops what it read into amz_deltas.json and this script stays the only writer, so the
    # chunks, the dsc shards, the manifest counts and the search index always move together.
    amz_changes = []
    amz_path = os.path.join(APP, 'amz_deltas.json')
    if os.path.exists(amz_path):
        try:
            _d = json.load(open(amz_path, encoding='utf-8'))
        except Exception:
            _d = {}
        for rid, v_ in (_d.get('prices') or {}).items():
            if rid not in rows:
                continue
            try:
                p_ = float(v_.get('p'))
            except Exception:
                continue
            fn_, r_ = rows[rid]
            if p_ <= 0 or abs(p_ - float(r_['p'])) < 0.5:
                continue
            amz_changes.append({'id': rid, 'store': r_.get('s'), 'old': r_['p'], 'new': p_, 'chunk': fn_})
        if _d.get('prices'):
            _d['prices'] = {}
            try:
                json.dump(_d, open(amz_path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
            except Exception:
                pass
        print('amazon deltas', len(amz_changes), 'of', len(_d.get('prices') or {}) + len(amz_changes))
    state_path = os.path.join(APP, 'verify_state.json')
    vstate = json.load(open(state_path, encoding='utf-8')) if os.path.exists(state_path) else {}
    # stores an earlier round proved readable are read like the fixed list from this moment on
    global LD_DYN
    LD_DYN = set(s_ for s_, v_ in (vstate.get('_ld_new') or {}).items()
                 if isinstance(v_, dict) and v_.get('st') == 'ok')
    # last-read ledger: what the stale rule measures. Reads kept from earlier rounds that
    # were not due a write are folded in here, newest day wins.
    seen_doc = {}
    if os.path.exists(SEEN_PATH):
        try:
            seen_doc = json.load(open(SEEN_PATH, encoding='utf-8'))
        except Exception:
            seen_doc = {}
    seen_ledger = {str(k): str(v) for k, v in (seen_doc.get('seen') or {}).items() if k and v}
    for k, v in (vstate.get('_seen_pending') or {}).items():
        if k and v and str(v) > seen_ledger.get(str(k), ''):
            seen_ledger[str(k)] = str(v)
    # oos_state.json is not in the workflow's commit paths, so the 404 counter lives in
    # verify_state.json (which is committed) and survives between runs
    oos = vstate.setdefault('_oos', {})
    oos_path = os.path.join(APP, 'oos_state.json')
    if os.path.exists(oos_path):
        try:
            for k, v_ in json.load(open(oos_path, encoding='utf-8')).items():
                oos.setdefault(k, v_)
        except Exception:
            pass
    # id -> time of the last read that produced a usable answer. A row read inside FRESH_H
    # is not queued again, so the queue always moves forward even when nothing changes
    # (the row's own v is only stamped when its price changes).
    readmap = vstate.setdefault('_read', {})
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=max(FRESH_H + 1, 7))).strftime('%Y-%m-%dT%H:%M:%SZ')
    for k in [k for k, v_ in readmap.items() if v_ < cutoff]:
        del readmap[k]
    if len(readmap) > 8000:                      # keep the committed state file small
        for k in sorted(readmap, key=lambda k: readmap[k])[:len(readmap) - 8000]:
            del readmap[k]

    def read_recent(rid):
        t = readmap.get(rid)
        if not t:
            return False
        try:
            d = datetime.strptime(t, '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)
        except Exception:
            return False
        return (datetime.now(timezone.utc) - d).total_seconds() / 3600.0 < FRESH_H

    # results already read by an earlier attempt of this same job (the push was rejected,
    # so the job resets to origin/main and runs the script again): re-apply them instead of
    # spending the time budget on the same pages twice
    cache_path = os.environ.get('LAQTA_CACHE', '/tmp/laqta_verify_cache.json')
    cache = {}
    if os.path.exists(cache_path):
        try:
            cache = json.load(open(cache_path, encoding='utf-8'))
        except Exception:
            cache = {}
    cres = cache.setdefault('res', {})
    print('clock:', plan_clock(cache, PROC_T0))
    NO_READ = bool(cache.get('no_read'))
    if NO_READ:
        print('retry: no new page reads this attempt')

    def stamp_age_h(r):
        d = parse_ts(r.get('v'))
        if d is None:
            return 1e6
        return (datetime.now(timezone.utc) - d).total_seconds() / 3600.0

    def is_offer(r):
        o, p = r.get('o'), r.get('p')
        try:
            return bool(o) and bool(p) and float(o) > float(p)
        except Exception:
            return False

    jobs = []
    seen = set()
    # 1) every offer that has not been re-read for FRESH_H hours, most important first:
    #    deepest real discount, then the most expensive, then the rest. A row read
    #    inside FRESH_H is skipped so the queue always moves forward.
    def paused(store):
        until = PAUSE.get(store)
        if not until:
            return False
        try:
            return datetime.now(timezone.utc) < datetime.strptime(until, '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)
        except Exception:
            return False
    # jumia, noon, ikea, 2b and elaraby cannot be read from the runner (jumia is paused,
    # noon and ikea answer every row with a block or an unreadable page), so spending the
    # budget on them only starves the stores that do answer
    # 0) a row marked out of stock is read first on every round, whatever its age: a product
    #    that came back must lose the flag within one round, not wait for its turn in the queue
    for f, r in rows.values():
        if len(jobs) >= max(10, BUDGET // 4):
            break
        if (r.get('av') == 0 and (r.get('s') in DIRECT or ld_store(r.get('s')))
                and not paused(r.get('s')) and r['id'] not in seen):
            jobs.append(r); seen.add(r['id'])
    stale = [r for f, r in rows.values() if is_offer(r) and r.get('s') in DIRECT and r['id'] not in seen
             and not paused(r.get('s')) and stamp_age_h(r) >= FRESH_H and not read_recent(r['id'])]
    stale.sort(key=lambda r: (-(r.get('pct') or 0), -float(r.get('p') or 0)))
    for r in stale:
        if len(jobs) >= BUDGET:
            break
        jobs.append(r); seen.add(r['id'])
    # 2) rotating slice of everything else (no discount, or recently read), per store
    for store in DIRECT:
        if paused(store):
            continue
        mine = [r for f, r in rows.values() if r.get('s') == store and not is_bank(r)
                and r['id'] not in seen and not read_recent(r['id'])]
        if not mine:
            continue
        start = vstate.get(store, 0) % len(mine)
        ordered = mine[start:] + mine[:start]
        take = max(0, BUDGET - len(jobs))
        quota = min(take, max(10, BUDGET // len(DIRECT)))
        for r in ordered[:quota]:
            jobs.append(r); seen.add(r['id'])
        vstate[store] = start + min(quota, len(ordered))
    jobs = jobs[:BUDGET]
    # 3) the JSON-LD stores: the rows the app shows deepest first, then the priciest, inside
    #    their own slice of the round. A row read inside FRESH_H is left alone, so the top of
    #    each store's list moves on every round instead of the same rows being re-read
    ld_all = list(LD) + sorted(LD_DYN)
    if ld_all and not NO_READ:
        _lds = set(ld_all)
        cand = collections.defaultdict(list)
        rest = collections.defaultdict(list)
        for f, r in rows.values():
            s_ = r.get('s')
            if not (s_ in _lds and not is_bank(r) and r['id'] not in seen
                    and not paused(s_) and not read_recent(r['id'])
                    and stamp_age_h(r) >= FRESH_H):
                continue
            if is_offer(r):
                cand[s_].append(r)
            else:
                rest[s_].append(r)
        # each store's slice is in proportion to the rows it still has to read, with a floor of
        # two so a small store still gets its turn and a cap so one big store cannot take the
        # whole slice. A store that is read through the day keeps a steady share.
        tot = sum(len(cand.get(s_) or ()) + len(rest.get(s_) or ()) for s_ in ld_all) or 1
        cap = max(4, LD_BUDGET // 4)
        ld_jobs = []
        _off = int(vstate.get('_ldturn', 0)) % len(ld_all)
        vstate['_ldturn'] = _off + 1
        for store in list(ld_all[_off:]) + list(ld_all[:_off]):
            mine = cand.get(store) or []
            n_store = len(mine) + len(rest.get(store) or ())
            q = max(1, min(int(round(LD_BUDGET * n_store / float(tot))), cap))
            mine.sort(key=lambda r: (-(r.get('pct') or 0), -float(r.get('p') or 0)))
            take = mine[:q]
            # a store with no discounted row left still gets its turn: the rest of its rows
            # rotate, so every row of every JSON-LD store is confirmed on some round
            if len(take) < q:
                other = rest.get(store) or []
                if other:
                    start = vstate.get('_ld' + store, 0) % len(other)
                    other = other[start:] + other[:start]
                    add = other[:q - len(take)]
                    take = take + add
                    vstate['_ld' + store] = start + len(add)
            for r in take:
                ld_jobs.append(r)
                seen.add(r['id'])
        ld_jobs = ld_jobs[:LD_BUDGET]
        jobs = jobs + ld_jobs
    if not NO_READ:
        print('jobs', len(jobs), dict(collections.Counter(r['s'] for r in jobs)))

    stats = collections.defaultdict(collections.Counter)
    changes, removals = list(amz_changes), []
    # a store we can never open again is a dead link on a card: its rows leave the catalogue
    # instead of sitting there unverified, so no shopper lands on a dead page
    blocked_gone = [rid for rid, (_f, _r) in rows.items()
                    if _r.get('s') in BLOCKED_STORES]
    if blocked_gone:
        removals += blocked_gone
        print('blocked stores: dropping', len(blocked_gone), 'rows from',
              ', '.join(sorted({rows[rid][1]['s'] for rid in blocked_gone})))
        _bg = set(blocked_gone)
        changes = [c for c in changes if c['id'] not in _bg]
    # every row carries the time its link and price were last really checked. Rows older than
    # the field take it from `v`, the date a real read first confirmed that price; a row with
    # neither has never been verified and stays without one
    lv_seeded = 0
    lv_norm = 0
    lv_touched = set()
    for fn_, d_ in chunks.items():
        for r_ in d_:
            if r_.get('last_verified'):
                n_ = canon_ts(r_['last_verified'])
                if n_ and n_ != r_['last_verified']:
                    r_['last_verified'] = n_
                    lv_norm += 1
                    lv_touched.add(fn_)
                continue
            if r_.get('v'):
                r_['last_verified'] = canon_ts(r_['v']) or r_['v']
                lv_seeded += 1
                lv_touched.add(fn_)
    if lv_seeded:
        print('last_verified seeded from the price date on', lv_seeded, 'rows')
    if lv_norm:
        print('last_verified rewritten in the standard form on', lv_norm, 'rows')
    # availability this round: id -> True/False. A row is never deleted for being out of
    # stock: it keeps its last known price and gets av=0, so the card shows the sold-out
    # badge and the product page still opens.
    avmap = {}
    exmap = {}
    exkmap = {}
    exmiss = set()          # pages read cleanly that carry no stacked discount any more
    _amz_state = os.path.join(APP, 'amz_state.json')
    if os.path.exists(_amz_state):
        try:
            _ast = json.load(open(_amz_state, encoding='utf-8'))
        except Exception:
            _ast = {}
        for rid, v_ in (_ast.get('oos') or {}).items():
            try:
                if rid in rows and int(v_.get('n', 0)) >= 2:
                    avmap[rid] = False
            except Exception:
                pass
    deadline = reading_deadline(cache)
    # the rows an intermediary priced: try each one's own page. A row whose store page states a
    # price goes back to being an ordinary row, with the store's own price and no src; the rest
    # leave the catalogue and wait in src_hold.json for a round that can reach them. A wrong
    # price is worse than a product that is missing.
    src_cleared = set()
    src_back = 0
    src_out = []
    if src_held:
        _stop = min(deadline, time.time() + SRC_RESTORE_SECS)
        _tried = 0
        for _rid, (_fn, _r) in src_held.items():
            if _tried >= SRC_RESTORE or time.time() > _stop or NO_READ:
                src_out.append(_rid)
                continue
            if offsite(_r.get('s'), _r.get('u')):
                src_out.append(_rid)
                continue
            _tried += 1
            time.sleep(MIN_GAP)
            _b, _c = fetch(_r['u'])
            _p = None
            if _c == 200 and not is_challenge(_b):
                _p = ld_price(_b, _r['u'], float(_r.get('p') or 0))
            if not _p:
                src_out.append(_rid)
                continue
            _r.pop('src', None)
            _r.pop('src_page', None)
            if _r.get('s') not in UV_STORES:
                _r.pop('price_unverified', None)
            src_cleared.add(_fn)
            src_back += 1
            if abs(float(_p) - float(_r.get('p') or 0)) >= 0.5:
                cres[_rid] = ['changed', _p]
            else:
                cres[_rid] = ['same']
        if src_out:
            removals += src_out
            _hp = os.path.join(APP, 'src_hold.json')
            try:
                _hold = json.load(open(_hp, encoding='utf-8'))
                if not isinstance(_hold, dict):
                    _hold = {}
            except Exception:
                _hold = {}
            for _rid in src_out:
                _h = dict(src_held[_rid][1])
                _h['held_at'] = now_iso()
                _hold[_rid] = _h
            try:
                json.dump(_hold, open(_hp, 'w', encoding='utf-8'), ensure_ascii=False,
                          separators=(',', ':'))
            except Exception as e:
                print('src hold file not written:', e)
        print('intermediary-priced rows: %d tried on the store page, %d confirmed, %d held out'
              % (_tried, src_back, len(src_out)))
    lock = threading.Lock()
    # rows whose price really came back from the store this round. Only these can confirm a
    # price, and only they may be given a date when they had none.
    # rows an incoming file carried were read by that reader minutes ago, so they count as
    # confirmed today even though their price (and therefore `v`) did not move
    seen_ok = set(incoming_ok)
    lv_stamped = 0
    _lv_now = canon_ts(now_iso())
    for rid, res in list(cres.items()):
        if rid not in rows:
            continue
        s_ = rows[rid][1]['s']
        kind = res[0]
        if s_ in PROMO_CODES and kind in ('changed', 'same'):
            _pr = KENZZ_PROMO.get(str(rows[rid][1].get('u') or '').strip())
            _row_ = rows[rid][1]
            if _pr:
                if (_row_.get('promo_price') != _pr[0]
                        or _row_.get('promo_code') != _pr[1]):
                    _row_['promo_price'] = _pr[0]
                    _row_['promo_code'] = _pr[1]
                    promo_files.add(rows[rid][0])
            elif _row_.get('promo_code'):
                # the page no longer names a code, so the row is a plain row again
                _row_.pop('promo_price', None)
                _row_.pop('promo_code', None)
                promo_files.add(rows[rid][0])
        if kind in ('changed', 'same'):
            seen_ok.add(rid)
            # a real read of the page confirms the link and the price now, whatever the price
            # did: this is the field the 14-day rule measures
            _row = rows[rid][1]
            if _row.get('last_verified') != _lv_now:
                _row['last_verified'] = _lv_now
                lv_touched.add(rows[rid][0])
                lv_stamped += 1
        if kind == 'changed' and abs(float(rows[rid][1]['p']) - float(res[1])) >= 0.5:
            stats[s_]['changed'] += 1
            changes.append({'id': rid, 'store': s_, 'old': rows[rid][1]['p'], 'new': res[1], 'chunk': rows[rid][0]})
        elif kind == 'gone':
            stats[s_]['gone'] += 1
            removals.append(rid)
        elif kind == 'gone_candidate':
            oos[rid] = max(oos.get(rid, 0), 1)

    # one worker per store; each keeps MIN_GAP between its own requests, its own circuit
    # breaker and its own results, so one bad store cannot slow or stop the others
    by_store = collections.OrderedDict()
    if NO_READ:
        jobs = []                     # a retry only re-applies what the first attempt read
    for r in jobs:
        if r['id'] in cres:
            continue
        by_store.setdefault(r['s'], []).append(r)

    def work_store(store, items):
        st = collections.Counter()
        ch, rm = [], []
        last = 0.0
        streak = 0
        for r in items:
            if time.time() > deadline:
                st['skipped_deadline'] += 1
                continue
            gap = time.time() - last
            if gap < MIN_GAP:
                time.sleep(MIN_GAP - gap)
            if offsite(store, r.get('u')):
                # the link is not on the store's own site: nothing it says is a price of ours
                st['r_offsite'] += 1
                with lock:
                    cres[r['id']] = ['blocked']
                continue
            body, code = fetch(r['u'])
            last = time.time()
            st['checked'] += 1
            kind = 'ok'
            if code == 0 or code >= 500:
                kind = 'failed'
            elif code in (403, 429, 405, 406, 451):
                kind = 'blocked'
            elif code in (404, 410):
                kind = 'gone'
            elif code >= 400:
                kind = 'rejected'
            elif is_challenge(body):
                kind = 'blocked'
            st['r_' + kind] += 1
            if kind == 'blocked' and code == 200:
                # a 200 that carries a bot wall never showed the product: nothing is written
                # from it, exactly as for a 403, and the store is dropped for the rest of the
                # run if it keeps doing it
                with lock:
                    cres[r['id']] = ['blocked']
                streak += 1
                if streak >= 8:
                    st['store_skipped'] = 1
                    print('store skipped for the rest of this run after 8 blocked reads in a row:', store)
                    break
                continue
            if code == 0 or code >= 500 or code in (403, 429):
                st['failed'] += 1
                with lock:
                    cres[r['id']] = ['failed']
                streak += 1
                if streak >= 8:
                    st['store_skipped'] = 1
                    print('store skipped for the rest of this run after 8 failed reads in a row:', store)
                    break
                continue
            if code in (404, 410):
                with lock:
                    prev = oos.get(r['id'], 0)
                    oos[r['id']] = prev + 1
                    readmap[r['id']] = now_iso()
                streak = 0
                if prev >= 1:
                    st['gone'] += 1
                    rm.append(r['id'])
                    with lock:
                        cres[r['id']] = ['gone']
                else:
                    st['gone_candidate'] += 1
                    with lock:
                        cres[r['id']] = ['gone_candidate']
                continue
            a = read_avail(store, body, r['u']) if body else None
            if a is not None:
                with lock:
                    avmap[r['id']] = a
            x = read_extra(store, body, r['u']) if body else None
            if x:
                with lock:
                    exmap[r['id']] = x
                    k_ = extra_kind(body)
                    if k_:
                        exkmap[r['id']] = k_
            p = read_price(store, body, r['u'], float(r['p'])) if body else None
            if not p:
                st['no_price'] += 1
                with lock:
                    cres[r['id']] = ['no_price']
                streak += 1
                if streak >= 8:
                    st['store_skipped'] = 1
                    print('store skipped for the rest of this run after 8 unreadable pages in a row:', store)
                    break
                continue
            streak = 0
            if not x:
                with lock:
                    exmiss.add(r['id'])
            with lock:
                readmap[r['id']] = now_iso()
                oos.pop(r['id'], None)
                seen_ok.add(r['id'])
            if abs(p - float(r['p'])) < 0.5:
                st['same'] += 1
                with lock:
                    cres[r['id']] = ['same']
                continue
            st['changed'] += 1
            ch.append({'id': r['id'], 'store': store, 'old': r['p'], 'new': p, 'chunk': rows[r['id']][0]})
            with lock:
                cres[r['id']] = ['changed', p]
        return store, st, ch, rm

    t_start = time.time()
    if by_store:
        nw = max(1, min(WORKERS, len(by_store)))
        with concurrent.futures.ThreadPoolExecutor(max_workers=nw) as ex:
            futs = [ex.submit(work_store, s_, items) for s_, items in by_store.items()]
            for f in concurrent.futures.as_completed(futs):
                s_, st, ch, rm = f.result()
                stats[s_].update(st)
                changes += ch
                removals += rm
        print('workers', nw, 'elapsed %.1fs' % (time.time() - t_start),
              dict((s_, sum(v_.values())) for s_, v_ in stats.items()))
        # the read outcome of every store this round, kept in verify_state: a store that starts
        # refusing us reads as blocked from now on instead of quietly looking like a page with
        # no price on it
        rs_ = vstate.setdefault('_read_stats', {})
        for s_, st_ in stats.items():
            rs_[s_] = dict((k_, v_) for k_, v_ in st_.items() if k_.startswith('r_') or k_ == 'checked')
        blocked_s = sorted((s_ for s_, st_ in stats.items() if st_.get('r_blocked')),
                           key=lambda x: -stats[x]['r_blocked'])
        failed_s = sorted((s_ for s_, st_ in stats.items() if st_.get('r_failed')),
                          key=lambda x: -stats[x]['r_failed'])
        if blocked_s:
            print('blocked this round:', ', '.join('%s %d' % (x, stats[x]['r_blocked']) for x in blocked_s[:12]))
        if failed_s:
            print('failed this round:', ', '.join('%s %d' % (x, stats[x]['r_failed']) for x in failed_s[:12]))
    # raneen: its pages answer 405 to every request, so the rows are read through the store's own
    # data endpoint in batches. A batch that does not answer 200 writes nothing; a product the
    # endpoint no longer returns is removed only after two rounds agree it is gone.
    if not NO_READ and RANEEN_BUDGET > 0:
        try:
            _rn = [r for f_, r in rows.values()
                   if r.get('s') == 'raneen' and not is_bank(r) and r['id'] not in cres
                   and not paused('raneen') and not read_recent(r['id'])]
            if _rn:
                _rn.sort(key=lambda r: (-(r.get('pct') or 0), -float(r.get('p') or 0)))
                _off = int(vstate.get('_rn_turn', 0)) % len(_rn)
                vstate['_rn_turn'] = _off + 1
                _pick = (_rn[_off:] + _rn[:_off])[:RANEEN_BUDGET]
                _want = collections.OrderedDict()
                for r_ in _pick:
                    k_ = raneen_key(r_.get('u') or '')
                    if k_ and k_ not in _want:
                        _want[k_] = r_
                _keys = list(_want)
                _got = {}
                _st = collections.Counter()
                _err = 0
                for i_ in range(0, len(_keys), RANEEN_BATCH):
                    if time.time() > deadline:
                        _st['skipped_deadline'] += 1
                        break
                    _d, _code = raneen_fetch(_keys[i_:i_ + RANEEN_BATCH])
                    _st['checked'] += 1
                    if _d is not None:
                        _st['r_ok'] += 1
                    if _d is None:
                        _err += 1
                        _st['r_failed'] += 1
                        if _err >= 3:
                            print('raneen endpoint not answering (last code %d), pass stopped' % _code)
                            break
                        continue
                    _err = 0
                    for _it in (_d.get('items') or []):
                        _k = raneen_key(_it.get('url') or '')
                        if _k:
                            _got[_k] = _it
                if not _st.get('r_ok'):
                    # not one batch answered: this is the endpoint failing, not 1200 products
                    # disappearing, so nothing at all is written from the pass
                    print('raneen: no batch answered, nothing written this round')
                    raise _RnSkip()
                _ch, _rm = [], []
                for k_, r_ in _want.items():
                    rid = r_['id']
                    if rid in cres:
                        continue
                    _it = _got.get(k_)
                    if _it is None:
                        prev = oos.get(rid, 0)
                        oos[rid] = prev + 1
                        readmap[rid] = now_iso()
                        if prev >= 1:
                            _st['gone'] += 1
                            _rm.append(rid)
                            cres[rid] = ['gone']
                        else:
                            _st['gone_candidate'] += 1
                            cres[rid] = ['gone_candidate']
                        continue
                    p_, s_av = raneen_item(_it)
                    if not p_:
                        _st['no_price'] += 1
                        cres[rid] = ['no_price']
                        continue
                    if s_av is not None:
                        avmap[rid] = s_av
                    readmap[rid] = now_iso()
                    oos.pop(rid, None)
                    seen_ok.add(rid)
                    if abs(p_ - float(r_['p'])) < 0.5:
                        _st['same'] += 1
                        cres[rid] = ['same']
                        continue
                    _st['changed'] += 1
                    _ch.append({'id': rid, 'store': 'raneen', 'old': r_['p'], 'new': p_,
                                'chunk': rows[rid][0]})
                    cres[rid] = ['changed', p_]
                stats['raneen'].update(_st)
                changes += _ch
                removals += _rm
                _rs = vstate.setdefault('_read_stats', {})
                _rs['raneen'] = dict((k_, v_) for k_, v_ in _st.items()
                                     if k_.startswith('r_') or k_ == 'checked')
                print('raneen: %d requests | %d rows picked | %d same, %d changed, %d gone'
                      % (_st.get('checked', 0), len(_want), _st.get('same', 0),
                         _st.get('changed', 0),
                         _st.get('gone', 0) + _st.get('gone_candidate', 0)))
                _gc = [k_ for k_, r_ in _want.items()
                       if (cres.get(r_['id']) or [''])[0] in ('gone', 'gone_candidate')]
                if _gc:
                    print('raneen: the endpoint did not return', len(_gc), 'of the keys asked for:',
                          ', '.join(_gc[:8]))
        except _RnSkip:
            pass
        except Exception as e:
            print('raneen pass failed:', e)

    # a store that arrived in the catalogue after the verified list was written is tried here,
    # at the end of the round and inside the same deadline: a few of its rows, and only a clean
    # sample makes it readable from the next round on. The verified stores keep the front of
    # the queue, and this never takes a row away from them.
    if not NO_READ and NEW_PROBE > 0:
        try:
            # raneen is read through its own endpoint, so the probe must not spend pages on it
            _known = set(DIRECT) | set(LD) | set(LD_DYN) | set(BLOCKED_STORES) | {'raneen'}
            _st_new = vstate.setdefault('_ld_new', {})
            _now = datetime.now(timezone.utc)
            _cand = []
            for f_, r_ in rows.values():
                s_ = r_.get('s')
                if not s_ or s_ in _known or paused(s_):
                    continue
                d_ = _st_new.get(s_)
                if isinstance(d_, dict):
                    if d_.get('st') == 'ok':
                        continue
                    t_ = parse_ts(d_.get('at'))
                    # a store the deadline cut off is not a verdict: it goes back in the queue
                    # half an hour later instead of being parked for a week
                    _wait = (1800.0 if d_.get('why') == 'deadline'
                             else NEW_PROBE_RETRY_DAYS * 86400.0)
                    if (d_.get('st') == 'no' and t_ is not None
                            and (_now - t_).total_seconds() < _wait):
                        continue
                _cand.append(s_)
            # the biggest unread store goes first: the point of the probe is to bring the
            # largest block of unverified rows under a real read, and a store leaves this queue
            # the moment it gets a verdict, so the order alone walks the whole list. Ties fall
            # back to the id, so two equal stores take turns from round to round.
            _cnt = collections.Counter(r_.get('s') for f_, r_ in rows.values())
            _cand = sorted(set(_cand), key=lambda s_: (-_cnt.get(s_, 0), s_))
            if _cand:
                _candset = set(_cand)
                _by_s = collections.defaultdict(list)
                for f_, r_ in rows.values():
                    if r_.get('s') in _candset:
                        _by_s[r_['s']].append(r_)
                _tried = _okn = 0
                for s_ in _cand:
                    if _tried >= NEW_PROBE or time.time() > deadline:
                        break
                    rs_ = _by_s.get(s_) or []
                    if not rs_:
                        continue
                    k_ = min(NEW_PROBE_ROWS, len(rs_))
                    step_ = max(1, len(rs_) // k_)
                    sample_ = rs_[::step_][:k_]
                    good_ = 0
                    why_ = ''
                    for r_ in sample_:
                        if time.time() > deadline:
                            why_ = 'deadline'
                            break
                        time.sleep(MIN_GAP)
                        body_, code_ = fetch(r_['u'])
                        _tried += 1
                        if code_ != 200:
                            why_ = 'http%d' % code_
                            break
                        if is_challenge(body_):
                            why_ = 'challenge'
                            break
                        p_ = ld_price(body_, r_['u'], float(r_.get('p') or 0))
                        if p_ is None:
                            why_ = 'no price on the page'
                            break
                        good_ += 1
                    if why_ == 'deadline':
                        # a cut-off is remembered as such, so the next round moves to other
                        # stores instead of starting over on the same one
                        if (_st_new.get(s_) or {}).get('st') != 'ok':
                            _st_new[s_] = {'st': 'no', 'why': 'deadline', 'at': now_iso()}
                        break
                    if not why_ and good_ >= 2:
                        _st_new[s_] = {'st': 'ok', 'n': good_, 'at': now_iso()}
                        LD_DYN.add(s_)
                        _okn += 1
                        print('new store accepted for reading:', s_, '(%d rows tried)' % good_)
                    else:
                        # one clean page is not evidence: a store with a single row stays out
                        _st_new[s_] = {'st': 'no', 'why': why_ or 'too few rows to verify',
                                       'at': now_iso()}
                if _tried:
                    print('new stores probed this round:', _tried, 'pages |', _okn, 'accepted')
        except Exception as e:
            print('new store probe failed:', e)

    try:
        json.dump(cache, open(cache_path, 'w', encoding='utf-8'))
    except Exception:
        pass

    # a row that was read but carried no date at all gets one now: its price is confirmed as
    # of this round, and without a stamp it would keep looking eight days old for ever. Rows
    # that already have a date keep it: v only moves when the price itself moves.
    v_stamped = 0
    v_touched = set()
    for rid in sorted(seen_ok):
        if rid not in rows:
            continue
        fn_, r_ = rows[rid]
        if r_.get('v'):
            continue
        r_['v'] = now_iso()
        v_stamped += 1
        v_touched.add(fn_)
    if v_stamped:
        print('v stamped on', v_stamped, 'rows that had no confirmation date')

    # this round's reads go into the ledger, then the ledger is pruned to the rows the stale
    # question is about: a row whose own price is younger than the mark is already answered by
    # v, so it needs no entry. Written only when the last write is old enough.
    now_dt = datetime.now(timezone.utc)
    today = now_dt.date().isoformat()
    for rid in seen_ok:
        if rid in rows:
            seen_ledger[rid] = today
    _keep = {}
    for rid, day in seen_ledger.items():
        if rid not in rows:
            continue
        a_ = row_age_days(rows[rid][1], now_dt)
        if a_ is not None and a_ <= STALE_MARK_DAYS:
            continue
        _keep[rid] = day
    seen_ledger = _keep
    _prev_at = parse_ts(seen_doc.get('at'))
    _round_reads = len([rid for rid in readmap if rid in rows])
    _due = _prev_at is None or (now_dt - _prev_at).total_seconds() / 60.0 >= SEEN_FLUSH_MIN
    # written whenever this round really read rows, so `at` never lags behind the last read
    seen_written = _prev_at is None or (bool(_round_reads) and _due)
    seen_at_out = seen_doc.get('at') or ''
    if seen_written:
        try:
            json.dump({'at': now_iso(), 'rows': len(seen_ledger), 'reads': _round_reads,
                       'seen': seen_ledger},
                      open(SEEN_PATH, 'w', encoding='utf-8'), ensure_ascii=False,
                      separators=(',', ':'))
            vstate.pop('_seen_pending', None)
            seen_at_out = now_iso()
            print('seen ledger: %d rows written, last read %s (%d rows read this round, previous write %s)'
                  % (len(seen_ledger), seen_at_out, _round_reads, seen_doc.get('at') or 'never'))
        except Exception as e:
            seen_written = False
            print('seen ledger not written:', e)
    else:
        _pend = dict(vstate.get('_seen_pending') or {})
        for rid in seen_ok:
            if rid in rows:
                _pend[rid] = today
        if len(_pend) > 30000:
            _pend = dict(sorted(_pend.items(), key=lambda kv: kv[1])[-30000:])
        vstate['_seen_pending'] = _pend
        print('seen ledger: %d reads held for the next write' % len(_pend))

    # availability: write only the rows whose flag really changed. A store that suddenly
    # reports more than 30% of the pages it was read on as out of stock is a broken reader,
    # not a sold-out shop, so its availability writes are dropped for this round.
    av_checked = collections.Counter()
    av_oos = collections.Counter()
    for rid, a in avmap.items():
        if rid in rows:
            s_ = rows[rid][1].get('s')
            av_checked[s_] += 1
            if a is False:
                av_oos[s_] += 1
    av_blocked = {s_ for s_ in av_checked
                  if av_checked[s_] >= 8 and av_oos[s_] > 0.3 * av_checked[s_]}
    if av_blocked:
        print('availability sanity guard: refusing writes for', sorted(av_blocked),
              dict((s_, '%d/%d oos' % (av_oos[s_], av_checked[s_])) for s_ in sorted(av_blocked)))
    av_changed = 0
    av_touched = set()
    av_cand = vstate.setdefault('_av_cand', {})
    av_cand_new = 0
    for rid_ in [k_ for k_ in av_cand if k_ not in rows]:
        av_cand.pop(rid_, None)
    for rid, a in sorted(avmap.items()):
        if rid not in rows:
            continue
        fn, r = rows[rid]
        if r.get('s') in av_blocked:
            continue
        want = 1 if a else 0
        if want == 0 and r.get('av') != 0 and r.get('s') != 'amazon':
            # out of stock is written only after two clean OutOfStock reads on two different
            # rounds; the first one is kept as unconfirmed in vstate and changes nothing
            if rid not in av_cand:
                av_cand[rid] = now_iso()
                av_cand_new += 1
                continue
            av_cand.pop(rid, None)
        elif want == 1:
            av_cand.pop(rid, None)
        if r.get('av') == want:
            continue
        r['av'] = want
        av_touched.add(fn)
        av_changed += 1
    if avmap:
        print('availability: %d first out-of-stock reads held as unconfirmed, %d waiting'
              % (av_cand_new, len(av_cand)))
        print('availability', av_changed, 'rows changed,',
              dict((s_, '%d/%d oos' % (av_oos[s_], av_checked[s_])) for s_ in sorted(av_checked)))

    # the stacked discount, written the same way as availability: only rows that really
    # changed, never a guessed value, and the main pct is left exactly as it was
    ex_touched = set()
    ex_changed = 0
    for rid, x in sorted(exmap.items()):
        if rid not in rows:
            continue
        fn, r = rows[rid]
        if r.get('extra') == x:
            continue
        r['extra'] = x
        r['exs'] = 1            # ours: a page that stops showing it clears it again
        ex_touched.add(fn)
        ex_changed += 1
    # a page that was read cleanly and no longer states a stacked discount clears the badge we
    # put there ourselves. A value the store's own reader sent is never dropped on our word.
    ex_cleared = 0
    for rid in sorted(exmiss):
        if rid not in rows:
            continue
        fn_, r_ = rows[rid]
        if not r_.get('exs') or 'extra' not in r_:
            continue
        r_.pop('extra', None); r_.pop('exk', None); r_.pop('exs', None)
        ex_touched.add(fn_)
        ex_cleared += 1
    if exmap or ex_cleared:
        print('extra discount:', ex_changed, 'rows set out of', len(exmap), 'pages read',
              '| coupon-based:', len(exkmap), '| cleared:', ex_cleared,
              'of', len(exmiss), 'clean pages with no offer')
    for rid, k_ in sorted(exkmap.items()):
        if rid not in rows or exmap.get(rid) is None:
            continue
        fn_, r_ = rows[rid]
        if r_.get('extra') == exmap[rid] and r_.get('exk') != k_:
            r_['exk'] = k_
            ex_touched.add(fn_)
    # rows that arrive from an upstream reader (jumia) can carry `extra` themselves: keep
    # only a sane whole percentage, and drop anything else instead of trusting it
    for fn_, d_ in chunks.items():
        for r_ in d_:
            if 'extra' not in r_:
                continue
            try:
                ex_ = int(float(str(r_['extra']).strip().replace('%', '').translate(AR_DIGITS)))
            except Exception:
                ex_ = 0
            if 1 <= ex_ <= 90:
                if r_['extra'] != ex_:
                    r_['extra'] = ex_
                    ex_touched.add(fn_)
            else:
                r_.pop('extra', None)
                ex_touched.add(fn_)
            # the cap and the badge wording travel with the number, but only as facts the
            # source gave us: nothing here invents either one
            if 'extraMax' in r_:
                try:
                    mx_ = int(float(str(r_['extraMax']).strip().translate(AR_DIGITS)))
                except Exception:
                    mx_ = None
                if mx_ is None or not (0 < mx_ <= 1000000):
                    r_.pop('extraMax', None)
                    ex_touched.add(fn_)
                elif r_['extraMax'] != mx_:
                    r_['extraMax'] = mx_
                    ex_touched.add(fn_)
            if 'extraSrc' in r_:
                src_ = str(r_.get('extraSrc') or '').strip()[:120]
                if not src_:
                    r_.pop('extraSrc', None)
                    ex_touched.add(fn_)
                elif r_.get('extraSrc') != src_:
                    r_['extraSrc'] = src_
                    ex_touched.add(fn_)

    report = {'at': now_iso(), 'jobs': len(jobs),
              'stats': {k: dict(v) for k, v in stats.items()},
              'changes': changes, 'removed': removals}
    json.dump(report, open('/tmp/laqta_verify.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(json.dumps(report['stats'], ensure_ascii=False))
    json.dump(vstate, open(state_path, 'w', encoding='utf-8'))

    def rebuild_index():
        env2 = dict(os.environ)
        env2['LAQTA_UP'] = CH
        env2['LAQTA_DSC'] = os.path.join(APP, 'dsc')
        try:
            rr = subprocess.run(['node', os.path.join(ROOT, 'tools', 'build_search.js'), '--write'],
                                capture_output=True, text=True, timeout=INDEX_TIMEOUT_S, env=env2)
            print('index rebuild rc=%s %s %s' % (rr.returncode, (rr.stdout or '').strip()[-300:],
                                                (rr.stderr or '').strip()[-300:]))
            if rr.returncode != 0:
                return False
            # the id -> row tree is written here, in the same round, right after rows.bin. A tree
            # built from an older catalogue sends a product link to the wrong row, so this is not
            # a deferral: if it cannot be built on the rows this round wrote, the round fails and
            # nothing is published.
            _acc_ = build_id_tree(env2, man.get('round') or 0)
            if isinstance(_acc_, dict):
                man['acc'] = _acc_
            return _acc_
        except IndexTreeError:
            raise
        except Exception as e:
            print('index rebuild failed:', e)
            return False

    if (not changes and not removals and not av_changed and not incoming_rows
            and not v_stamped and not seen_written and not lv_seeded and not lv_stamped
            and not src_cleared and not promo_files):
        # the round writes nothing, but the product page's small index must exist even on a
        # quiet first round after this shipped, so it is built when it is missing
        if not [f_ for f_ in os.listdir(CH) if f_.startswith('index-lite-') and f_.endswith('.json')]:
            lite_b, lite_k = write_index_lite(chunks, CH)
            print('index-lite built: %d files, %d ids -> %d shards'
                  % (len(lite_b), sum(lite_b.values()), lite_k))
        if vstate.get('_index_pending'):
            left_s = cache['job_t0'] + JOB_BUDGET_MIN * 60 - time.time()
            try:
                _rb = left_s >= INDEX_MIN_LEFT_S and rebuild_index()
            except IndexTreeError as e:
                print('STOP: id tree not built -', e)
                sys.exit(1)
            if _rb:
                vstate.pop('_index_pending', None)
                json.dump(vstate, open(state_path, 'w', encoding='utf-8'))
                json.dump({'at': now_iso(), 'changed': 0, 'removed': 0, 'total': man.get('total'),
                           'index_rebuilt': True},
                          open(os.path.join(APP, 'bump_request.json'), 'w', encoding='utf-8'),
                          ensure_ascii=False)
                print('deferred index rebuilt')
            else:
                print('index still deferred: %ds left in the job' % int(left_s))
        history_round(chunks, promo_fixed_ids)
        print('nothing changed')
        return 0

    ts = now_iso()
    touched = set(src_cleared) | set(promo_files)
    for ch in changes:
        fn, r = rows[ch['id']]
        r['p'] = ch['new']
        o = r.get('o')
        if o and o > r['p']:
            # a real discount never shows as 0%
            r['pct'] = max(1, round((o - r['p']) / o * 100))
        else:
            r.pop('o', None); r.pop('pct', None)
        r['v'] = ts
        touched.add(fn)
    for rid in removals:
        fn, r = rows[rid]
        chunks[fn] = [x for x in chunks[fn] if x['id'] != rid]
        touched.add(fn)

    # every discount must be arithmetic the store itself supports: pct is recomputed from
    # the two prices and never trusted. A row whose "original" price is not above the current
    # one is not a discount at all, and a row whose pct disagrees with its own two prices is
    # corrected. This runs on every rebuild, so a wrong percentage cannot survive a round.
    fixed_pct = 0
    num_rx = re.compile(r'[^0-9.]')

    def _num(v):
        if isinstance(v, bool) or v is None:
            return None
        if isinstance(v, (int, float)):
            return float(v)
        s_ = str(v).strip().translate(AR_DIGITS)
        s_ = num_rx.sub('', s_)
        try:
            return float(s_) if s_ else None
        except Exception:
            return None

    cands = []
    disc_rows = 0
    no_pct = 0
    for fn_, d_ in chunks.items():
        for r_ in d_:
            if 'o' not in r_ and 'pct' not in r_:
                continue          # a plain row: no discount to check, leave it untouched
            o_ = _num(r_.get('o')); p_ = _num(r_.get('p')); pct_ = r_.get('pct')
            if o_ is None or not pct_:
                # nothing here claims a discount: pct:0 on a plain row is not a fake discount
                no_pct += 1
                continue
            disc_rows += 1
            if p_ is None or o_ <= p_ or p_ <= 0:
                cands.append((fn_, r_))
                continue
            want_ = max(1, round((o_ - p_) / o_ * 100))
            if r_.get('pct') != want_:
                r_['pct'] = want_
                fixed_pct += 1
                touched.add(fn_)
    # a pass that wants to strip thousands of discounts is a reader bug wearing a clean-up
    # costume, so it refuses instead of quietly emptying the discount sections
    dropped_disc = 0
    if cands and disc_rows and len(cands) > 0.02 * disc_rows:
        print('discount integrity: refusing to drop', len(cands), 'of', disc_rows,
              'discounted rows, that is a reader problem not bad data')
        cands = []
    for fn_, r_ in cands:
        r_.pop('o', None); r_.pop('pct', None)
        touched.add(fn_)
        dropped_disc += 1
    if fixed_pct or dropped_disc:
        print('discount integrity: fixed pct', fixed_pct, 'dropped fake discounts', dropped_disc,
              'of', disc_rows, 'claims,', no_pct, 'rows carry no pct')

    # a discount above DISC_MAX is not a bargain the app can show: the badge would read as
    # -100% or -97%, which a shopper takes for a bug, so the row leaves the catalogue instead
    # of being displayed. Counted and printed on every round it actually removes something.
    disc_guard_gone = 0
    agg_claim_dropped = 0
    for fn_, d_ in chunks.items():
        keep_ = []
        for r_ in d_:
            pct_ = r_.get('pct')
            if (isinstance(pct_, (int, float)) and not isinstance(pct_, bool) and pct_ > DISC_MAX):
                if from_agg(r_):
                    # an aggregator row keeps its place and its advertised price: only the
                    # discount claim that would render as a broken badge is dropped
                    r_.pop('o', None)
                    r_.pop('pct', None)
                    agg_claim_dropped += 1
                    touched.add(fn_)
                    keep_.append(r_)
                    continue
                disc_guard_gone += 1
                rows.pop(r_.get('id'), None)
                touched.add(fn_)
                continue
            keep_.append(r_)
        if len(keep_) != len(d_):
            chunks[fn_] = keep_
    if disc_guard_gone:
        print('discount guard: removed', disc_guard_gone, 'rows with a discount above',
              '%d%%' % DISC_MAX)
    if agg_claim_dropped:
        print('discount guard: kept', agg_claim_dropped, 'aggregator rows and dropped their',
              'discount claim above %d%%' % DISC_MAX)

    # an Amazon price that could not be confirmed for too long is flagged, not deleted:
    # the flag keeps it out of the discount sections until the trickle reads it again
    uc_n = 0
    uc_now = datetime.now(timezone.utc)
    for fn_, d_ in chunks.items():
        for r_ in d_:
            if str(r_.get('s')) != 'amazon' or is_bank(r_):
                continue
            a_ = row_age_days(r_, uc_now)
            want_uc = 1 if (a_ is None or a_ * 24.0 > AMZ_UNCONFIRMED_H) else 0
            if want_uc and not r_.get('uc'):
                r_['uc'] = 1
                touched.add(fn_)
            elif not want_uc and r_.get('uc'):
                r_.pop('uc', None)
                touched.add(fn_)

    # a row nobody has re-checked for VALID_DAYS is not shown any more: it leaves the search
    # index and the deals feed until a read confirms its link and price again. Only stores this
    # reader can actually open are held to it, because a store it cannot reach would lose every
    # row at once the moment the rule touched it
    nv_now = datetime.now(timezone.utc)
    nv_n = 0
    nv_set = 0
    nv_clear = 0
    nv_checked = 0
    for fn_, d_ in chunks.items():
        for r_ in d_:
            if r_.get('s') not in DIRECT and r_.get('s') not in STALE_DAYS and not STALE_ALL_DAYS:
                continue
            nv_checked += 1
            lv_ = parse_ts(r_.get('last_verified'))
            if lv_ is None:
                # a row nobody has read yet is not old, it is new: leave it where it is until a
                # real read stamps it. Treating "no timestamp" as "stale from day one" took five
                # jumia rows out of search for having never been read, which is not staleness.
                continue
            _vd = STALE_DAYS.get(r_.get('s'), STALE_ALL_DAYS or VALID_DAYS)
            old_ = (nv_now - lv_).total_seconds() > _vd * 86400.0
            if old_:
                nv_n += 1
                if not r_.get('nv'):
                    r_['nv'] = 1
                    nv_set += 1
                    touched.add(fn_)
            elif r_.get('nv'):
                r_.pop('nv', None)
                nv_clear += 1
                touched.add(fn_)
    if nv_set or nv_clear:
        print('validity: %d of %d verifiable rows are past their store\'s check window; %d marked, '
              '%d cleared' % (nv_n, nv_checked, nv_set, nv_clear))
    man['counts']['nv'] = nv_n
    # how much of the catalogue carries a real check time, and what the last incoming files
    # contributed to it: a reader that stops stamping rows shows up here at once
    man['counts']['lv'] = sum(1 for _d in chunks.values() for _r in _d if _r.get('last_verified'))
    man['counts']['incLv'] = incoming_lv
    man['counts']['incDead'] = incoming_dead
    man['counts']['agg'] = sum(1 for _d in chunks.values() for _r in _d if from_agg(_r))
    man['counts']['priceUnverified'] = sum(1 for _d in chunks.values() for _r in _d
                                           if _r.get('price_unverified'))

    # an expired offer is not an offer: any row whose validTo has passed leaves the
    # catalogue on the next rebuild, whatever its type
    expired_gone = 0
    today_local = datetime.now(timezone(timedelta(hours=2))).date()
    for fn_, d_ in chunks.items():
        keep_ = []
        for r_ in d_:
            v_ = parse_day(r_.get('validTo'))
            if v_ is not None and v_ < today_local:
                expired_gone += 1
                touched.add(fn_)
                continue
            keep_.append(r_)
        if len(keep_) != len(d_):
            chunks[fn_] = keep_
    if expired_gone:
        print('offers expired by validTo and removed:', expired_gone)

    # a bank / instalment offer whose end date has passed is not an offer any more: the row
    # leaves the catalogue on the next rebuild instead of sitting in the app as if it still runs
    bank_expired = 0
    today_local = datetime.now(timezone(timedelta(hours=2))).date()
    for fn_, d_ in chunks.items():
        keep_ = []
        for r_ in d_:
            if is_bank(r_):
                e_ = parse_day(r_.get('endsAt'))
                if e_ is not None and e_ < today_local:
                    bank_expired += 1
                    touched.add(fn_)
                    continue
            keep_.append(r_)
        if len(keep_) != len(d_):
            chunks[fn_] = keep_
    if bank_expired:
        print('bank offers expired and removed:', bank_expired)

    # a reader that sends no `of` should not hide a condition the row itself proves
    derived = 0
    for fn_, d_ in chunks.items():
        for r_ in d_:
            # a badge the reader sent is the reader's to keep; one we derived is ours to refresh,
            # so a changed extra percent never leaves yesterday's badge on the card
            if is_bank(r_) or (r_.get('of') and not r_.get('ofd')):
                continue
            of_ = clean_of(derive_of(r_))
            if of_:
                if r_.get('of') != of_:
                    r_['of'] = of_
                    r_['ofd'] = 1
                    derived += 1
                    touched.add(fn_)
            elif r_.get('ofd'):
                r_.pop('of', None)
                r_.pop('ofd', None)
                derived += 1
                touched.add(fn_)
    # the audience field rides the same pass: set it where the row proves it, drop it where
    # the proof is gone, and leave untouched files alone so a quiet round writes nothing
    aud_changed = 0
    for fn_, d_ in chunks.items():
        for r_ in d_:
            a_ = aud_of(r_)
            if a_:
                if r_.get('aud') != a_:
                    r_['aud'] = a_
                    aud_changed += 1
                    touched.add(fn_)
            elif r_.get('aud'):
                r_.pop('aud', None)
                aud_changed += 1
                touched.add(fn_)
    if aud_changed:
        print('audience field set or cleared:', aud_changed)
    # the clothing exclusion rides the same pass: a row the studio must keep out of the clothing
    # section and the outfit pool carries clx=1, and loses it if its title stops qualifying
    clx_changed = 0
    for fn_, d_ in chunks.items():
        for r_ in d_:
            if clx_of(r_):
                if not r_.get('clx'):
                    r_['clx'] = 1
                    clx_changed += 1
                    touched.add(fn_)
            elif r_.get('clx'):
                r_.pop('clx', None)
                clx_changed += 1
                touched.add(fn_)
    if clx_changed:
        print('clothing exclusion set or cleared:', clx_changed)
    man['counts']['clx'] = sum(1 for _d in chunks.values() for _r in _d if _r.get('clx'))
    if derived:
        print('offer badges derived from the row data:', derived)
    # the commission link rides the same pass: set from the sku map, dropped when the sku is
    # gone from it, so the file stays the only place a link is edited
    aff_rows, aff_miss = apply_aff(chunks, touched)
    if aff_rows or aff_miss:
        print('affiliate links: %d rows carry one, %d skus in the map match no row'
              % (aff_rows, aff_miss))
    man['counts']['affRows'] = aff_rows

    touched |= av_touched
    touched |= ex_touched
    touched |= v_touched
    touched |= lv_touched
    touched |= incoming_files
    touched |= stray_files
    touched |= dupe_files
    for fn in touched:
        jsonbr.dump(os.path.join(CH, fn), chunks[fn])
    # the small id -> shard files the product page reads, rebuilt with the shards they describe
    lite_b, lite_k = write_index_lite(chunks, CH)
    man['counts']['lite'] = {'ids': sum(lite_b.values()), 'shards': lite_k, 'buckets': lite_b}
    print('index-lite: %d files, %d ids -> %d shards'
          % (len(lite_b), sum(lite_b.values()), lite_k))
    history_round(chunks, promo_fixed_ids)

    # manifest + idx, recounted from the chunk files
    cat = collections.Counter(); store = collections.Counter(); plain = 0
    catDisc = collections.Counter()
    plainStore = collections.Counter(); bandAll = collections.Counter()
    # the thresholds the app's «خصم ٣٥٪ وأكتر» / «خصم ٥٠٪ وأكتر» sections ask for, counted
    # here so the numbers exist without loading a single shard
    pctB = {35: collections.Counter(), 50: collections.Counter(), 70: collections.Counter()}
    bandStore = collections.defaultdict(collections.Counter); catStore = collections.defaultdict(collections.Counter)
    catStoreDisc = collections.defaultdict(collections.Counter)
    total = 0; idx = {}
    stale7 = 0; stale14 = 0; no_ts = 0; now_utc = datetime.now(timezone.utc)
    amz_touched = set(); amz_age = collections.Counter(); amz_stale = 0
    v_age = collections.Counter()
    extra_n = 0; extraStore = collections.Counter()
    extra_offers = 0
    extra_with_disc = 0
    bank_n = 0; bankStore = collections.Counter()
    uc_n = 0
    for c in man['chunks']:
        d = chunks[c['f']]
        c['n'] = len(d)
        idx[c['f']] = [r['id'] for r in d]
        for r in d:
            total += 1
            s = r.get('s'); cc = r.get('c')
            cat[cc] += 1; store[s] += 1; catStore[s][cc] += 1
            if is_bank(r):
                # a bank offer has no price to age, so it gets no «آخر تأكيد» mark, never
                # reaches a discount band and is counted on its own line instead
                bank_n += 1; bankStore[s] += 1
                plain += 1; plainStore[s] += 1
                continue
            if r.get('uc'):
                # flagged for the operator, but counted like any other row: the catalogue's own
                # stale rule (7 days) is what keeps an old price out of the lists, and a flag
                # that also removed the row from the counters made Amazon's numbers disagree
                # with Amazon's own rows in the same build
                uc_n += 1
            age = row_age_days_seen(r, seen_ledger, now_utc)
            if age is None:
                no_ts += 1
                v_age['noDate'] += 1
                age = NO_TS_AGE_DAYS
            elif age < 1:
                v_age['lt1d'] += 1
            elif age < 3:
                v_age['d1to3'] += 1
            elif age < 7:
                v_age['d3to7'] += 1
            else:
                v_age['gt7d'] += 1
            if age >= STALE_MARK_DAYS + 1:
                stale7 += 1
            if s == 'amazon':
                # amazon answers the runner's IP with a robot page, so these prices age without
                # a new read. Each row carries its own age in days and a flag once it passes the
                # 7-day mark, so the app can label an old price instead of showing it as fresh.
                sa_ = int(age)
                st_ = 1 if age > STALE_MARK_DAYS else None
                if r.get('sa') != sa_ or r.get('st') != st_:
                    r['sa'] = sa_
                    if st_:
                        r['st'] = 1
                    else:
                        r.pop('st', None)
                    amz_touched.add(c['f'])
                if st_:
                    amz_stale += 1
                    amz_age['stale'] += 1
                elif age < 1:
                    amz_age['lt1d'] += 1
                elif age < 3:
                    amz_age['d1to3'] += 1
                else:
                    amz_age['d3to7'] += 1
            listed = age <= STALE_LIST_DAYS
            if not listed:
                stale14 += 1     # out of the offer lists and the search index, kept in the catalog
            if r.get('extra'):
                extra_n += 1; extraStore[s] += 1
                if listed:
                    # the «بخصم إضافي» section shows every row that carries the badge and
                    # can still be shown, with or without a basic discount: the extra badge
                    # is its own offer, and a row without an old price simply has no pct
                    extra_offers += 1
                    if (r.get('pct') or 0) > 0:
                        extra_with_disc += 1
            pct = r.get('pct') or 0
            if pct <= 0 or not listed:
                # a row we can no longer vouch for is not an offer: it counts as a plain
                # price so that total - plain always equals the number of live offers
                plain += 1; plainStore[s] += 1
            else:
                b = 'b1' if pct < 25 else 'b2' if pct < 50 else 'b3' if pct < 75 else 'b4'
                bandAll[b] += 1; bandStore[s][b] += 1
                catDisc[cc] += 1; catStoreDisc[s][cc] += 1
                for _t in (35, 50, 70):
                    if pct >= _t:
                        pctB[_t][s] += 1
    if amz_touched:
        # the chunk files were written before the counters ran, so the rows that just got their
        # age stamped are written once more here; only amazon chunks ever land in this set
        for fn in sorted(amz_touched):
            jsonbr.dump(os.path.join(CH, fn), chunks[fn])
        print('amazon rows stamped with price age:', len(amz_touched), 'chunk files')
    man['total'] = total
    # the app shows this string as Cairo time; the runner is UTC, so build it from UTC+2
    man['updated'] = datetime.now(timezone(timedelta(hours=2))).strftime('%Y-%m-%dT%H:%M+02:00')
    man['counts']['cat'] = dict(cat); man['counts']['store'] = dict(store)
    # the store list the app builds its filter from must be the stores the shards actually hold:
    # a list written once leaves every store added later invisible in the filter
    known = {x['id']: x for x in (man.get('stores') or []) if isinstance(x, dict) and x.get('id')}
    added = {
             'achill': ('Achilles', 'https://achilleseg.com', '#b91c1c'),
             'amirak': ('Amira Khairy', 'https://amirakhairy.com', '#7e22ce'),
             'demose': ('Demos EG', 'https://demos-eg.com', '#0369a1'),
             'dreami': ('Dreamin Egypt', 'https://dreaminegypt.com', '#155e75'),
             'hedomb': ('Hedom Banat', 'https://hedombanat.com', '#9d174d'),
             'hijabh': ('Hijab House EG', 'https://hijabhouse-eg.com', '#065f46'),
             'rgbmer': ('RGB Merch', 'https://rgb-merch.com', '#4338ca'),
             'joloud': ('Joloud', 'https://joloud.com', '#b45309'),
             'kashan': ('Kashan', 'https://kashanstore.com', '#15803d'),
             'khatou': ('Khatoun', 'https://khatoun.net', '#be123c'),
             'ladida': ('Ladida Boutique', 'https://ladida-boutique.com', '#a21caf'),
             'lechar': ('Le Charpe', 'https://lecharpe.net', '#0e7490'),
             'levoil': ('Le Voile', 'https://levoilestores.com', '#7c3aed'),
             'desiba': ('Desi Bazar Agro', 'https://desibazaragro.com', '#b91c1c'),
             'avocad': ('Avocado Fresh', 'https://avocado-fresh.com', '#7e22ce'),
             'mrmeat': ('Mr Meaty EG', 'https://mrmeatyeg.com', '#0369a1'),
             'alyfar': ('Aly Farms', 'https://alyfarms.com', '#155e75'),
             'oufmar': ('Ouf Market', 'https://oufmarket.com', '#9d174d'),
             'farmho': ('Farmhouse EG', 'https://farmhouseeg.com', '#065f46'),
             'neatme': ('Neat Meat', 'https://neatmeat.net', '#4338ca'),
             'egbook': ('EG Book Fair', 'https://egbookfair.com', '#b45309'),
             'bookbu': ('BookBuzz', 'https://bookbuzz.store', '#b91c1c'),
             'brainy': ('Brainy Bookstore', 'https://brainy-bookstore.com', '#7e22ce'),
             'readto': ('Read to Lead', 'https://readtolead.store', '#0369a1'),
             'booksp': ('Book Spot Online', 'https://bookspotonline.com', '#155e75'),
             'biblio': ('Bibliothek EG', 'https://bibliothek-eg.com', '#9d174d'),
             'azzaka': ('Azzakafrawy', 'https://azzakafrawy.com', '#b91c1c'),
             'itswav': ('Itswaves', 'https://itswaves.com', '#7e22ce'),
             'kamzi': ('Kamzi', 'https://kamzi.store', '#0369a1'),
             'lakkid': ('Lakkids', 'https://lakkids.com', '#155e75'),
             'lilacs': ('Lilacswear', 'https://lilacswear.com', '#9d174d'),
             'chiffo': ('Chiffon0Store', 'https://chiffon0store.com', '#065f46'),
             'asshop': ('As Shopping Eg', 'https://as-shopping-eg.com', '#4338ca'),
             'blacks': ('Blackswaneg', 'https://blackswaneg.com', '#b45309'),
             'hermod': ('Hermodestwear', 'https://hermodestwear.net', '#15803d'),
             'beyond': ('Beyondegy', 'https://beyondegy.net', '#be123c'),
             'brandg': ('Brandegy', 'https://brandegy.net', '#a21caf'),
             'goodli': ('Goodlifecoeg', 'https://goodlifecoeg.com', '#0e7490'),
             'hebako': ('Hebakonsouahk', 'https://hebakonsouahk.com', '#7c3aed'),
             'hindam': ('Hindamieg', 'https://hindamieg.com', '#9a1d1d'),
             'banana': ('Bananaswear', 'https://bananaswear.com', '#1d9a42'),
             'alivec': ('Alive Creations', 'https://alive-creations.com', '#661d9a'),
             'ayouof': ('Ayouofficial', 'https://ayouofficial.com', '#b91c1c'),
             'inescl': ('Inesclothingeg', 'https://inesclothingeg.com', '#7e22ce'),
             'judeof': ('Judeofficial', 'https://judeofficial.com', '#0369a1'),
             'kultur': ('Kultureeg', 'https://kultureeg.com', '#155e75'),
             'hadyae': ('Hadya Eg', 'https://hadya-eg.com', '#9d174d'),
             'anjasp': ('Anjasportswear', 'https://anjasportswear.com', '#065f46'),
             'bynusa': ('Bynusayba', 'https://bynusayba.com', '#4338ca'),
             'heysho': ('Heyshoes', 'https://heyshoes.store', '#b45309'),
             'hicall': ('Hicallista', 'https://hicallista.com', '#15803d'),
             'laplay': ('Laplayacloset', 'https://laplayacloset.com', '#be123c'),
             'ivyout': ('Ivyoutfits', 'https://ivyoutfits.com', '#a21caf'),
             'houseo': ('Houseofasma', 'https://houseofasma.com', '#0e7490'),
             'bydina': ('Bydinaheiba', 'https://bydinaheiba.com', '#7c3aed'),
             'alcami': ('Alcamileonstudio', 'https://alcamileonstudio.com', '#9a1d1d'),
             'boujee': ('Boujeelane Eg', 'https://boujeelane-eg.com', '#1d9a42'),
             'klouds': ('Kloudsegy', 'https://kloudsegy.com', '#661d9a'),
             'anjumd': ('Anjumdesigns', 'https://anjumdesigns.com', '#b91c1c'),
             'babydo': ('Babydolleg', 'https://babydolleg.com', '#7e22ce'),
             'bazets': ('Bazets', 'https://bazets.com', '#0369a1'),
             'amelie': ('Amelie Eg', 'https://amelie-eg.com', '#155e75'),
             'cielod': ('Cielodenim', 'https://cielodenim.com', '#9d174d'),
             'juzure': ('Juzureg', 'https://juzureg.com', '#065f46'),
             'abayan': ('Abayanoir', 'https://abayanoir.com', '#4338ca'),
             'abayat': ('Abayatelkhaleej', 'https://abayatelkhaleej.com', '#b45309'),
             'abdelr': ('Abdelrazekgroup', 'https://abdelrazekgroup.com', '#15803d'),
             'allest': ('Allesthebrand', 'https://allesthebrand.com', '#be123c'),
             'beachi': ('Beachillswim', 'https://beachillswim.com', '#a21caf'),
             'bebasi': ('Bebasics Eg', 'https://bebasics-eg.com', '#0e7490'),
             'benati': ('Benativeofficial', 'https://benativeofficial.com', '#7c3aed'),
             'beyoue': ('Beyouegy', 'https://beyouegy.com', '#9a1d1d'),
             'bigloo': ('Biglook Eg', 'https://biglook-eg.com', '#1d9a42'),
             'byyasm': ('Byyasmenwagdy', 'https://byyasmenwagdy.com', '#661d9a'),
             'candyf': ('Candy Fabric', 'https://candy-fabric.com', '#b91c1c'),
             'gonila': ('Gonilaa', 'https://gonilaa.com', '#7e22ce'),
             'harbaa': ('Harbaa', 'https://harbaa.com', '#0369a1'),
             'humani': ('Humanitycode', 'https://humanitycode.shop', '#155e75'),
             'knocko': ('Knockout Eg', 'https://knockout-eg.com', '#9d174d'),
             'latenu': ('Latenuom', 'https://latenuom.com', '#065f46'),
             'leylah': ('Leylahijabboutique', 'https://leylahijabboutique.com', '#4338ca'),
             'lgndeg': ('Lgndeg', 'https://lgndeg.com', '#b45309'),
             'amiciw': ('Amiciwear', 'https://amiciwear.com', '#15803d'),
             'amsoci': ('Amsocietyy', 'https://amsocietyy.com', '#be123c'),
             'ajebou': ('Ajeboutiques', 'https://ajeboutiques.com', '#a21caf'),
             'a3jean': ('A3Jeans', 'https://a3jeans.com', '#0e7490'),
             'bliswe': ('Bliswear', 'https://bliswear.com', '#7c3aed'),
             'juwaye': ('Juwayeryatale', 'https://juwayeryatale.com', '#9a1d1d'),
             'bhippi': ('Bhippie', 'https://bhippie.com', '#1d9a42'),
             'cairob': ('Cairo Boutique', 'https://cairo-boutique.com', '#661d9a'),
             'avelle': ('Avelleclo', 'https://avelleclo.com', '#b91c1c'),
             'bardis': ('Bardiswear', 'https://bardiswear.com', '#7e22ce'),
             'iwearp': ('Iwearpocket', 'https://iwearpocket.com', '#0369a1'),
             'babyco': ('Babycoeg', 'https://babycoeg.com', '#155e75'),
             'humane': ('Humanegypt', 'https://humanegypt.com', '#9d174d'),
             'blacki': ('Blackieclub', 'https://blackieclub.com', '#065f46'),
             'gymara': ('Gymara Eg', 'https://gymara-eg.com', '#4338ca'),
             'kanzae': ('Kanzaeg', 'https://kanzaeg.com', '#b45309'),
             'anippe': ('Anippeofficial', 'https://anippeofficial.com', '#15803d'),
             'blushy': ('Blushy Egy', 'https://blushy-egy.com', '#be123c'),
             'aliafa': ('Alia Fashion', 'https://alia-fashion.com', '#a21caf'),
             'kamzid': ('Kamzi Denim', 'https://kamzi-denim.com', '#0e7490'),
             'aurora': ('Aurorababyworld', 'https://aurorababyworld.com', '#7c3aed'),
             'a3stud': ('A3Studio', 'https://a3studio.shop', '#9a1d1d'),
             'k44': ('K44', 'https://k44.store', '#1d9a42'),
             'lillyw': ('Lillywear', 'https://lillywear.store', '#661d9a'),
             'leilfa': ('Leilfashion', 'https://leilfashion.net', '#b91c1c'),
             'capsul': ('Capsuled', 'https://capsuled.store', '#7e22ce'),
             'havana': ('Havanasocks', 'https://havanasocks.net', '#0369a1'),
             'circus': ('Circuseg', 'https://circuseg.com', '#155e75'),
             'bcstor': ('Bcstore Eg', 'https://bcstore-eg.com', '#9d174d'),
             'maliah': ('Maliah', 'https://maliah.shop', '#b91c1c'),
             '7ebrof': ('7ebro', 'https://7ebrofficial.com', '#7e22ce'),
             'massar': ('Massar', 'https://massaricb.com', '#0369a1'),
             'azalya': ('Azalya', 'https://azalya.net', '#155e75'),
             'elbara': ('El Baraa', 'https://elbaraa-eg.com', '#9d174d'),
             'impact': ('Impact EG', 'https://impact-eg.net', '#065f46'),
             'madyos': ('Madyos', 'https://madyos.com', '#4338ca'),
             'greenf': ('Green Fashion', 'https://greenfashion-stores.com', '#b45309'),
             'emanst': ('Eman Store', 'https://emanstore-eg.com', '#15803d'),
             'edgesp': ('Edge Sportswear', 'https://edgesportswear.shop', '#be123c'),
             'fashon': ('Fashonista EG', 'https://fashonistaeg.com', '#a21caf'),
             'cleopa': ('Cleopatra Valley', 'https://cleopatravalley.com', '#0e7490'),
             '3bstor': ('3B Store', 'https://3bstore0.com', '#7c3aed'),
             'aurafi': ('Aura Fit EG', 'https://aurafiteg.com', '#9a1d1d'),
             'laviee': ('Lavie Egypt', 'https://lavie-egy.com', '#1d9a42'),
             'anacou': ('Ana Couture', 'https://ana-couture.com', '#661d9a'),
             'damaa': ('Damaa', 'https://damaa.shop', '#b91c1c'),
             'genova': ('Genova EG', 'https://genova-eg.store', '#7e22ce'),
             'laylat': ('Laylatun', 'https://laylatun.com', '#0369a1'),
             'bygeha': ('By Gehad', 'https://bygehad.com', '#155e75'),
             'elegan': ('Elegance Zora', 'https://elegancezora.com', '#9d174d'),
             'dibajg': ('Dibaj Gallery', 'https://dibaj-gallery.com', '#065f46'),
             'lavint': ('Lavinty Bags', 'https://lavinty-bags.com', '#4338ca'),
             'lavore': ('Lavorell', 'https://lavorell.com', '#b45309'),
             'righth': ('Right Hijab', 'https://righthijab.com', '#15803d'),
             'lelamf': ('Lelam Fashion', 'https://lelamfashion.com', '#be123c'),
             'layana': ('Layana Abaya', 'https://layanabaya.shop', '#a21caf'),
             'kleeda': ('Kleeda', 'https://kleeda.com', '#0e7490'),
             'ronagh': ('Ronag Hijab', 'https://ronag-hijab.com', '#7c3aed'),
             'byamee': ('By Ameera', 'https://by-ameera.com', '#9a1d1d'),
             'amyfas': ('Amy Fashion', 'https://amy-fashion.com', '#1d9a42'),
             'aslaal': ('Aslaal', 'https://aslaal.com', '#661d9a'),
             '121bra': ('121brand', 'https://121brand.net', '#9a1d1d'),
             'a2zwom': ('A2Z Women', 'https://a2z-women.com', '#1d9a42'),
             'a97': ('A97', 'https://a97.store', '#661d9a'),
             'abohei': ('ابو هيبة للجلابية', 'https://aboheiba.com', '#9a8b1d'),
             'activ': ('Activ', 'https://activ.eg', '#1d859a'),
             'activj': ('Activ Jel', 'https://activjel.com', '#9a1d61'),
             'adidas': ('أديداس', 'https://www.adidas.com.eg', '#0f172a'),
             'alamki': ('Alamki', 'https://alamki.com', '#3c9a1d'),
             'alenza': ('Alenza Night Wear', 'https://alenzanightwear.com', '#231d9a'),
             'alfagr': ('Al Fagr Fg', 'https://alfagrfg.com', '#9a471d'),
             'allbas': ('All Basic Store', 'https://allbasicstores.com', '#1d9a6c'),
             'almara': ('Marmar', 'https://almaramr.store', '#901d9a'),
             'alsharif': ('الشريف بيوتي', 'https://alsharifbeaute.com', '#0d9488'),
             'amours': ('Amour', 'https://amour-shop.com', '#809a1d'),
             'amzsue': ('Amzsue', 'https://amzsue.com', '#1d5c9a'),
             'andia': ('أنديامو', 'https://andiamofashion.com', '#0f766e'),
             'anu': ('ANUBIX EGYPT', 'https://anubix.store', '#1d9a28'),
             'applek': ('Apple Kids', 'https://applekidz.com', '#4c1d9a'),
             'arafas': ('Arafa Store', 'https://arafastores.com', '#9a711d'),
             'ariika': ('أرِيكا', 'https://ariika.com', '#b45309'),
             'arizon': ('Arizona-eg', 'https://arizonabyroane.com', '#1d9a95'),
             'arrowf': ('Arrow', 'https://arrowfitwear.com', '#9a1d7b'),
             'arwafa': ('Arwa Fashion', 'https://arwafashion.store', '#569a1d'),
             'ase': ('Aseel', 'https://aseelegy.com', '#1d329a'),
             'asmyn': ('ASMYN', 'https://asmyn.store', '#9a2d1d'),
             'asyast': ('Asya Store', 'https://asyastore-eg.com', '#1d9a52'),
             'ath': ('Athletxwear', 'https://athletxwear.com', '#761d9a'),
             'atumsa': ('Atumsa', 'https://atumsa.com', '#9a9a1d'),
             'ave': ('Ave', 'https://avenue88.store', '#1d759a'),
             'azadou': ('AZADOURA', 'https://azadoura.com', '#9a1d51'),
             'azeezd': ('Azeez', 'https://azeez-designs.com', '#2d9a1d'),
             'azuleg': ('AZUL', 'https://azul-eg.com', '#331d9a'),
             'bahgat': ('Bahgat Watches', 'https://bahgatstore.com', '#9a571d'),
             'balein': ('Baleine', 'https://baleine-eg.com', '#1d9a7c'),
             'baseth': ('BASE', 'https://basethebrand.com', '#9a1d95'),
             'basire': ('Basire Egypt', 'https://basire-eg.com', '#709a1d'),
             'bastet': ('BASTET', 'https://basteteg.com', '#1d4c9a'),
             'bazaar': ('Bazaar Gad', 'https://bazaar-gad.com', '#9a1d27'),
             'beindi': ('BE-INDIE', 'https://be-indie.com', '#1d9a38'),
             'bellad': ('Bella Donna', 'https://belladonnashop.net', '#5c1d9a'),
             'blacke': ('Black Edition', 'https://blackeditionshop.com', '#9a811d'),
             'blanck': ('Blancka', 'https://blanckaeg.com', '#1d8f9a'),
             'blancn': ('Blancn', 'https://blancnoir-eg.com', '#9a1d6b'),
             'blanka': ('Blanka', 'https://blankaeg.com', '#469a1d'),
             'blanks': ('blanks', 'https://blanksandco.com', '#1d229a'),
             'bloomc': ('Bloomstore', 'https://bloom-c.com', '#9a3d1d'),
             'bluets': ('Blue t-shirt', 'https://bluet-shirt.com', '#1d9a62'),
             'bohoby': ('Boho', 'https://bohobydina.com', '#861d9a'),
             'bokaah': ('Bokaah Home', 'https://bokaahhome.com', '#8a9a1d'),
             'bongok': ('BongoKids', 'https://bongo-kids.com', '#1d659a'),
             'bosteg': ('BOST', 'https://bosteg.com', '#9a1d41'),
             'brande': ('BranDeck Egypt', 'https://brandeckegypt.com', '#1d9a1e'),
             'briosh': ('brioshoes', 'https://brioshoes.com', '#431d9a'),
             'caesar': ('CAESAR CHAMPIONS WEAR', 'https://caesareg.com', '#9a671d'),
             'carina': ('Carina', 'https://carina.eg', '#1d9a8b'),
             'carrefour': ('كارفور', 'https://www.carrefouregypt.com', '#004e9e'),
             'catch': ('Catch EG', 'https://catcheg.com', '#ea580c'),
             'catche': ('Men’s Fashion Store', 'https://catch-eg.com', '#609a1d'),
             'ceylan': ('Ceylan', 'https://ceylan-store.com', '#1d3c9a'),
             'cherry': ('cherryshop2025', 'https://cherryshop2025.com', '#9a231d'),
             'chilli': ('Chilli Wear', 'https://chilliwear-eg.com', '#1d9a48'),
             'cizaro': ('Cizaro', 'https://cizaro.net', '#6c1d9a'),
             'clara': ('كلارا', 'https://claraeg.com', '#be123c'),
             'clothe': ('Clother', 'https://clother-wear.com', '#1d7f9a'),
             'clovew': ('Clove Hitch', 'https://clovewear.com', '#9a1d5b'),
             'cobran': ('CO Brand', 'https://cobrandeg.com', '#369a1d'),
             'cocobe': ('COCOBELLE', 'https://cocobelleofficial.com', '#291d9a'),
             'colour': ('Colour', 'https://colourcapsules.com', '#9a4d1d'),
             'ecadra': ('إيكادرا', 'https://ecadra.com', '#7c3aed'),
             'fathyibrahim': ('فتحي إبراهيم', 'https://fathyibrahim.com', '#8b1e3f'),
             'fresh': ('فريش إلكتريك', 'https://fresh.com.eg', '#059669'),
             'glo': ('Glory Store', 'https://glorystoore.com', '#961d9a'),
             'gogooc': ('GoGoo Collection', 'https://gogoocollection.com', '#7a9a1d'),
             'golden': ('GoldenManHouse', 'https://goldenmanhouse.com', '#1d559a'),
             'gorill': ('GorillaOutfit', 'https://gorillaoutfit.com', '#9a1d31'),
             'goudy': ('متجر جودي', 'https://goudy.store', '#1d9a2e'),
             'greats': ('Great Skirt', 'https://great-skirt.com', '#531d9a'),
             'gumus': ('Winter 2027 Collection', 'https://gumus.eg', '#9a771d'),
             'hanzeg': ('Hanz', 'https://hanzeg.com', '#1d999a'),
             'havvad': ('Havva Dose', 'https://havvadose.com', '#9a1d75'),
             'hebaha': ('HEBA HAZEM', 'https://hebahazemdesigns.com', '#509a1d'),
             'herbwa': ('Herb Wave', 'https://herbwave.net', '#1d2c9a'),
             'hippoc': ('Hippochi', 'https://hippochi.com', '#9a331d'),
             'hydros': ('hydroswimwear', 'https://hydroswimwear.com', '#1d9a58'),
             'iceclu': ('Ice Club', 'https://iceclub-eg.com', '#7c1d9a'),
             'ilsart': ('ILSARTO', 'https://ilsarto.shop', '#949a1d'),
             'imzaeg': ('imza', 'https://imzaeg.com', '#1d6f9a'),
             'intersport': ('إنترسبورت', 'https://www.intersport.com.eg', '#0f4c81'),
             'inyourshoe': ('In Your Shoe', 'https://inyourshoe.com', '#1e3a8a'),
             'ivacci': ('ivacci', 'https://ivaccionline.com', '#9a1d4b'),
             'izarfo': ('IZAR', 'https://izarfootwear.com', '#269a1d'),
             'jakame': ('JAKAMEN Egypt', 'https://jakameneg.com', '#391d9a'),
             'jamila': ('Jamila Designz', 'https://jamilaofficial.com', '#9a5d1d'),
             'jasmin': ('Jasmine', 'https://jasmine-eg.com', '#1d9a82'),
             'jayaeg': ('Jaya', 'https://jaya-eg.com', '#9a1d8e'),
             'jeansf': ('Jeans Fakto', 'https://jeansfakto.com', '#6a9a1d'),
             'jeanza': ('Jeanza EG', 'https://jeanza-eg.com', '#1d469a'),
             'jenode': ('Jeno Designs', 'https://jenodesignseg.com', '#9a1d21'),
             'jimmyk': ('Jimmy Key', 'https://jimmykey.com.eg', '#1d9a3e'),
             'jomoho': ('Jomo', 'https://jomohomewear.com', '#631d9a'),
             'joryko': ('JORYKO', 'https://joryko.com', '#9a871d'),
             'juveni': ('Blanks', 'https://juvenileblanks.com', '#1d899a'),
             'jwanas': ('Jwana', 'https://jwanastore.com', '#9a1d65'),
             'dockland': ('Dockland', 'https://ar.dockland.com.eg', '#1d5f9a'),
             'jws': ('Jws', 'https://jwshops.com', '#409a1d'),
             'kafwea': ('KAF WEAR', 'https://kafwear.com', '#1f1d9a'),
             'kaiaeg': ('Homepage', 'https://kaiaeg.com', '#9a431d'),
             'kaicol': ('KAI Collections', 'https://kaicollections.com', '#1d9a68'),
             'kaveeg': ('KAVE', 'https://kave-eg.com', '#8c1d9a'),
             'kaz': ('KAZARY', 'https://kazary.net', '#849a1d'),
             'kendas': ('Kenda Shop', 'https://kendashopeg.com', '#1d5f9a'),
             'kenzz': ('كنز', 'https://kenzz.com', '#0f766e'),
             'khanal': ('khan el hala', 'https://khanalhala.com', '#9a1d3b'),
             'khyoot': ('خيوط مصرية', 'https://khyootmasrya.com', '#1d9a24'),
             'kiddyc': ('Kiddy Cuddle', 'https://kiddycuddle.com', '#491d9a'),
             'kijhak': ('KijhaKollective', 'https://kijhakollective.com', '#9a6d1d'),
             'kimona': ('Kimonat', 'https://kimonat.com', '#1d9a92'),
             'kismet': ('Kismet-eg', 'https://kismet-eg.com', '#9a1d7e'),
             'kiswae': ('Kiswa', 'https://kiswa-eg.com', '#5a9a1d'),
             'kixfoo': ('Kixfoo', 'https://kixfoot.com', '#1d369a'),
             'koikid': ('KOI Kids', 'https://koikidswear.com', '#9a2a1d'),
             'kojaae': ('Kojaa', 'https://kojaaeg.com', '#1d9a4e'),
             'lastme': ('Lastme', 'https://lastmenswear.com', '#721d9a'),
             'latige': ('Latige.eg', 'https://latige.net', '#9a971d'),
             'latooy': ('LATOOYA', 'https://latooya.com', '#1d799a'),
             'laview': ('La Vie', 'https://laviewedding.shop', '#9a1d55'),
             'lavito': ('Lavito', 'https://lavitoscarf.com', '#309a1d'),
             'leazus': ('Leazus', 'https://leazus.com', '#2f1d9a'),
             'leilac': ('Leilacss', 'https://leilacss.com', '#9a531d'),
             'lelust': ('lelu store', 'https://lelu-store.com', '#1d9a78'),
             'leonwe': ('LÉON WEAR', 'https://leon-wear.com', '#9a1d98'),
             'liekra': ('LiekraFit Egypt', 'https://liekrafit.com', '#749a1d'),
             'lif': ('Life Stylish', 'https://lifestylisheg.com', '#1d4f9a'),
             'lilaeg': ('LILA', 'https://lilaeg.com', '#9a1d2b'),
             'lit': ('Little Toes Egypt', 'https://littletoeseg.com', '#1d9a34'),
             'lixyeg': ('Lixy Egypt', 'https://lixy-eg.com', '#591d9a'),
             'mazaya': ('مزايا', 'https://mazaya.eg', '#be185d'),
             'o2morny': ('أو تو مورني', 'https://www.o2morny.com', '#c2185b'),
             'ofive': ('O\'five', 'https://ofiveegypt.com', '#0ea5e9'),
             'puma': ('بوما', 'https://eg.puma.com', '#111827'),
             'raneen': ('رنين', 'https://www.raneen.com/ar', '#7c3aed'),
             'spinneys': ('سبينس', 'https://www.spinneys.com', '#0a6b3d'),
             'townteam': ('تاون تيم', 'https://townteam.com', '#1e293b'),
             'wayupsports': ('WayUp Sports', 'https://wayupsports.com', '#0b7285')}
    stores_out = []
    for s_ in sorted(store):
        m_ = dict(known.get(s_) or {})
        if not m_:
            nm, u_, col = added.get(s_, (s_, '', '#334155'))
            m_ = {'id': s_, 'n': nm, 'sn': nm, 'u': u_, 'c': col}
        m_['id'] = s_
        m_['count'] = store[s_]
        stores_out.append(m_)
    man['stores'] = stores_out
    print('store list', len(stores_out), 'stores | counts', len(store), 'stores')
    man['counts']['catDisc'] = dict(catDisc)
    # an offer is by definition part of its category: catDisc[c] > cat[c] can only mean the
    # two counters were built from different row sets, so the build says so out loud instead
    # of shipping a manifest whose numbers contradict each other
    _bad = {k: (cat[k], catDisc[k]) for k in catDisc if catDisc[k] > cat.get(k, 0)}
    if _bad:
        print('COUNTER MISMATCH catDisc > cat:', _bad)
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
    man['counts']['pctBands'] = {
        str(_t): {'total': sum(pctB[_t].values()), 'store': dict(pctB[_t])}
        for _t in (35, 50, 70)}
    print('pct bands', dict((t_, sum(pctB[t_].values())) for t_ in (35, 50, 70)))
    man['counts']['extra'] = {'total': extra_n, 'offers': extra_offers,
                              'withDiscount': extra_with_disc, 'store': dict(extraStore)}
    print('extra field', extra_n, 'rows,', extra_offers, 'in the extra section,',
          extra_with_disc, 'of them with a basic discount', dict(extraStore))
    man['counts']['bank'] = {'total': bank_n, 'store': dict(bankStore), 'expiredRemoved': bank_expired}
    print('bank offers', bank_n, dict(bankStore), 'expired removed', bank_expired)
    man['counts']['unconfirmed'] = uc_n
    print('unconfirmed prices (kept in the catalogue, out of the discount sections):', uc_n)
    man['counts']['vAge'] = dict(v_age)
    man['counts']['seenRecent'] = len([rid for rid in readmap if rid in rows])
    man['counts']['seenRows'] = len(seen_ledger)
    man['counts']['seenAt'] = seen_at_out
    print('confirmation dates', dict(v_age), '| rows with a read recorded in the state file',
          man['counts']['seenRecent'])
    man['counts']['stale7d'] = stale7
    man['counts']['amzStale'] = amz_stale
    man['counts']['amzAge'] = dict(amz_age)
    man['counts']['stale14d'] = stale14
    man['counts']['noTs'] = no_ts

    # the offer-condition badges the cards show, counted here so the app can print its numbers
    # on the first paint instead of walking every row: one total, one line per badge type, and
    # the coupon-based extras called out on their own (a coupon is a condition, not a type)
    of_total = 0
    of_ty = collections.Counter()
    of_coupon = 0
    of_camp = collections.Counter()
    of_disc = collections.Counter()
    of_disc_all = 0
    # the same offer numbers cut by category and by store, so a section or a store filter can
    # print its own counts instead of the whole app's. Every row has exactly one category and
    # one store, so each table must sum to the global numbers with no remainder.
    def _blank():
        return {'total': 0, 'disc': 0, 'ofTotal': 0, 'ofDiscAll': 0,
                'ofType': collections.Counter(), 'ofDisc': collections.Counter()}

    cat_of = {_k: _blank() for _k in (man['counts'].get('cat') or {})}
    store_of = {_k: _blank() for _k in (man['counts'].get('store') or {})}
    # who the products are for, globally and cut by category and by store, so a section or a
    # store filter prints its own numbers instead of the whole app's
    aud_total = collections.Counter(); aud_disc = collections.Counter()
    aud_cat = {}; aud_store = {}
    for c_ in man['chunks']:
        for r_ in chunks[c_['f']]:
            # a campaign (raya's bank / flash lines) is an offer even when the card carries no
            # badge: the flash rows have no `of` at all, so the «فيه عرض» chip would miss them
            camp_ = str(r_.get('campaign') or '').strip()
            if camp_:
                of_camp[camp_] += 1
            _buckets = ((cat_of, r_.get('c')), (store_of, r_.get('s')))
            _a = row_age_days_seen(r_, seen_ledger, now_utc)
            if _a is None:
                _a = NO_TS_AGE_DAYS
            _pct = r_.get('pct') or 0
            _listed = _a <= STALE_LIST_DAYS
            # the same rule catDisc and storeDiscTotal use, so the audience tables sum to them
            _isdisc = _pct > 0 and _listed
            for _m, _k in _buckets:
                _d = _m.setdefault(_k, _blank())
                _d['total'] += 1
                if _isdisc:
                    _d['disc'] += 1
            _au = r_.get('aud') if r_.get('aud') in ('men', 'women', 'kids') else 'none'
            aud_total[_au] += 1
            if _isdisc:
                aud_disc[_au] += 1
            _cell = aud_cat.setdefault(r_.get('c'), {_k: {'total': 0, 'disc': 0} for _k in AUD_KEYS})
            _cell[_au]['total'] += 1
            if _isdisc:
                _cell[_au]['disc'] += 1
            # the store page filters by category too, so its table is nested store -> category
            _scell = aud_store.setdefault(r_.get('s'), {}).setdefault(
                r_.get('c'), {_k: {'total': 0, 'disc': 0} for _k in AUD_KEYS})
            _scell[_au]['total'] += 1
            if _isdisc:
                _scell[_au]['disc'] += 1
            offs = r_.get('of')
            if not isinstance(offs, list) or not offs:
                continue
            of_total += 1
            row_types = set()
            for b_ in offs:
                if not isinstance(b_, dict):
                    continue
                ty_ = str(b_.get('ty') or '')
                if ty_:
                    of_ty[ty_] += 1
                    row_types.add(ty_)
                if ty_ == 'extra' and 'كود' in str(b_.get('cond') or ''):
                    of_coupon += 1
            if camp_:
                row_types.add(camp_)
            for _m, _k in _buckets:
                _d = _m.setdefault(_k, _blank())
                _d['ofTotal'] += 1
                if _pct > 0:
                    _d['ofDiscAll'] += 1
                for _t in row_types:
                    _d['ofType'][_t] += 1
                    if _pct > 0:
                        _d['ofDisc'][_t] += 1
            # a row can carry a condition and still have no discount (the badge is the offer,
            # the price may never have had an old price), so the app needs both numbers: how
            # many rows have an offer at all, and how many of those actually show a discount
            if (r_.get('pct') or 0) > 0:
                of_disc_all += 1
                for t_ in row_types:
                    of_disc[t_] += 1
    # the bank line is the same rows as the «عرض بنكي» badge, so ofType carries two dimensions
    # on purpose: every key is a line the app prints, and each number is the rows behind it.
    # ofCampaign keeps the campaign counts alone for anything that needs them pure.
    for k_, v_ in of_camp.items():
        if k_ == 'flash':
            # a flash line carries no badge on the card, so it stays out of the badge counters
            # and lives in ofCampaign alone
            continue
        of_ty[k_] += v_
    man['counts']['ofTotal'] = of_total
    man['counts']['ofType'] = dict(of_ty)
    man['counts']['ofCoupon'] = of_coupon
    man['counts']['ofCampaign'] = dict(of_camp)
    man['counts']['ofDisc'] = dict(of_disc)
    man['counts']['ofDiscAll'] = of_disc_all
    def _table(tbl):
        return {_k: {'total': _v['total'], 'disc': _v['disc'],
                     'ofTotal': _v['ofTotal'], 'ofDiscAll': _v['ofDiscAll'],
                     'ofType': {_t: _v['ofType'].get(_t, 0) for _t in ('extra', 'install', 'qty', 'bank')},
                     'ofDisc': {_t: _v['ofDisc'].get(_t, 0) for _t in ('extra', 'install', 'qty', 'bank')}}
                for _k, _v in tbl.items()}

    man['counts']['catOf'] = _table(cat_of)
    man['counts']['storeOf'] = _table(store_of)
    man['counts']['audTotal'] = {_k: aud_total.get(_k, 0) for _k in AUD_KEYS}
    man['counts']['audDisc'] = {_k: aud_disc.get(_k, 0) for _k in AUD_KEYS}
    man['counts']['audCat'] = aud_cat
    man['counts']['audStore'] = aud_store
    _abad = []
    for _k, _cell in aud_cat.items():
        if sum(_cell[_a]['total'] for _a in AUD_KEYS) != (man['counts'].get('cat') or {}).get(_k):
            _abad.append(('cat total', _k))
        if sum(_cell[_a]['disc'] for _a in AUD_KEYS) != (man['counts'].get('catDisc') or {}).get(_k):
            _abad.append(('cat disc', _k))
    for _s, _cats in aud_store.items():
        for _k, _cell in _cats.items():
            if sum(_cell[_a]['total'] for _a in AUD_KEYS) != ((man['counts'].get('catStore') or {}).get(_s) or {}).get(_k):
                _abad.append(('store-cat total', _s, _k))
            if sum(_cell[_a]['disc'] for _a in AUD_KEYS) != ((man['counts'].get('catStoreDisc') or {}).get(_s) or {}).get(_k):
                _abad.append(('store-cat disc', _s, _k))
    if sum(man['counts']['audTotal'].values()) != man['total']:
        _abad.append(('global total', man['total']))
    if sum(man['counts']['audDisc'].values()) != sum((man['counts'].get('storeDiscTotal') or {}).values()):
        _abad.append(('global disc', sum(man['counts']['audDisc'].values())))
    print('audience:', man['counts']['audTotal'], '| discounted', man['counts']['audDisc'],
          '| table mismatches:', _abad if _abad else 'none')
    print('offer conditions:', of_total, 'rows', dict(of_ty), '| coupon-based', of_coupon)

    # chunks/offers.json: the «عروض إضافية» feed the store page renders. The app reads an
    # OBJECT with an `offers` array (id, s, t, ty, v, code, terms, v2, until, src, ids) and
    # draws one card per entry with the products its `ids` point at — not a row list. So this
    # is built from the badges the rows carry, one card per distinct condition per store.
    of_groups = collections.OrderedDict()
    for c_ in man['chunks']:
        for r_ in chunks[c_['f']]:
            if r_.get('nv'):
                continue          # not verified recently: not an offer we can show
            _badges = r_.get('of') if isinstance(r_.get('of'), list) else []
            _tys = set()
            for b_ in _badges:
                if not isinstance(b_, dict):
                    continue
                ty_ = str(b_.get('ty') or '').strip()
                if not ty_:
                    continue
                _tys.add(ty_)
                k_ = (r_.get('s'), ty_, str(b_.get('lbl') or '')[:40], str(b_.get('cond') or '')[:80])
                of_groups.setdefault(k_, []).append(r_)
            # a campaign line (raya's flash sale) is an offer even when the card has no badge,
            # but a campaign the row already shows as a badge is not a second card: raya's bank
            # rows carry the «عرض بنكي» badge too, so they stay in that card alone
            camp_ = str(r_.get('campaign') or '').strip()
            if camp_ and OF_TYPE_OUT.get(camp_, camp_) not in {OF_TYPE_OUT.get(t_, t_) for t_ in _tys}:
                k_ = (r_.get('s'), camp_, OF_CAMPAIGN_LABEL.get(camp_, camp_), '')
                of_groups.setdefault(k_, []).append(r_)
    offers = []
    for (s_, ty_, lbl_, cond_), rs_ in of_groups.items():
        ids_ = []
        for r_ in sorted(rs_, key=lambda r_: str(r_.get('id'))):
            if r_.get('id') and r_['id'] not in ids_:
                ids_.append(r_['id'])
        if not ids_:
            continue
        pct_ = None
        if ty_ == 'extra':
            m_ = re.search(r'(\d+)\s*٪', lbl_)
            if m_:
                pct_ = int(m_.group(1))
        code_ = ''
        mc_ = re.search(r'كود\s*([A-Za-z0-9][A-Za-z0-9_-]{2,20})', cond_)
        if mc_:
            code_ = mc_.group(1)
        ty_out = 'pct' if pct_ else OF_TYPE_OUT.get(ty_, ty_)
        if ty_ == 'extra' and not pct_ and code_:
            ty_out = 'code'
        t_ = lbl_ or OF_CAMPAIGN_LABEL.get(ty_, 'عرض')
        if cond_ and cond_ not in OF_GENERIC_COND and cond_ not in t_:
            t_ = t_ + ' · ' + cond_
        v2_ = max([str(r_.get('v')) for r_ in rs_ if r_.get('v')] or [''])
        # the only end date the stores publish on a product page is the offer's own validTo /
        # endsAt on the row. When no row carries one the card says null: a made-up date is
        # worse than an empty one. spinneys' priceValidUntil is the price's window, not the
        # promotion's end, so it is deliberately not used here.
        _days = [d_ for d_ in (parse_day(r_.get('validTo')) or parse_day(r_.get('endsAt')) for r_ in rs_) if d_]
        until_ = max(_days).strftime('%Y-%m-%d') if _days else None
        o_ = {'id': 'of-%s-%s' % (s_, hashlib.md5(('|'.join([str(s_), ty_, lbl_, cond_])).encode('utf-8')).hexdigest()[:6]),
              's': s_, 't': t_, 'ty': ty_out, 'until': until_, 'ids': ids_}
        if pct_:
            o_['v'] = pct_
        if code_:
            o_['code'] = code_
        if cond_:
            o_['terms'] = cond_
        if v2_:
            o_['v2'] = v2_
        offers.append(o_)
    _sorder = {s_: i for i, s_ in enumerate(STORES)}
    offers.sort(key=lambda o_: (_sorder.get(o_['s'], 99), -len(o_['ids']), o_['id']))
    _off_payload = {'updated': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
                    'count': len(offers), 'rows': sum(len(o_['ids']) for o_ in offers),
                    'offers': offers}
    _off_path = os.path.join(CH, 'offers.json')
    with open(_off_path, 'w', encoding='utf-8') as fh:
        json.dump(_off_payload, fh, ensure_ascii=False, separators=(',', ':'))
    _off_b = os.path.getsize(_off_path)
    try:
        _off_back = json.load(open(_off_path, encoding='utf-8'))
        _off_ok = isinstance(_off_back.get('offers'), list) and len(_off_back['offers']) == len(offers)
    except Exception:
        _off_ok = False
    if not _off_ok:
        print('OFFERS FILE BAD:', _off_path)
        sys.exit(1)
    if _off_b > OFFERS_MAX_BYTES:
        # the app fetches this one file and reads .offers, so it cannot be split without the
        # app learning an index: say so loudly instead of shipping a shape nothing can read
        print('OFFERS FILE TOO BIG:', _off_b, 'bytes — the app needs shard support before this grows')
    man['counts']['offers'] = len(offers)
    man['counts']['offersRows'] = _off_payload['rows']
    man['counts']['offersUntil'] = sum(1 for o_ in offers if o_.get('until'))
    print('offers:', len(offers), 'cards |', _off_payload['rows'], 'row links |', _off_b, 'bytes')

    # per-store discount shards: dsc/<store>-<n>.json, only rows with a real discount
    # (o > p), max 400 rows per file, same row shape as the catalog chunks. They must be
    # rebuilt in the same commit as the chunks or the store filter serves stale prices.
    dsc_dir = os.path.join(APP, 'dsc')
    os.makedirs(dsc_dir, exist_ok=True)
    per_store = collections.defaultdict(list)
    for c in man['chunks']:
        for r in chunks[c['f']]:
            o, p = r.get('o'), r.get('p')
            if o and p and not is_bank(r) and float(o) > float(p):
                a_ = row_age_days_seen(r, seen_ledger, now_utc)
                if a_ is not None and a_ > STALE_LIST_DAYS:
                    continue        # stale rows leave the lists and the search index
                per_store[r.get('s')].append(r)
    shards = {}; disc_totals = {}
    for s_ in sorted(per_store):
        rs = sorted(per_store[s_], key=lambda r: (-(r.get('pct') or 0), float(r['p'])))
        ids = []
        for i in range(0, len(rs), 400):
            name = '%s-%d' % (s_, i // 400)
            ids.append(name)
            json.dump(rs[i:i + 400], open(os.path.join(dsc_dir, name + '.json'), 'w', encoding='utf-8'),
                      ensure_ascii=False, separators=(',', ':'))
        shards[s_] = ids; disc_totals[s_] = len(rs)
    keep = {n + '.json' for v in shards.values() for n in v}
    for fn in os.listdir(dsc_dir):
        if fn.endswith('.json') and fn not in keep:
            os.remove(os.path.join(dsc_dir, fn))
    man['counts']['storeDiscShards'] = shards
    man['counts']['storeDiscTotal'] = disc_totals

    # one file per store with EVERY row of that store (not only the discounted ones), so the
    # app can open a store by path instead of guessing which chunks or shards hold it:
    # store/<id>.json, same row shape as the catalog chunks. Unchanged files produce no diff,
    # so a store whose rows did not move costs nothing in the commit.
    STORE_SHARD_BYTES = 2 * 1024 * 1024
    store_dir = os.path.join(APP, 'store')
    os.makedirs(store_dir, exist_ok=True)
    store_rows = collections.defaultdict(list)
    for c in man['chunks']:
        for r in chunks[c['f']]:
            store_rows[r.get('s')].append(r)
    # a store file over STORE_SHARD_BYTES is cut into numbered shards of about that size, so a
    # phone does not download 7 MB to open one store. Every shard is valid JSON on its own and
    # storePool lists them in order.
    store_bytes = {}; store_files = 0; store_pool = {}; store_expect = {}
    for s_ in sorted(store_rows):
        rs = store_rows[s_]
        blob = json.dumps(rs, ensure_ascii=False, separators=(',', ':'))
        nb = len(blob.encode('utf-8'))
        if nb <= STORE_SHARD_BYTES:
            names = [s_]
            parts = [rs]
        else:
            nsh = (nb + STORE_SHARD_BYTES - 1) // STORE_SHARD_BYTES
            step = (len(rs) + nsh - 1) // nsh
            parts = [rs[i:i + step] for i in range(0, len(rs), step)]
            names = ['%s-%d' % (s_, i) for i in range(len(parts))]
        for nm, part in zip(names, parts):
            p_ = os.path.join(store_dir, nm + '.json')
            with open(p_, 'w', encoding='utf-8') as fh:
                json.dump(part, fh, ensure_ascii=False, separators=(',', ':'))
            store_bytes[nm] = os.path.getsize(p_)
            store_expect[nm] = len(part)
            store_files += 1
        store_pool[s_] = ['store/%s.json' % nm for nm in names]
    # only a store this round actually rebuilt may lose its file: a round that reads a
    # handful of stores must not delete the store files of the other nine hundred
    keep = {nm + '.json' for nm in store_bytes}
    _touched = set(store_rows)
    for fn in os.listdir(store_dir):
        if not fn.endswith('.json') or fn in keep:
            continue
        _base = fn[:-5]
        _head, _, _tail = _base.rpartition('-')
        _sid = _head if (_head and _tail.isdigit()) else _base
        if _sid in _touched:
            os.remove(os.path.join(store_dir, fn))
    # A manifest that announces a store file the build never wrote is worse than no file at
    # all: the app 404s and the store looks empty. Check every announced path on disk, with
    # the row count it should hold, and fail the round instead of publishing the manifest.
    bad = []
    for s_ in sorted(store_pool):
        got_total = 0
        for rel in store_pool[s_]:
            p_ = os.path.join(APP, rel)
            nm = os.path.basename(rel)[:-5]
            if not os.path.exists(p_):
                bad.append(rel)
                continue
            try:
                got = json.load(open(p_, encoding='utf-8'))
            except Exception:
                bad.append(rel)
                continue
            if len(got) != store_expect.get(nm):
                bad.append('%s (rows %d != %d)' % (rel, len(got), store_expect.get(nm) or 0))
            got_total += len(got)
        if got_total != len(store_rows[s_]):
            bad.append('%s total (rows %d != %d)' % (s_, got_total, len(store_rows[s_])))
    if bad:
        print('STORE FILES MISSING:', ', '.join(sorted(set(bad))))
        sys.exit(1)
    man['counts']['storePool'] = store_pool
    print('store files:', store_files, 'files |', sum(len(v) for v in store_rows.values()),
          'rows |', sum(store_bytes.values()), 'bytes')
    # counts.search.pool: the shard files the app loads instead of working them out from
    # storeDiscShards + storeChunks. A shard name changes when a store crosses a 400-row
    # boundary, so it is rebuilt here, in the same manifest write as the shards themselves.
    # Same list the app would enumerate: every discount shard, plus the plain chunks of a
    # store that has no discount shard at all.
    _pool = [n + '.json' for s_ in sorted(shards) for n in shards[s_]]
    for s_ in sorted({r.get('s') for f in chunks for r in chunks[f]}):
        if shards.get(s_):
            continue
        _pool += [c_['f'] for c_ in man['chunks'] if s_ in {r.get('s') for r in chunks[c_['f']]}]
    _cs = man['counts'].get('search')
    if not isinstance(_cs, dict):
        _cs = {}
        man['counts']['search'] = _cs
    _cs['pool'] = _pool

    # sold-out list: every row a store said is out of stock, with its last known price, so
    # the product page still opens even when the row is not in a loaded shard.
    _oos = []
    for c in man['chunks']:
        for r in chunks[c['f']]:
            if r.get('av') == 0:
                _oos.append({'id': r['id'], 't': r.get('t'), 'p': r.get('p'), 'o': r.get('o'),
                             's': r.get('s'), 'c': r.get('c'), 'img': r.get('img'),
                             'u': r.get('u'), 'v': r.get('v')})
    _oos.sort(key=lambda x: x['id'])
    man['oos'] = _oos[:400]
    print('out of stock rows in the manifest:', len(man['oos']), 'of', len(_oos))

    # ---- publish gate ---------------------------------------------------------------
    # nothing is written over the live manifest until the round proves it read the catalogue
    _new_stores = {x['id'] for x in (man.get('stores') or []) if isinstance(x, dict) and x.get('id')}
    _problems = publish_guard(_prev_total, _prev_stores, man['total'], _new_stores,
                              len(store_rows), time.time() - _round_t0,
                              declared_shrink=_declared_shrink,
                              sum_n=sum(c['n'] for c in man['chunks']),
                              store_ids=_new_stores, prev_sum_n=_prev_sum_n,
                              shrink_reason=(man.get('shrink') or {}).get('reason') or '')
    if _problems:
        try:
            json.dump(man, open(os.path.join(CH, 'manifest.rejected.json'), 'w', encoding='utf-8'),
                      ensure_ascii=False, separators=(',', ':'))
        except Exception as _e:
            print('could not write manifest.rejected.json:', _e)
        print('REFUSING TO PUBLISH:', '; '.join(_problems))
        print('the live manifest is untouched; the rejected one is chunks/manifest.rejected.json')
        sys.exit(1)
    # keep the last good manifest, so undoing a bad publish is one copy away
    try:
        _live = os.path.join(CH, 'manifest.json')
        if os.path.exists(_live):
            json.dump(json.load(open(_live, encoding='utf-8')),
                      open(os.path.join(CH, 'manifest.prev.json'), 'w', encoding='utf-8'),
                      ensure_ascii=False, separators=(',', ':'))
    except Exception as _e:
        print('could not keep manifest.prev.json:', _e)

    man.pop('shrink', None)          # the declaration covers one round, never the next
    json.dump(man, open(os.path.join(CH, 'manifest.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'))
    dump_boot(man)
    dump_first(chunks)
    json.dump(idx, open(os.path.join(CH, 'idx.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'))

    # group cards must never show a price the row no longer has
    rowsnow = {r['id']: r for fn in chunks for r in chunks[fn]}
    import glob
    for f in sorted(glob.glob(os.path.join(APP, 'grp', '*.json'))):
        g = json.load(open(f, encoding='utf-8'))
        ch = False
        # the group must still be one product: a kind clash splits it, so the app never prints
        # «أرخص من التاني بـ٨٩٪» about a cartridge and the printer it fits. A wide price gap alone
        # is a real offer, so no price cut unless GROUP_MAX_SPREAD is set above.
        kinds = {m['id']: title_kinds((rowsnow.get(m['id']) or {}).get('t')) for m in g['members']}
        members = list(g['members'])
        for ka, kb in GROUP_CLASHES:
            side_a = [m for m in members if ka in kinds[m['id']]]
            side_b = [m for m in members if kb in kinds[m['id']] and ka not in kinds[m['id']]]
            if side_a and side_b:
                drop = set(id(x) for x in (side_a if len(side_b) >= len(side_a) else side_b))
                members = [m for m in members if id(m) not in drop]
                ch = True
        priced = sorted([m for m in members if (m.get('p') or 0) > 0], key=lambda x: float(x['p']))
        if GROUP_MAX_SPREAD and len(priced) > 1 and float(priced[-1]['p']) > float(priced[0]['p']) * GROUP_MAX_SPREAD:
            floor_ = float(priced[0]['p'])
            keep = set(id(m) for m in priced if float(m['p']) <= floor_ * GROUP_MAX_SPREAD)
            members = [m for m in members if id(m) in keep or not (m.get('p') or 0)]
            ch = True
        if len(members) < 2:
            os.remove(f)
            print('group dropped: %s no longer compares two products' % os.path.basename(f))
            continue
        if ch:
            g['members'] = members
        for m in g['members']:
            r = rowsnow.get(m['id'])
            if not r:
                continue
            if abs(float(r['p']) - float(m['p'])) > 0.001:
                m['p'] = r['p']; ch = True
            if r.get('o') is not None and m.get('o') != r.get('o'):
                m['o'] = r.get('o'); ch = True
        if ch:
            g['members'].sort(key=lambda x: float(x['p']))
            json.dump(g, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

    # gidx.json: one row per group (its cheapest available member) for the comparison filter.
    # Rebuilt here so it moves in the same commit as any price or group change.
    gitems = []
    for f in sorted(glob.glob(os.path.join(APP, 'grp', '*.json'))):
        g = json.load(open(f, encoding='utf-8'))
        gid = g.get('gid') or os.path.basename(f)[:-5]
        av = [m for m in g['members'] if m.get('avail', True) and (m.get('p') or 0) > 0]
        if not av:
            continue
        av.sort(key=lambda x: float(x['p']))
        if float(av[0]['p']) == float(av[-1]['p']):
            continue          # same price everywhere: no comparison to offer
        b = av[0]
        row = rowsnow.get(b['id']) or {}
        o = b.get('o')
        bp = float(b['p'])
        pct = max(1, round((o - bp) / o * 100)) if o and o > bp else None
        gitems.append({'id': b['id'], 'gid': gid, 't': row.get('t'), 'p': bp, 'o': o,
                       's': b.get('s'), 'c': row.get('c'), 'img': row.get('img'),
                       'v': row.get('v'), 'pct': pct,
                       'best': min(float(m['p']) for m in av),
                       'worst': max(float(m['p']) for m in av)})
    gitems.sort(key=lambda i: (i['pct'] is None, -(i['pct'] or 0)))
    man['counts']['withGroup'] = len(gitems)
    json.dump(man, open(os.path.join(CH, 'manifest.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'))
    dump_boot(man)
    json.dump({'updated': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
               'count': len(gitems), 'items': gitems},
              open(os.path.join(CH, 'gidx.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'))

    # The search index carries a price per row ([pct, store, cat, price]), so a price that
    # moved must move there in the same commit, or search shows a price the card does not.
    # tools/build_search.js is the exact builder the studio accepted; it runs only when a
    # price really changed. Every rebuild gets a NEW file name (derived from the manifest's
    # updated stamp) and stamps counts.search in the same commit, so a cached URL can never
    # serve an old price and the app never sees a half-written index. The pair the manifest
    # pointed at before is kept, so nothing that still holds the old name gets a 404.
    idx_ok = None
    if (changes or removals or disc_guard_gone or incoming_rows or stray_moved or CATFIX_MOVED[0]
            or vstate.get('_index_pending')
            or (man['counts'].get('search') or {}).get('rev') != INDEX_REV):
        left_s = cache['job_t0'] + JOB_BUDGET_MIN * 60 - time.time()
        if left_s < INDEX_MIN_LEFT_S:
            print('index rebuild deferred: only %ds left in the job' % int(left_s))
            idx_ok = False
        else:
            try:
                idx_ok = rebuild_index()
            except IndexTreeError as e:
                print('STOP: id tree not built -', e)
                sys.exit(1)
        if idx_ok:
            vstate.pop('_index_pending', None)
            # the index the app browses and the pmap the product page resolves slots from are
            # the same catalogue: a row with a card but no slot opens an empty product page,
            # which is worse than not having the row at all
            try:
                _pm = json.load(open(os.path.join(CH, 'mp', 'pmap.json'), encoding='utf-8'))
                _live = int(_pm.get('live') or 0)
                if _live != sum(c['n'] for c in man['chunks']):
                    raise IndexTreeError('pmap live %d != chunk rows %d'
                                         % (_live, sum(c['n'] for c in man['chunks'])))
                print('pmap live rows %d = chunk rows' % _live)
            except IndexTreeError:
                raise
            except Exception as _e:
                print('pmap check skipped:', _e)
        else:
            # the next round rebuilds it even if no price moves again, so search can never
            # stay on stale prices just because a round ran out of clock
            vstate['_index_pending'] = True
            print('WARNING: search index NOT rebuilt - search prices are stale until it is')
        json.dump(vstate, open(state_path, 'w', encoding='utf-8'))

    # daily archive on the snap branch; a failure here never blocks the prices
    if changes or removals or disc_guard_gone or av_changed or incoming_rows:
        snap_write([r_ for fn_ in chunks for r_ in chunks[fn_]])

    # diagnostics only - see the module docstring: no cache bump is needed for prices
    json.dump({'at': ts, 'changed': len(changes), 'removed': len(removals),
               'disc_removed': disc_guard_gone, 'total': total, 'index_rebuilt': idx_ok},
              open(os.path.join(APP, 'bump_request.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print('freshness stale7d', stale7, 'stale14d', stale14, 'no_timestamp', no_ts)
    print('applied changes', len(changes), 'removed', len(removals),
          'discount guard removed', disc_guard_gone, 'loaded', loaded, 'total', total,
          '(loaded - removed must equal total)'
          if loaded - len(removals) - disc_guard_gone != total else '')
    return 0


if __name__ == '__main__':
    sys.exit(main())

#!/usr/bin/env python3
"""Static pages for search engines, rebuilt on every publish.

Two sets per section, because «أرخص» and «أكبر خصم» are what people type:
  /best/<section>/        the cheapest twenty products of the section
  /best/<section>-deals/  the twenty biggest discounts, with the old price struck through

The app itself is one JavaScript page, so a crawler sees an empty shell. These pages carry the
same catalogue as plain HTML - real <a> links, prices in the text, ItemList/Offer schema - and
they are regenerated with every publish, so their content is current.

usage: python3 tools/gen_best.py
"""
import bisect, brotli, glob, html, json, math, os, re, shutil, statistics
from datetime import datetime

ROOT = 'apps/laqta'
CH = os.path.join(ROOT, 'chunks')
OUT = os.path.join(ROOT, 'best')
SITE = 'https://mostafaheshameg.github.io/apps/laqta'
N = 20                      # products per page
POOL = 400                  # candidates kept per section before the final pick

man = json.load(open(os.path.join(CH, 'manifest.json'), encoding='utf-8'))
cats = [(c['id'], c.get('n') or c['id']) for c in man.get('cats') or []]
# «أرخص المنزل» reads badly on the /best/ pages: the section is «المنزل», the pages are about
# things for it. Main 21:50 renamed the section; keep these pages in their own words.
BEST_NAME = {'home': 'حاجات البيت'}
cats = [(cid, BEST_NAME.get(cid, cn)) for cid, cn in cats]
store_name = {s['id']: (s.get('sn') or s.get('n') or s['id']) for s in man.get('stores') or []}
stamp = (man.get('updated') or '')[:10] or datetime.now().strftime('%Y-%m-%d')
year = stamp[:4]


def ar_num(n):
    return str(n).translate(str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩'))


def money(v):
    v = float(v)
    return ('%d' % v) if v == int(v) else ('%.2f' % v)


def esc(s):
    return html.escape(str(s or ''), quote=True)


def norm(t):
    t = str(t or '').lower()
    t = re.sub(r'[\u064B-\u0652\u0640]', '', t)
    t = t.replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ى', 'ي').replace('ة', 'ه')
    return re.sub(r'\s+', ' ', t).strip()


def off_pct(o, p):
    """The same sanity rule the app uses: above 80% off, or an old price five times the new
    one, is a misread rather than a bargain."""
    if not (o and p) or o <= p or p <= 0:
        return 0
    if o > p * 5:
        return 0
    off = round((1 - p / o) * 100)
    return off if 0 < off <= 80 else 0


cheap = {cid: [] for cid, _ in cats}
deals = {cid: [] for cid, _ in cats}
seen_c = {cid: set() for cid, _ in cats}
seen_d = {cid: set() for cid, _ in cats}

for path in sorted(glob.glob(os.path.join(CH, 'c-*.json.br'))):
    try:
        rows = json.loads(brotli.decompress(open(path, 'rb').read()).decode('utf-8'))
    except Exception as e:
        print('skip', path, e)
        continue
    for r in rows:
        cid = r.get('c')
        if cid not in cheap:
            continue
        if not r.get('u') or not r.get('img') or not r.get('t'):
            continue
        try:
            p = float(r.get('p') or 0)
            o = float(r.get('o') or 0)
        except Exception:
            continue
        if p < 5:
            continue
        k = norm(r['t'])[:60]
        if k not in seen_c[cid]:
            seen_c[cid].add(k)
            cheap[cid].append((p, r))
        off = off_pct(o, p)
        if off and k not in seen_d[cid]:
            seen_d[cid].add(k)
            deals[cid].append((off, r))
    # the pool is not cut down to the cheapest few hundred while reading: that left the
    # electronics section holding nothing but five-pound parts, so the floor filter found
    # nothing above it and fell back to the parts
    for cid, _ in cats:
        if len(cheap[cid]) > 200000:
            cheap[cid] = cheap[cid][:200000]
        if len(deals[cid]) > 200000:
            deals[cid] = deals[cid][:200000]

# a section's «cheapest» must still be something a reader would buy: the electronics floor was
# five-pound spacers and potentiometers. The floor is a tenth of the section's median price.
floor = {}
for cid, _ in cats:
    ps = sorted(x[0] for x in cheap[cid])
    if ps:
        # five-pound spacers are not a page that brings visitors: the floor is the larger of a
        # tenth of the section's median and fifty pounds
        floor[cid] = max(50.0, statistics.median(ps) * 0.1)

TEMPLATE = """<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>%(title)s</title>
<meta name="description" content="%(desc)s">
<link rel="canonical" href="%(site)s/best/%(slug)s/">
<style>
body{font-family:system-ui,-apple-system,"Segoe UI",Tahoma,Arial,sans-serif;background:#f7f7f5;color:#14181c;margin:0;line-height:1.8}
.wrap{max-width:720px;margin:0 auto;padding:20px 16px 48px}
h1{font-size:24px;margin:0 0 8px}
.lead{color:#4a5560;font-size:14px;margin:0 0 18px}
ol{list-style:none;padding:0;margin:0}
li{display:flex;flex-wrap:wrap;gap:6px;align-items:baseline;background:#fff;border:1px solid #e6e8ea;border-radius:12px;padding:12px 14px;margin-bottom:10px}
li a{color:#0f3f5c;text-decoration:none;font-weight:600;font-size:14px;flex:1 1 60%%}
.pr{font-weight:800;font-size:14px}
.was{color:#8b959d;text-decoration:line-through;font-size:12px}
.pc{background:#0f7a54;color:#fff;border-radius:6px;padding:1px 6px;font-size:11px;font-weight:700}
.st{font-size:12px;color:#6b7680;flex-basis:100%%}
.st .go{color:#6b7680;text-decoration:underline}
.xlink{display:inline-block;margin-top:14px;font-size:13px;color:#0f3f5c}
.back{display:inline-block;margin-top:16px;background:#0f3f5c;color:#fff;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:700;font-size:14px}
.allnav{margin-top:26px;border-top:1px solid #e6e8ea;padding-top:16px}
.allnav h2{font-size:14px;margin:14px 0 8px}
.allnav ul{list-style:none;padding:0;margin:0;display:flex;flex-wrap:wrap;gap:8px}
.allnav li{margin:0;padding:0;background:none;border:0;display:block}
.allnav a{font-size:13px;color:#0f3f5c;text-decoration:none;background:#fff;border:1px solid #e6e8ea;border-radius:8px;padding:5px 10px;display:inline-block}
footer{margin-top:22px;font-size:12px;color:#6b7680}
</style>
</head>
<body>
<div class="wrap">
<h1>%(title)s</h1>
<p class="lead">%(desc)s</p>
<ol>
%(items)s
</ol>
<a class="xlink" href="%(other_href)s">شوف كمان: %(other_text)s</a><br>
<a class="back" href="%(site)s/?cat=%(cid)s">شوف كل عروض %(cname)s في التطبيق</a>
<nav class="allnav">%(nav)s</nav>
<footer>الأسعار من المتاجر نفسها وبتتغير — راجع صفحة المتجر قبل الشراء. آخر تحديث: %(stamp)s.</footer>
</div>
<script type="application/ld+json">
%(ld)s
</script>
</body>
</html>
"""

os.makedirs(OUT, exist_ok=True)
pages = []
prods = {}          # every product a /best/ page shows gets its own static page



def spread_pick(cands, n=20):
    """Twenty products from twenty price levels, not the twenty cheapest rows.

    A section's cheapest rows are almost all the same price — every «أرخص ٢٠» page was twenty
    rows at 130 or 320 or 50, which reads as a duplicated page to a search engine and as a
    useless list to a reader. The price range is split into n bands (logarithmic: a section that
    runs from 50 to 4,573 would otherwise put nineteen of its twenty bands in the empty tail)
    and each band gives its own cheapest product.
    """
    if not cands:
        return []
    cands = sorted(cands, key=lambda x: x[0])
    # the top of a section's price list is not a price level, it is a data error or a bulk lot:
    # a phone at 5,856,850 or a grocery item at 385,000. The bands run to the 99th percentile.
    if len(cands) > 200:
        cands = cands[:max(20, int(len(cands) * 0.99))]
    prices = [p for p, _ in cands]
    lo, hi = prices[0], prices[-1]
    out = []
    if hi > lo:
        a, b = math.log(lo), math.log(hi + 1.0)
        for i in range(n):
            left = math.exp(a + (b - a) * i / n)
            right = math.exp(a + (b - a) * (i + 1) / n)
            idx = bisect.bisect_left(prices, left)
            if idx < len(cands) and (prices[idx] < right or i == n - 1):
                if not out or cands[idx][1].get('id') != out[-1][1].get('id'):
                    out.append(cands[idx])
    # top up to n with the cheapest products that add a price the page does not already have
    have_id = {r.get('id') for _, r in out}
    have_p = {round(p, 2) for p, _ in out}
    for p, r in cands:
        if len(out) >= n:
            break
        if r.get('id') in have_id or round(p, 2) in have_p:
            continue
        out.append((p, r)); have_id.add(r.get('id')); have_p.add(round(p, 2))
    out.sort(key=lambda x: x[0])
    return out

def write_page(cid, cname, slug, title, desc, items, price_html, other_slug, other_text):
    li, ld = [], []
    for i, (row, p, o, off) in enumerate(items, 1):
        sname = store_name.get(row.get('s'), row.get('s') or '')
        # the entry link goes into the app, not to the shop: the visitor has to land in the app,
        # and the shop stays a small line under the price
        # the entry is a real page now: «?p=<id>» needs JavaScript, and a crawler that only sees
        # a link to an empty shell has no product to index
        li.append('<li><a href="%s/best/p/%s/">%s</a>%s'
                  '<span class="st">%s · <a class="go" href="%s" target="_blank" rel="nofollow sponsored noopener">أو شوفه في المتجر</a></span></li>'
                  % (SITE, esc(row['id']), esc(row['t']), price_html(p, o, off), esc(sname), esc(row['u'])))
        prods.setdefault(str(row['id']), {'row': row, 'p': p, 'o': o, 'off': off,
                                          'cname': cname, 'slug': slug})
        offer = {'@type': 'Offer', 'price': money(p), 'priceCurrency': 'EGP',
                 'availability': 'https://schema.org/InStock', 'url': str(row['u'])}
        item = {'@type': 'Product', 'name': str(row['t']), 'url': str(row['u']),
                'image': str(row['img']), 'offers': offer}
        ld.append({'@type': 'ListItem', 'position': i, 'item': item})
    page = TEMPLATE % dict(
        title=esc(title), desc=esc(desc), items='\n'.join(li), site=SITE, cid=cid, slug=slug,
        cname=esc(cname), stamp=esc(stamp), other_href='%s/best/%s/' % (SITE, other_slug),
        other_text=esc(other_text), nav=NAV,
        ld=json.dumps({'@context': 'https://schema.org', '@type': 'ItemList', 'name': title,
                       'numberOfItems': len(items), 'itemListElement': ld}, ensure_ascii=False))
    d = os.path.join(OUT, slug)
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, 'index.html'), 'w', encoding='utf-8') as fh:
        fh.write(page)
    pages.append((slug, len(items)))


def price_plain(p, o, off):
    return '<span class="pr">%s ج.م</span>' % money(p)


def price_deal(p, o, off):
    return ('<span class="pr">%s ج.م</span><span class="was">%s ج.م</span>'
            '<span class="pc">%s٪</span>' % (money(p), money(o), ar_num(off)))


# the pages are built in two passes: the navigation block has to name every page, so all of
# them have to exist before any of them is written. Google cannot fetch the sitemaps on this
# domain yet, so internal links are the only route a crawler has.
plan = []
for cid, cname in cats:
    fl = floor.get(cid, 0)
    cl = spread_pick([x for x in cheap[cid] if x[0] >= fl], N)
    if not cl:
        # nothing above the floor: take the dearest of what the section holds rather than the
        # five-pound parts the floor exists to keep out
        cl = sorted(cheap[cid], key=lambda x: -x[0])[:N]
    if cl:
        plan.append((cid, cname, cid, 'cheap', cl, None))
    dl = sorted(deals[cid], key=lambda x: (-x[0], x[1].get('p') or 0))[:N]
    if dl:
        plan.append((cid, cname, cid + '-deals', 'deals', None, dl))

nav_cheap = ''.join('<li><a href="%s/best/%s/">أرخص %s</a></li>' % (SITE, cid, esc(cname))
                    for cid, cname, slug, kind, cl, dl in plan if kind == 'cheap')
nav_deals = ''.join('<li><a href="%s/best/%s/">أكبر خصومات %s</a></li>' % (SITE, slug, esc(cname))
                    for cid, cname, slug, kind, cl, dl in plan if kind == 'deals')
NAV = ('<h2>أرخص الأقسام</h2><ul>%s</ul><h2>أكبر الخصومات</h2><ul>%s</ul>'
       % (nav_cheap, nav_deals))

for cid, cname, slug, kind, cl, dl in plan:
    if kind == 'cheap':
        title = 'أرخص %s %s في مصر %s — لقطة' % (ar_num(len(cl)), cname, year)
        desc = ('أرخص %s %s في مصر دلوقتي، بأسعار من المتاجر نفسها ومحدّثة %s. '
                'قايمة مفتوحة على الموقع من غير تحميل، وكل منتج بلينك المتجر اللي بيبيعه.'
                % (ar_num(len(cl)), cname, stamp))
        write_page(cid, cname, cid, title, desc,
                   [(r, p, float(r.get('o') or 0), 0) for p, r in cl], price_plain,
                   cid + '-deals', 'أكبر خصومات ' + cname)
    else:
        title = 'أكبر خصومات %s النهاردة %s — لقطة' % (cname, year)
        desc = ('أكبر %s خصم على %s في مصر النهاردة: السعر القديم والسعر الجديد والنسبة، '
                'من المتاجر نفسها ومحدّثة %s.' % (ar_num(len(dl)), cname, stamp))
        write_page(cid, cname, slug, title, desc,
                   [(r, float(r.get('p') or 0), float(r.get('o') or 0), off) for off, r in dl],
                   price_deal, cid, 'أرخص ' + cname)

# ---- one static page per product the section pages show -------------------------------------
# «?p=<id>» opens the app on a product, but a link into a JavaScript shell is nothing a search
# engine can index, and /apps/laqta/p/<id>/ answers 404. These pages carry the name, the price,
# the picture and the shop's own link, and point back into the app for the live price.
PROD = """<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>%(title)s — %(price)s ج.م — لقطة</title>
<meta name="description" content="%(desc)s">
<link rel="canonical" href="%(site)s/best/p/%(id)s/">
<style>
body{font-family:system-ui,-apple-system,"Segoe UI",Tahoma,Arial,sans-serif;background:#f7f7f5;color:#14181c;margin:0;line-height:1.8}
.wrap{max-width:640px;margin:0 auto;padding:20px 16px 48px}
h1{font-size:21px;margin:0 0 12px;line-height:1.5}
.img{background:#fff;border:1px solid #e6e8ea;border-radius:14px;padding:10px;text-align:center}
.img img{max-width:100%%;height:240px;object-fit:contain}
.price{margin:16px 0 4px;font-size:26px;font-weight:800}
.was{color:#8b959d;text-decoration:line-through;font-size:15px;margin-inline-start:8px;font-weight:400}
.pc{background:#0f7a54;color:#fff;border-radius:7px;padding:2px 8px;font-size:13px;font-weight:700;margin-inline-start:8px}
.nv{background:#eef1f3;color:#4a5560;border-radius:7px;padding:2px 8px;font-size:12px;font-weight:700}
.st{color:#6b7680;font-size:13px;margin:2px 0 18px}
a.buy{display:block;text-align:center;background:#0f7a54;color:#fff;text-decoration:none;padding:13px;border-radius:12px;font-weight:800;font-size:15px}
a.app{display:block;text-align:center;margin-top:10px;color:#0f3f5c;text-decoration:none;padding:11px;border-radius:12px;border:1px solid #dfe3e6;font-weight:700;font-size:14px;background:#fff}
.back{display:inline-block;margin-top:18px;font-size:13px;color:#0f3f5c}
footer{margin-top:22px;font-size:12px;color:#6b7680;border-top:1px solid #e6e8ea;padding-top:12px}
</style>
</head>
<body>
<div class="wrap">
<h1>%(title)s</h1>
<div class="img"><img src="%(img)s" alt="%(title)s" loading="eager" referrerpolicy="no-referrer" onerror="this.parentNode.style.display='none'"></div>
<div class="price">%(price)s ج.م%(price_extra)s</div>
<div class="st">%(store)s · آخر تحديث %(stamp)s</div>
<a class="buy" href="%(url)s" target="_blank" rel="nofollow sponsored noopener">اشتري من %(store)s</a>
<a class="app" href="%(site)s/?p=%(id)s">شوفه في لقطة مع العروض المشابهة</a>
<a class="back" href="%(site)s/best/%(slug)s/">رجوع: %(back)s</a>
<footer>السعر من المتجر نفسه وبيتغير — راجع صفحة المتجر قبل الشراء. لقطة مش بتبيع، وكل عملية شراء بتتم على موقع المتجر.</footer>
</div>
<script type="application/ld+json">
%(ld)s
</script>
</body>
</html>
"""
PODIR = os.path.join(OUT, 'p')
os.makedirs(PODIR, exist_ok=True)
prod_written = 0
prod_ids = []
for pid, d in prods.items():
    if not re.match(r'^[A-Za-z0-9_-]{1,40}$', pid):
        continue
    row, p, o, off = d['row'], d['p'], d['o'], d['off']
    sname = store_name.get(row.get('s'), row.get('s') or '')
    price_extra = ''
    if off:
        price_extra = '<span class="was">%s ج.م</span><span class="pc">%s٪</span>' % (money(o), ar_num(off))
    elif not row.get('o'):
        price_extra = '<span class="nv">سعر معلن</span>'
    title = str(row['t'])[:110]
    desc = ('%s بسعر %s ج.م من %s، محدّث %s. السعر القديم والمتجر واللينك المباشر، '
            'مع مقارنة بباقي عروض %s على لقطة.' % (title, money(p), sname, stamp, d['cname']))
    offer = {'@type': 'Offer', 'price': money(p), 'priceCurrency': 'EGP',
             'availability': 'https://schema.org/InStock', 'url': str(row['u']),
             'seller': {'@type': 'Organization', 'name': sname}}
    ld = {'@context': 'https://schema.org', '@type': 'Product', 'name': title,
          'image': str(row.get('img') or ''), 'description': desc, 'offers': offer}
    dd = os.path.join(PODIR, pid)
    os.makedirs(dd, exist_ok=True)
    with open(os.path.join(dd, 'index.html'), 'w', encoding='utf-8') as fh:
        fh.write(PROD % dict(title=esc(title), desc=esc(desc), site=SITE, id=esc(pid),
                             img=esc(row.get('img') or ''), price=money(p), price_extra=price_extra,
                             store=esc(sname), stamp=esc(stamp), url=esc(row['u']),
                             slug=d['slug'], back=esc(d['cname'] + (' — أكبر الخصومات' if d['off'] else ' — الأرخص')),
                             ld=json.dumps(ld, ensure_ascii=False)))
    prod_written += 1
    prod_ids.append(pid)
# a product that fell out of the lists keeps no page: an indexed page still showing yesterday's
# price is a broken promise, worse than no page at all. Removed in the same round it leaves.
keep = set(prod_ids)
stale = []
for d in os.listdir(PODIR):
    full = os.path.join(PODIR, d)
    if os.path.isdir(full) and d not in keep:
        shutil.rmtree(full, ignore_errors=True)
        stale.append(d)
print('stale product pages removed', len(stale), '· kept', len(keep))
missing = [pid for pid in prod_ids if not os.path.exists(os.path.join(PODIR, pid, 'index.html'))]
if missing:
    raise SystemExit('product pages missing: %d (%s)' % (len(missing), missing[:3]))
print('product pages', prod_written)
spread = {}
for cid, cname, slug, kind, cl, dl in plan:
    if kind == 'cheap' and cl:
        spread[slug] = len({round(p, 2) for p, _ in cl})
print('distinct prices per «أرخص» page:', ', '.join('%s:%d' % (k, v) for k, v in spread.items()))
if spread and min(spread.values()) < 20:
    print('WARNING: a «أرخص» page carries fewer than 20 different prices')

os.makedirs(os.path.join(ROOT, 'sitemaps'), exist_ok=True)
urls = ''.join('<url><loc>%s/best/%s/</loc><lastmod>%s</lastmod></url>' % (SITE, slug, stamp)
               for slug, _ in pages)
open(os.path.join(ROOT, 'sitemaps', 'best-1.xml'), 'w', encoding='utf-8').write(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
    + urls + '</urlset>')
if prod_written:
    purls = ''.join('<url><loc>%s/best/p/%s/</loc><lastmod>%s</lastmod></url>' % (SITE, esc(pid), stamp)
                    for pid in prod_ids)
    open(os.path.join(ROOT, 'sitemaps', 'best-p-1.xml'), 'w', encoding='utf-8').write(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
        + purls + '</urlset>')
idx_p = os.path.join(ROOT, 'sitemap.xml')
idx = open(idx_p, encoding='utf-8').read()
for sm, file in (('best-1', 'best-1.xml'), ('best-p-1', 'best-p-1.xml')):
    if not os.path.exists(os.path.join(ROOT, 'sitemaps', file)):
        continue
    ent = '<sitemap><loc>%s/sitemaps/%s</loc><lastmod>%s</lastmod></sitemap>' % (SITE, file, stamp)
    if 'sitemaps/' + file not in idx:
        idx = idx.replace('</sitemapindex>', ent + '</sitemapindex>')
    else:
        idx = re.sub(r'<sitemap><loc>[^<]*/sitemaps/' + re.escape(file) + r'</loc><lastmod>[^<]*</lastmod></sitemap>',
                     ent, idx)
entry = '<sitemap><loc>%s/sitemaps/best-1.xml</loc><lastmod>%s</lastmod></sitemap>' % (SITE, stamp)
if 'sitemaps/best-1.xml' not in idx:
    idx = idx.replace('</sitemapindex>', entry + '</sitemapindex>')
else:
    idx = re.sub(r'<sitemap><loc>[^<]*/sitemaps/best-1\.xml</loc><lastmod>[^<]*</lastmod></sitemap>',
                 entry, idx)
open(idx_p, 'w', encoding='utf-8').write(idx)

print('best pages', len(pages), '·', ', '.join('%s:%d' % x for x in pages))

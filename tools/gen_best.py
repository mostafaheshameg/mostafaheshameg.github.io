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
import brotli, glob, html, json, os, re, statistics
from datetime import datetime

ROOT = 'apps/laqta'
CH = os.path.join(ROOT, 'chunks')
OUT = os.path.join(ROOT, 'best')
SITE = 'https://mostafaheshameg.github.io/apps/laqta'
N = 20                      # products per page
POOL = 400                  # candidates kept per section before the final pick

man = json.load(open(os.path.join(CH, 'manifest.json'), encoding='utf-8'))
cats = [(c['id'], c.get('n') or c['id']) for c in man.get('cats') or []]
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


def write_page(cid, cname, slug, title, desc, items, price_html, other_slug, other_text):
    li, ld = [], []
    for i, (row, p, o, off) in enumerate(items, 1):
        sname = store_name.get(row.get('s'), row.get('s') or '')
        # the entry link goes into the app, not to the shop: the visitor has to land in the app,
        # and the shop stays a small line under the price
        li.append('<li><a href="%s/?p=%s">%s</a>%s'
                  '<span class="st">%s · <a class="go" href="%s" target="_blank" rel="nofollow sponsored noopener">أو شوفه في المتجر</a></span></li>'
                  % (SITE, esc(row['id']), esc(row['t']), price_html(p, o, off), esc(sname), esc(row['u'])))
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
    cl = sorted([x for x in cheap[cid] if x[0] >= fl], key=lambda x: x[0])[:N]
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

os.makedirs(os.path.join(ROOT, 'sitemaps'), exist_ok=True)
urls = ''.join('<url><loc>%s/best/%s/</loc><lastmod>%s</lastmod></url>' % (SITE, slug, stamp)
               for slug, _ in pages)
open(os.path.join(ROOT, 'sitemaps', 'best-1.xml'), 'w', encoding='utf-8').write(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
    + urls + '</urlset>')
idx_p = os.path.join(ROOT, 'sitemap.xml')
idx = open(idx_p, encoding='utf-8').read()
entry = '<sitemap><loc>%s/sitemaps/best-1.xml</loc><lastmod>%s</lastmod></sitemap>' % (SITE, stamp)
if 'sitemaps/best-1.xml' not in idx:
    idx = idx.replace('</sitemapindex>', entry + '</sitemapindex>')
else:
    idx = re.sub(r'<sitemap><loc>[^<]*/sitemaps/best-1\.xml</loc><lastmod>[^<]*</lastmod></sitemap>',
                 entry, idx)
open(idx_p, 'w', encoding='utf-8').write(idx)

print('best pages', len(pages), '·', ', '.join('%s:%d' % x for x in pages))

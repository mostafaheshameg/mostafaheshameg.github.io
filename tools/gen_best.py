#!/usr/bin/env python3
"""Static «أرخص ٢٠» pages, one per section, rebuilt on every publish.

Why: the app is one page behind JavaScript, so a search engine sees an empty shell. These
pages carry the same catalogue as plain HTML - real <a> links, prices in the text, an
ItemList with Offers - so Google can read them without running a line of JS. They are
regenerated with every publish, so the content is the current cheapest twenty, not a
snapshot from weeks ago.

usage: python3 tools/gen_best.py
"""
import brotli, glob, html, json, os, re, sys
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

def norm(t):
    t = str(t or '').lower()
    t = re.sub(r'[\u064B-\u0652\u0640]', '', t)
    t = t.replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ى', 'ي').replace('ة', 'ه')
    return re.sub(r'\s+', ' ', t).strip()

def ar_num(n):
    return str(n).translate(str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩'))

def money(v):
    v = float(v)
    return ('%d' % v) if v == int(v) else ('%.2f' % v)

best = {cid: [] for cid, _ in cats}
seen = {cid: set() for cid, _ in cats}

for path in sorted(glob.glob(os.path.join(CH, 'c-*.json.br'))):
    try:
        rows = json.loads(brotli.decompress(open(path, 'rb').read()).decode('utf-8'))
    except Exception as e:
        print('skip', path, e)
        continue
    for r in rows:
        cid = r.get('c')
        if cid not in best:
            continue
        try:
            p = float(r.get('p') or 0)
        except Exception:
            continue
        # a price under five pounds is a broken row, and a card with no picture or no link
        # cannot be a real entry on a page a search engine reads
        if p < 5 or not r.get('u') or not r.get('img') or not r.get('t'):
            continue
        k = norm(r['t'])[:60]
        if k in seen[cid]:
            continue
        seen[cid].add(k)
        best[cid].append((p, r))
        if len(best[cid]) > POOL * 4:
            best[cid].sort(key=lambda x: x[0])
            best[cid] = best[cid][:POOL]

# a section's «cheapest» must still be a product a reader would buy: the electronics floor was
# five-pound spacers and potentiometers. The floor is a tenth of the section's median price, so
# the page lists the cheapest real products, not the cheapest parts.
import statistics
floor = {}
for cid, _ in cats:
    ps = sorted(x[0] for x in best[cid])
    if ps:
        floor[cid] = max(5.0, statistics.median(ps) * 0.1)

os.makedirs(OUT, exist_ok=True)
year = '2026'
pages = []
stamp = (man.get('updated') or '')[:10] or datetime.now().strftime('%Y-%m-%d')

def esc(s):
    return html.escape(str(s or ''), quote=True)

for cid, cname in cats:
    fl = floor.get(cid, 0)
    items = sorted([x for x in best[cid] if x[0] >= fl], key=lambda x: x[0])[:N]
    if not items:
        items = sorted(best[cid], key=lambda x: x[0])[:N]
    if not items:
        continue
    title = 'أرخص %s %s في مصر %s — لقطة' % (ar_num(len(items)), cname, year)
    desc = ('أرخص %d %s في مصر دلوقتي، بأسعار من المتاجر نفسها ومحدّثة %s. '
            'قايمة مفتوحة على الموقع من غير تحميل، وكل منتج بلينك المتجر اللي بيبيعه.'
            % (len(items), cname, stamp))
    li = []
    ld = []
    for i, (p, r) in enumerate(items, 1):
        sname = store_name.get(r.get('s'), r.get('s') or '')
        li.append(
            '<li><a href="%s" target="_blank" rel="nofollow sponsored noopener">%s</a>'
            '<span class="pr">%s ج.م</span><span class="st">%s</span></li>'
            % (esc(r['u']), esc(r['t']), money(p), esc(sname)))
        ld.append({
            '@type': 'ListItem', 'position': i,
            'item': {'@type': 'Product', 'name': str(r['t']),
                     'url': str(r['u']), 'image': str(r['img']),
                     'offers': {'@type': 'Offer', 'price': money(p), 'priceCurrency': 'EGP',
                                'availability': 'https://schema.org/InStock', 'url': str(r['u'])}}})
    page = """<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>%(title)s</title>
<meta name="description" content="%(desc)s">
<link rel="canonical" href="%(site)s/best/%(cid)s/">
<style>
body{font-family:system-ui,-apple-system,"Segoe UI",Tahoma,Arial,sans-serif;background:#f7f7f5;color:#14181c;margin:0;line-height:1.8}
.wrap{max-width:720px;margin:0 auto;padding:20px 16px 48px}
h1{font-size:24px;margin:0 0 8px}
.lead{color:#4a5560;font-size:14px;margin:0 0 18px}
ol{list-style:none;padding:0;margin:0}
li{display:flex;flex-wrap:wrap;gap:6px;align-items:baseline;background:#fff;border:1px solid #e6e8ea;border-radius:12px;padding:12px 14px;margin-bottom:10px}
li a{color:#0f3f5c;text-decoration:none;font-weight:600;font-size:14px;flex:1 1 60%%}
.pr{font-weight:800;font-size:14px}
.st{font-size:12px;color:#6b7680;flex-basis:100%%}
.back{display:inline-block;margin-top:18px;background:#0f3f5c;color:#fff;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:700;font-size:14px}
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
<a class="back" href="%(site)s/?cat=%(cid)s">شوف كل عروض %(cname)s في التطبيق</a>
<footer>الأسعار من المتاجر نفسها وبتتغير — راجع صفحة المتجر قبل الشراء. آخر تحديث: %(stamp)s.</footer>
</div>
<script type="application/ld+json">
%(ld)s
</script>
</body>
</html>
""" % dict(title=esc(title), desc=esc(desc), items='\n'.join(li), site=SITE, cid=cid,
           cname=esc(cname), stamp=esc(stamp),
           ld=json.dumps({'@context': 'https://schema.org', '@type': 'ItemList',
                          'name': title, 'numberOfItems': len(items),
                          'itemListElement': ld}, ensure_ascii=False))
    d = os.path.join(OUT, cid)
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, 'index.html'), 'w', encoding='utf-8') as fh:
        fh.write(page)
    pages.append((cid, len(items)))

# the sitemap entry for these pages, added to the index if it is not there yet
os.makedirs(os.path.join(ROOT, 'sitemaps'), exist_ok=True)
urls = ''.join('<url><loc>%s/best/%s/</loc><lastmod>%s</lastmod></url>' % (SITE, c, stamp) for c, _ in pages)
open(os.path.join(ROOT, 'sitemaps', 'best-1.xml'), 'w', encoding='utf-8').write(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
    + urls + '</urlset>')
idx_p = os.path.join(ROOT, 'sitemap.xml')
idx = open(idx_p, encoding='utf-8').read()
entry = '<sitemap><loc>%s/sitemaps/best-1.xml</loc><lastmod>%s</lastmod></sitemap>' % (SITE, stamp)
if 'sitemaps/best-1.xml' not in idx:
    idx = idx.replace('</sitemapindex>', entry + '</sitemapindex>')
else:
    idx = re.sub(r'<sitemap><loc>[^<]*/sitemaps/best-1\.xml</loc><lastmod>[^<]*</lastmod></sitemap>', entry, idx)
open(idx_p, 'w', encoding='utf-8').write(idx)

print('best pages', len(pages), '·', ', '.join('%s:%d' % x for x in pages))

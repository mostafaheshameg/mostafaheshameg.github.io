#!/usr/bin/env python3
"""Write a static page per store: 40 products, plain HTML, no script.

The home page cannot list 1,175 stores, and the store pages are the strongest static pages the
site has (40 products, zero scripts, indexed before). This writes the biggest stores by product
count and one /stores/ index that lists them all alphabetically, so a crawler reaches every
store page from a link.

usage: python3 tools/gen_store_pages.py [--min 10] [--apply]
"""
import io, json, os, re, sys
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, 'apps', 'laqta')
SITE = 'https://mostafaheshameg.github.io/apps/laqta'
MIN = 10
for i, a in enumerate(sys.argv):
    if a == '--min':
        MIN = int(sys.argv[i + 1])
APPLY = '--apply' in sys.argv
CAIRO = timezone(timedelta(hours=2))
MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']


def esc(s):
    return (str(s if s is not None else '')
            .replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;'))


def money(v):
    try:
        return '{:,.0f}'.format(round(float(v)))
    except Exception:
        return ''


def stamp():
    d = datetime.now(CAIRO)
    return '%d %s %d' % (d.day, MONTHS[d.month - 1], d.year)


CSS = """body{font-family:system-ui,-apple-system,"Segoe UI",Tahoma,Arial,sans-serif;background:#f7f7f5;color:#14181c;margin:0;line-height:1.8}
.wrap{max-width:980px;margin:0 auto;padding:20px 16px 48px}
header{background:#0f172a;color:#fff}header .wrap{padding:14px 16px;display:flex;gap:12px;align-items:baseline}
header a{color:#fff;text-decoration:none;font-weight:800}header nav{font-size:12px;opacity:.75}
.crumbs{font-size:12px;color:#5b6570;margin:14px 0}.crumbs a{color:#0f3f5c;text-decoration:none}
h1{font-size:24px;margin:6px 0 8px}h2{font-size:17px;margin:22px 0 10px}
p{color:#4a5560;font-size:14px;margin:0 0 14px}
.btn{display:inline-block;background:#0f172a;color:#fff;text-decoration:none;border-radius:10px;padding:9px 14px;font-weight:700;font-size:13px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px}
.tile{display:flex;flex-direction:column;background:#fff;border:1px solid #e6e8ea;border-radius:12px;overflow:hidden;text-decoration:none;color:inherit}
.tile img{width:100%;aspect-ratio:1/1;object-fit:contain;background:#fff}
.tile span{font-size:12.5px;padding:8px 10px 0;min-height:44px}
.tile b{font-size:14px;padding:4px 10px;color:#0f172a}.tile s{font-size:11px;color:#98a1ab;padding:0 10px 10px}
.stl{list-style:none;padding:0;margin:0;columns:2;column-gap:22px}
.stl li{margin:0 0 6px;break-inside:avoid}.stl a{color:#0f3f5c;text-decoration:none;font-size:13.5px}
.stl .n{color:#98a1ab;font-size:11.5px}
footer{color:#8b949e;font-size:12px;text-align:center;margin-top:28px}"""


def page(title, desc, canonical, crumbs, h1, body):
    return ('<!DOCTYPE html>\n<!-- © 2026 Mostafa Hesham. All rights reserved. -->\n'
            '<html lang="ar" dir="rtl">\n<head>\n<meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
            '<title>%s</title>\n<meta name="description" content="%s">\n'
            '<link rel="canonical" href="%s">\n'
            '<meta property="og:type" content="website">\n<meta property="og:site_name" content="لقطة">\n'
            '<meta property="og:locale" content="ar_EG">\n<meta property="og:title" content="%s">\n'
            '<meta property="og:description" content="%s">\n<meta property="og:url" content="%s">\n'
            '<meta name="author" content="Mostafa Hesham">\n'
            '<link rel="icon" href="%s/icon.svg" type="image/svg+xml">\n'
            '<style>%s</style>\n</head>\n<body>\n'
            '<header><div class="wrap"><a href="%s/">لقطة</a><nav>عروض وتخفيضات المتاجر المصرية</nav></div></header>\n'
            '<div class="wrap">\n<div class="crumbs">%s</div>\n<h1>%s</h1>\n%s\n'
            '<footer>© 2026 Mostafa Hesham · لقطة بتجمع عروض المتاجر المصرية، والسعر النهائي هو اللي في صفحة المتجر.</footer>\n'
            '</div>\n</body>\n</html>\n'
            % (esc(title), esc(desc), esc(canonical), esc(title), esc(desc), esc(canonical), SITE, CSS, SITE, crumbs, esc(h1), body))


def main():
    names = {}
    try:
        d = json.load(io.open(os.path.join(APP, 'store_names.json'), encoding='utf-8'))
        for st in d.get('stores', []):
            if st.get('id'):
                names[st['id']] = st.get('name_ar') or st.get('name_lat') or st['id']
    except Exception:
        pass
    # one file at a time: the store feeds are 181 MB together, and holding them all at once is
    # what got this killed the first time
    counts, best40, real_id = {}, {}, {}
    for f in os.listdir(os.path.join(APP, 'store')):
        if not f.endswith('.json'):
            continue
        slug = f[:-5]
        try:
            d = json.load(io.open(os.path.join(APP, 'store', f), encoding='utf-8'))
        except Exception:
            continue
        items = d.get('items') if isinstance(d, dict) else d
        if not isinstance(items, list):
            continue
        counts[slug] = len(items)
        # the real id can also sit on a row the «best 40» list dropped
        for _r in items[:50]:
            if isinstance(_r, dict) and _r.get('s'):
                real_id[slug] = _r['s']
                break
        good = [r for r in items if (r.get('pct') or 0) > 0 and (r.get('p') or 0) > 0]
        good.sort(key=lambda r: -(r.get('pct') or 0))
        best40[slug] = good[:40]
        del d, items, good
    # every store with at least MIN products gets a page: a store with one product adds nothing
    # to a reader or a crawler, and «كل المتاجر» must not be a page that hides 85% of them
    ranked = sorted(((k, v) for k, v in counts.items() if v >= MIN), key=lambda kv: -kv[1])
    made = 0
    made_slugs = []
    alias = {}
    for slug, n_items in ranked:
        best = best40.get(slug) or []
        if not best:
            continue
        tiles = []
        for r in best:
            pid = r.get('id') or ''
            internal = os.path.isdir(os.path.join(APP, 'p', pid))
            href = ('%s/p/%s/' % (SITE, pid)) if internal else (r.get('u') or '')
            if not href:
                continue
            ext = '' if internal else ' target="_blank" rel="nofollow sponsored noopener"'
            img = r.get('img') or ''
            old = r.get('o')
            tiles.append('<a class="tile" href="%s"%s><img loading="lazy" src="%s" referrerpolicy="no-referrer" alt=""><span>%s</span><b>%s ج.م</b>%s</a>'
                         % (esc(href), ext, esc(img), esc(r.get('t')), money(r.get('p')),
                            ('<s>%s</s>' % money(old)) if old and float(old) > float(r.get('p') or 0) else ''))
        name = names.get(slug, slug)
        # the app resolves ?store= against the store's own id. A file named after anything else
        # («hyperone-0», «dream2») sent a value the app refuses, and the reader landed on
        # «المتجر ده مش موجود» with the whole catalogue under it. The rows carry the real id.
        store_id = next((r.get('s') for r in (best or []) if isinstance(r, dict) and r.get('s')), None) or real_id.get(slug) or slug
        alias[slug] = store_id
        body = ('<p>أحدث عروض %s في مصر: %d عرض بسعر قبل وبعد ونسبة الخصم. آخر تحديث %s.</p>\n'
                '<a class="btn" href="%s/?store=%s">افتح عروض %s في التطبيق</a>\n'
                '<h2>أقوى العروض</h2>\n<div class="grid">%s</div>'
                % (esc(name), len(tiles), stamp(), SITE, esc(store_id), esc(name), ''.join(tiles)))
        html = page('عروض %s النهاردة — أسعار وتخفيضات | لقطة' % name,
                    'أحدث عروض %s في مصر: %d عرض بسعر قبل وبعد ونسبة الخصم. آخر تحديث %s.' % (name, len(tiles), stamp()),
                    '%s/store/%s/' % (SITE, slug),
                    '<a href="%s/">لقطة</a> › <a href="%s/stores/">كل المتاجر</a> › %s' % (SITE, SITE, esc(name)),
                    'عروض %s النهاردة' % name, body)
        out = os.path.join(APP, 'store', slug, 'index.html')
        if APPLY:
            os.makedirs(os.path.dirname(out), exist_ok=True)
            io.open(out, 'w', encoding='utf-8').write(html)
        made += 1
        made_slugs.append(slug)
    # the index page: every store that has a page, alphabetically
    # a link that used to work keeps working: an id the catalogue renamed still resolves
    for old, new in (('kenzae', 'kanzae'), ('kenzo', 'kenzz'), ('dream2', 'dream2000')):
        alias.setdefault(old, new)
    # the app reads it from the catalogue folder (catV() prefixes chunks/): a file at the app
    # root answered 404 and every renamed shop stayed «مش موجود»
    with open(os.path.join(APP, 'chunks', 'store_alias.json'), 'w', encoding='utf-8') as fh:
        json.dump({k: v for k, v in alias.items() if k != v}, fh, ensure_ascii=False, separators=(',', ':'))
    items = sorted(((names.get(slug, slug), slug, counts[slug]) for slug in made_slugs), key=lambda t: t[0])
    li = ''.join('<li><a href="%s/store/%s/">%s</a> <span class="n">%d عرض</span></li>' % (SITE, esc(slug), esc(nm), n)
                 for nm, slug, n in items)
    idx = page('كل متاجر لقطة — عروض وتخفيضات المتاجر المصرية',
               'كل المتاجر اللي لقطة بتجمع عروضها: %d متجر، بأحدث الأسعار ونسبة الخصم.' % len(items),
               '%s/stores/' % SITE, '<a href="%s/">لقطة</a> › كل المتاجر' % SITE, 'كل المتاجر',
               '<p>%d متجر، لكل واحد صفحة عروض مستقلة. الصفحة دي بتضم كل متجر عنده ١٠ منتجات أو أكتر.</p><ul class="stl">%s</ul>' % (len(items), li))
    if APPLY:
        os.makedirs(os.path.join(APP, 'stores'), exist_ok=True)
        io.open(os.path.join(APP, 'stores', 'index.html'), 'w', encoding='utf-8').write(idx)
    # the sitemap for the same set
    urls = ''.join('<url><loc>%s/store/%s/</loc></url>' % (SITE, esc(slug)) for slug in made_slugs)
    urls += '<url><loc>%s/stores/</loc></url>' % SITE
    sm = ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">%s</urlset>\n' % urls)
    if APPLY:
        io.open(os.path.join(APP, 'sitemaps', 'stores-1.xml'), 'w', encoding='utf-8').write(sm)
    print('store pages %d (min %d products) · index %d stores · sitemap %d urls%s'
          % (made, MIN, len(items), len(made_slugs) + 1, '' if APPLY else ' — dry run'))


if __name__ == '__main__':
    main()

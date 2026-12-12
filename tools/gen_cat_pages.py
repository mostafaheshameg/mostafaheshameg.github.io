#!/usr/bin/env python3
"""Write the three section pages that had none: /c/auto/, /c/pets/, /c/other/.

The home page's crawl block linked eight sections; these three have products and /best/ pages but
no /c/ page, so the URL answered 404. Same shape as the eight that exist: 40 products, no script.

usage: python3 tools/gen_cat_pages.py [--apply]
"""
import io, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_store_pages import APP, SITE, esc, money, page, stamp

APPLY = '--apply' in sys.argv
WANT = {'auto': ('سيارات', 'مستلزمات وملمعات وقطع غيار للعربية من متاجر مصر، بالسعر قبل وبعد.'),
        'pets': ('حيوانات أليفة', 'أكل وشنطات ومستلزمات الحيوانات الأليفة، بالسعر قبل وبعد.'),
        'other': ('أخرى', 'كل اللي مش داخل قسم: أدوات ومستلزمات متنوعة، بالسعر قبل وبعد.')}


def main():
    best = {k: [] for k in WANT}
    for f in os.listdir(os.path.join(APP, 'store')):
        if not f.endswith('.json'):
            continue
        try:
            d = json.load(io.open(os.path.join(APP, 'store', f), encoding='utf-8'))
        except Exception:
            continue
        items = d.get('items') if isinstance(d, dict) else d
        if not isinstance(items, list):
            continue
        for r in items:
            c = r.get('c')
            if c in best and (r.get('pct') or 0) > 0 and (r.get('p') or 0) > 0:
                best[c].append(r)
        del d, items
    made = 0
    for slug, (name, lead) in WANT.items():
        rows = sorted(best[slug], key=lambda r: -(r.get('pct') or 0))[:40]
        if not rows:
            print('%s: no products, skipped' % slug)
            continue
        tiles = []
        for r in rows:
            pid = r.get('id') or ''
            internal = os.path.isdir(os.path.join(APP, 'p', pid))
            href = ('%s/p/%s/' % (SITE, pid)) if internal else (r.get('u') or '')
            if not href:
                continue
            ext = '' if internal else ' target="_blank" rel="nofollow sponsored noopener"'
            old = r.get('o')
            tiles.append('<a class="tile" href="%s"%s><img loading="lazy" src="%s" referrerpolicy="no-referrer" alt=""><span>%s</span><b>%s ج.م</b>%s</a>'
                         % (esc(href), ext, esc(r.get('img') or ''), esc(r.get('t')), money(r.get('p')),
                            ('<s>%s</s>' % money(old)) if old and float(old) > float(r.get('p') or 0) else ''))
        body = ('<p>%s آخر تحديث %s.</p>\n<a class="btn" href="%s/#/c/%s">افتح قسم %s في التطبيق</a>\n'
                '<h2>أقوى العروض</h2>\n<div class="grid">%s</div>'
                % (lead, stamp(), SITE, esc(slug), esc(name), ''.join(tiles)))
        html = page('عروض %s في مصر — أسعار وتخفيضات | لقطة' % name,
                    '%s %d عرض بسعر قبل وبعد ونسبة الخصم. آخر تحديث %s.' % (lead, len(tiles), stamp()),
                    '%s/c/%s/' % (SITE, slug),
                    '<a href="%s/">لقطة</a> › %s' % (SITE, esc(name)),
                    'عروض %s في مصر' % name, body)
        if APPLY:
            out = os.path.join(APP, 'c', slug, 'index.html')
            os.makedirs(os.path.dirname(out), exist_ok=True)
            io.open(out, 'w', encoding='utf-8').write(html)
        made += 1
        print('%s: %d tiles' % (slug, len(tiles)))
    print('section pages %d%s' % (made, '' if APPLY else ' — dry run'))


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""A /p/ page whose product left the catalogue says so, instead of 404 or a dead price.

21 pages point at ids the catalogue no longer has. Someone may hold that link from a post, so
the page stays up and tells the truth: noindex (it must not rank), no price, no InStock offer,
and a link to the section it used to live in. Run after refresh_pages.py.

usage: python3 tools/orphan_pages.py [--apply]
"""
import glob, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import jsonbr

CH = 'apps/laqta/chunks'; P = 'apps/laqta/p'
APPLY = '--apply' in sys.argv

def main():
    man = json.load(open(os.path.join(CH, 'manifest.json'), encoding='utf-8'))
    ids = set()
    for c in man['chunks']:
        for r in jsonbr.load(os.path.join(CH, c['f'])):
            ids.add(r['id'])
    cats = {s['id']: s.get('sn') or s['id'] for s in (man.get('stores') or []) if isinstance(s, dict) and s.get('id')}
    done = 0
    for path in sorted(glob.glob(os.path.join(P, '*', 'index.html'))):
        pid = os.path.basename(os.path.dirname(path))
        if pid in ids:
            continue
        s = open(path, encoding='utf-8').read()
        if 'name="robots"' in s:
            continue
        s = s.replace('<meta name="viewport"', '<meta name="robots" content="noindex,follow">\n<meta name="viewport"', 1)
        s = re.sub(r'<script type="application/ld\+json">.*?</script>', '', s, count=1, flags=re.S)
        s = re.sub(r'<title>[^<]*</title>', '<title>المنتج مش متاح حاليًا — لقطة</title>', s, count=1)
        s = re.sub(r'<meta name="description" content="[^"]*"',
                   '<meta name="description" content="العرض ده مش متاح في الكتالوج حاليًا. شوف عروض تانية في نفس القسم على لقطة."', s, count=1)
        m = re.search(r'href="/apps/laqta/c/([^/"]+)/"', s)
        cat = m.group(1) if m else ''
        link = ('<a class="btn" href="/apps/laqta/c/%s/">شوف عروض تانية في نفس القسم</a>' % cat) if cat else \
               '<a class="btn" href="/apps/laqta/">شوف عروض تانية على لقطة</a>'
        body = ('<div><div class="price" style="font-size:15px;color:var(--ink-3)">المنتج مش متاح حاليًا</div>'
                '<div class="meta">العرض ده كان في الكتالوج وخرج منه: المتجر وقّفه أو المنتج خلص. '
                'السعر القديم مش معروض لأننا مش متأكدين منه.</div>' + link + '</div>')
        s = re.sub(r'<div class="card deal">.*?</div>\s*</div>', '<div class="card">' + body + '</div>', s, count=1, flags=re.S)
        done += 1
        if APPLY:
            open(path, 'w', encoding='utf-8').write(s)
    print('orphans rewritten:', done, 'apply=', APPLY)

if __name__ == '__main__':
    main()

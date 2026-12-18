#!/usr/bin/env python3
"""Put the section chips inside index.html.

Main 10:00 18/12: on a 400 kbps line the chips appeared at 10.53 s — the reader had cards but no
way to move. The chips need a name and a count, and both already live in manifest-lite; they are
written into the page on every publish so the bar is there with the first screen.
"""
import json, re, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = os.path.join(ROOT, 'apps/laqta/index.html')
LITE = os.path.join(ROOT, 'apps/laqta/chunks/manifest-lite.json')

man = json.load(open(LITE, encoding='utf-8'))
cats = man.get('cats') or []
counts = (man.get('counts') or {}).get('cat') or {}
total = man.get('total') or 0
by_id = {c.get('id'): c.get('n') for c in cats if isinstance(c, dict)}
live = [(cid, n) for cid, n in by_id.items() if (counts.get(cid) or 0) > 0]
live.sort(key=lambda kv: -(counts.get(kv[0]) or 0))
pills = [('all', 'الكل', total)] + [(cid, n, counts.get(cid) or 0) for cid, n in live]

def money(n):
    return '{:,}'.format(int(n or 0))

html = ''.join(
    '<button class="pill" data-cat="%s" data-n="%d">%s<span class="n">%s</span></button>' % (cid, cnt, name, money(cnt))
    for cid, name, cnt in pills[:5]
)
# Main 12:48 18/12: the chip row scrolls on one line, so the last chip is a way to the full list
html += '<a class="pill more" href="#cats">المزيد</a>'
html = html.replace('data-cat="all" data-n', 'data-cat="all" data-n')  # keep the shape app.js writes

page = open(PAGE, encoding='utf-8').read()
new, n = re.subn(r'<nav class="catbar" id="catbar" aria-label="الأقسام">.*?</nav>',
                 lambda m: '<nav class="catbar" id="catbar" aria-label="الأقسام">' + html + '</nav>',
                 page, flags=re.S)
if n == 0:
    raise SystemExit('inline_cats: catbar not found')
if new != page:
    open(PAGE, 'w', encoding='utf-8').write(new)
print('inline cats: %d pills, %d bytes' % (len(pills), len(html.encode())))

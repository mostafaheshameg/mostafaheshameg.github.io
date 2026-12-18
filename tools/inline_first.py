#!/usr/bin/env python3
"""Keep the first screen's forty offers inside index.html.

Main 09:37 18/12: on a 400 kbps line the first real card still waited on a fetch even after the
page itself got small. The forty offers are 11 KB of JSON, so they travel inside the page and the
boot script paints them while the HTML is still parsing. This rewrites that block from
apps/laqta/first40.json on every publish, so a price round cannot leave yesterday's cards inline.
"""
import json, re, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = os.path.join(ROOT, 'apps/laqta/index.html')
FIRST = os.path.join(ROOT, 'apps/laqta/first40.json')

items = json.load(open(FIRST, encoding='utf-8'))
if isinstance(items, dict):
    items = items.get('items') or []
items = items[:40]
payload = json.dumps(items, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')

html = open(PAGE, encoding='utf-8').read()
block = '<script type="application/json" id="lq40">' + payload + '</script>'
new, n = re.subn(r'<script type="application/json" id="lq40">.*?</script>', lambda m: block, html, flags=re.S)
if n == 0:
    raise SystemExit('inline_first: no lq40 block in index.html')
if new != html:
    open(PAGE, 'w', encoding='utf-8').write(new)
print('inline first screen: %d items, %d bytes' % (len(items), len(payload.encode())))

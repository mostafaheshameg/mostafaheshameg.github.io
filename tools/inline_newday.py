#!/usr/bin/env python3
"""«جديد النهاردة» is in the HTML before the first paint, or it is not there at all.

The chip used to be hidden until chunks/new.json arrived, then take 34px + its margin out of the
home page and push the grid down: on a 384 kbps phone that landed ~9.8s after the first paint
(measured 0.40 of the viewport). The space cannot be reserved for a chip that is absent on a day
with no new rows, so the decision is made here, at build time, from the same new.json the chip
counts: the div ships visible when there are rows, hidden when there are none.

Idempotent: running it twice changes nothing. usage: python3 tools/inline_newday.py
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDX = os.path.join(ROOT, 'apps/laqta/index.html')
NEW = os.path.join(ROOT, 'apps/laqta/chunks/new.json')

try:
    n = len((json.load(open(NEW, encoding='utf-8')) or {}).get('ids') or [])
except Exception:
    n = 0

s = open(IDX, encoding='utf-8').read()
m = re.search(r'<div class="newday" id="newday"( hidden)?>', s)
if not m:
    print('inline_newday: #newday not found — nothing changed')
    sys.exit(0)
want = '' if n else ' hidden'
have = m.group(1) or ''
if want == have:
    print('inline_newday: %d rows · chip %s (already)' % (n, 'visible' if n else 'hidden'))
    sys.exit(0)
s = s[:m.start()] + '<div class="newday" id="newday"' + want + '>' + s[m.end():]
open(IDX, 'w', encoding='utf-8').write(s)
print('inline_newday: %d rows · chip %s' % (n, 'visible' if n else 'hidden'))

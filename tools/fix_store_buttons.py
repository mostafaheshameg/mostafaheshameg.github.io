#!/usr/bin/env python3
"""Every static store page has one button into the app. It has to carry a store id the registry
knows (manifest stores) and that has rows; anything else sends a reader to «المتجر مش موجود».

A page whose id is not in the registry is resolved by IDENTITY, never by name similarity:
the page's own shop domain (its most frequent outside host) must equal exactly the registry
store's own site host, and that host must belong to one registry store with rows. No match:
the button is replaced by a link to the stores list, and the page says so.

usage: python3 tools/fix_store_buttons.py [--apply] [--check]
  --check  only report; exit 1 if any page button is unresolved (used by publish.sh)
"""
import collections, io, json, os, re, sys
from urllib.parse import urlparse
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, 'apps', 'laqta')
SITE = 'https://mostafaheshameg.github.io/apps/laqta'
APPLY = '--apply' in sys.argv
man = json.load(io.open(os.path.join(APP, 'chunks', 'manifest.json'), encoding='utf-8'))
alias = json.load(io.open(os.path.join(APP, 'chunks', 'store_alias.json'), encoding='utf-8'))
cnt = man['counts']['store']
ids = {s['id']: s for s in man['stores'] if cnt.get(s['id'])}
host_of = collections.defaultdict(list)
for sid, s in ids.items():
    h = (urlparse(s.get('u') or '').hostname or '').replace('www.', '')
    if h:
        host_of[h].append(sid)
BTN = re.compile(r'<a class="btn" href="[^"]*(?:\?store=|#/s/)([^"&#]+)">([^<]*)</a>')
bad, fixed, dead, ok = [], [], [], 0
ok_dead = 0
for slug in sorted(os.listdir(os.path.join(APP, 'store'))):
    f = os.path.join(APP, 'store', slug, 'index.html')
    if not os.path.isfile(f):
        continue
    t = io.open(f, encoding='utf-8').read()
    if 'المتجر ده مش في الكتالوج دلوقتي</small>' in t:
        ok_dead += 1
        continue
    m = BTN.search(t)
    if not m:
        bad.append((slug, 'no button'))
        continue
    cur = m.group(1)
    if cur in ids:
        ok += 1
        continue
    cur2 = alias.get(cur)
    if cur2 in ids:
        new = cur2
    else:
        hs = collections.Counter(urlparse(u).hostname.replace('www.', '')
                                 for u in re.findall(r'href="(https?://[^"]+)"', t)
                                 if 'mostafaheshameg' not in u and 'cdn.shopify' not in u and urlparse(u).hostname)
        top = hs.most_common(1)[0][0] if hs else None
        c = host_of.get(top, [])
        new = c[0] if len(c) == 1 else None
    if new:
        t2 = BTN.sub(lambda mm: mm.group(0).replace(cur, new), t, count=1)
        fixed.append((slug, cur, new))
    else:
        t2 = BTN.sub('<a class="btn" href="%s/stores/">كل المتاجر</a> <small>المتجر ده مش في الكتالوج دلوقتي</small>' % SITE, t, count=1)
        dead.append((slug, cur))
    if APPLY:
        io.open(f, 'w', encoding='utf-8').write(t2)
for x in fixed:
    print('fixed', x)
for x in dead:
    print('no store (button -> stores list)', x)
for x in bad:
    print('PROBLEM', x)
print('pages ok %d · stores-list-only %d · retargeted %d · no store %d · problems %d' % (ok, ok_dead, len(fixed), len(dead), len(bad)))
if '--check' in sys.argv and (fixed or dead or bad):
    sys.exit(1)

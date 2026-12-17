#!/usr/bin/env python3
"""«جديد في اللقطة» grows from the commits, not from a number typed by hand.

Main 21:13 17/12: the counter must never go down and never move without real work behind it.
A commit that ships something the user can see carries a line `New: <what the user gets>` in its
message; this reads those lines out of git log, numbers them on from the highest n already in
apps/laqta/whatsnew.json, and puts the newest at the top of the list. A title that is already in
the file is skipped, so a rebuild cannot count the same improvement twice.

usage: python3 tools/mk_whatsnew.py [--dry-run]
"""
import json, os, re, subprocess, sys

P = 'apps/laqta/whatsnew.json'
DRY = '--dry-run' in sys.argv
d = json.load(open(P, encoding='utf-8'))
items = d.get('items') or []
have = {str(i.get('t', '')).strip() for i in items}
top = max([int(i.get('n') or 0) for i in items] or [0])

log = subprocess.run(['git', 'log', '--date=short', '--format=%ad%x1f%B%x1e', '-n', '600'],
                     capture_output=True, text=True).stdout
added = []
for rec in log.split('\x1e'):
    rec = rec.strip('\n')
    if not rec or '\x1f' not in rec:
        continue
    day, body = rec.split('\x1f', 1)
    for line in body.splitlines():
        m = re.match(r'^\s*New:\s*(.+?)\s*$', line, re.I)
        if not m:
            continue
        t = m.group(1)
        if t in have:
            continue
        have.add(t)
        top += 1
        added.append({'n': top, 'd': day.strip(), 't': t, 's': ''})

def stamp_count(n):
    """Main 21:42 17/12: the strip must never be read without its number. whatsnew.json lands after
    the first paint, so index.html carries the count inline and the file corrects it later."""
    import re as _re
    P2 = 'apps/laqta/index.html'
    h = open(P2, encoding='utf-8').read()
    h2 = _re.sub(r'(<span id="newtxt">جديد في لقطة)(?: · <b>\d+</b> تحسين)?(</span>)',
                 r'\g<1> · <b>%d</b> تحسين\g<2>' % n, h, count=1)
    if h2 != h:
        open(P2, 'w', encoding='utf-8').write(h2)
        print('whatsnew: index.html carries %d in the strip' % n)
    return h2 != h

if not added:
    stamp_count(len(items))
    print('whatsnew: nothing new (%d items)' % len(items))
    sys.exit(0)

added.reverse()  # oldest commit first, so n follows the order things shipped
items = added + items
d['items'] = items
d['updated'] = added[-1]['d']
if DRY:
    print('whatsnew: would add %d · %s' % (len(added), [a['t'] for a in added]))
    sys.exit(0)
json.dump(d, open(P, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('whatsnew: +%d items, now %d' % (len(added), len(items)))
stamp_count(len(items))

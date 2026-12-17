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

if not added:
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

#!/usr/bin/env python3
"""Stamp every app's service worker with the build time.

A cache-first service worker keeps serving the shell it cached, so a fix that ships without a
new VERSION never reaches someone who already opened the app — the vaccination table's warning
was invisible on a browser that had the old shell. Every publish calls this, so every deploy
carries a new shell version.
"""
import datetime, glob, re

stamp = datetime.datetime.now().strftime('%Y%m%d%H%M')
n = 0
for f in sorted(glob.glob('apps/*/sw.js')):
    if '/_template/' in f:
        continue
    s = open(f, encoding='utf-8').read()
    m = re.search(r'const VERSION = "([^"]+)"', s)
    if not m:
        continue
    cur = m.group(1)
    base = re.sub(r'-v\d{6,}$', '', cur)
    new = base + '-v' + stamp
    if cur == new:
        continue
    open(f, 'w', encoding='utf-8').write(s[:m.start(1)] + new + s[m.end(1):])
    n += 1
print('service workers stamped', n, stamp)

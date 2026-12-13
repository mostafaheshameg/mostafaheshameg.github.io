#!/usr/bin/env python3
"""Stamp an app's service worker only when that app's own files changed.

A cache-first service worker keeps serving the shell it cached, so a fix that ships without a
new VERSION never reaches someone who already opened the app — the vaccination table's warning
was invisible on a browser that had the old shell.

The stamp used to be written for every app on every publish, so 33 apps that had not changed
still took a new cache version each round: every publish invalidated every app's cache for
nothing. Now the app's own files are hashed (everything under apps/<app>/ except sw.js) and the
stamp is written only when that hash differs from the one the last publish recorded. The hash
lives in tools/sw_state.json, which is committed with the round.
"""
import datetime, glob, hashlib, json, os, re

STATE = 'tools/sw_state.json'
stamp = datetime.datetime.now().strftime('%Y%m%d%H%M')


def app_hash(d):
    h = hashlib.sha1()
    for f in sorted(glob.glob(d + '/**/*', recursive=True)):
        if not os.path.isfile(f):
            continue
        rel = os.path.relpath(f, d)
        if rel == 'sw.js' or rel.endswith('.map'):
            continue
        h.update(rel.encode())
        try:
            h.update(open(f, 'rb').read())
        except Exception:
            h.update(b'?')
    return h.hexdigest()[:16]


try:
    state = json.load(open(STATE, encoding='utf-8'))
except Exception:
    state = {}

n = kept = 0
for f in sorted(glob.glob('apps/*/sw.js')):
    if '/_template/' in f:
        continue
    d = os.path.dirname(f)
    app = os.path.basename(d)
    want = app_hash(d)
    if state.get(app) == want:
        kept += 1
        continue
    s = open(f, encoding='utf-8').read()
    m = re.search(r'const VERSION = "([^"]+)"', s)
    if not m:
        continue
    cur = m.group(1)
    base = re.sub(r'-v\d{6,}$', '', cur)
    new = base + '-v' + stamp
    if cur != new:
        open(f, 'w', encoding='utf-8').write(s[:m.start(1)] + new + s[m.end(1):])
        n += 1
    state[app] = want

json.dump(state, open(STATE, 'w', encoding='utf-8'), indent=0, sort_keys=True)
print('service workers stamped', n, stamp, '· unchanged', kept)

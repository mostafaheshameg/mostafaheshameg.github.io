#!/usr/bin/env python3
"""Track products that a store's read no longer returns, so they leave the catalogue.

A row that disappears from a store's API keeps answering searches at yesterday's price until
someone notices. One read is not proof — a paging glitch or a timeout drops rows that still
exist — so a product is removed only after two consecutive reads both miss it, and it goes in
the same round as the second read. The state file lives in tools/ and holds, per store, the id
and the round tag when it first went missing.

usage: python3 tools/mark_missing.py STORE REFRESH_FILE [--tag TAG] [--write-remove]
       --write-remove  writes laqta-remove-<tag>.json for the ids confirmed missing twice, in the
                       shape tools/apply_refresh.py reads ({"mode":"remove","rows":[{id}]}).
"""
import glob, json, os, sys
import brotli

CH = 'apps/laqta/chunks'
args = [a for a in sys.argv[1:] if not a.startswith('--')]
if len(args) < 2:
    sys.exit('usage: mark_missing.py STORE REFRESH_FILE [--tag TAG] [--write-remove]')
store, refresh = args[0], args[1]
tag = ''
for i, a in enumerate(sys.argv):
    if a == '--tag' and i + 1 < len(sys.argv):
        tag = sys.argv[i + 1]
if not tag:
    m = os.path.basename(refresh).split('-')
    tag = m[3] if len(m) > 3 else 'unknown'
state_path = 'tools/missing-%s.json' % store
state = {}
if os.path.exists(state_path):
    state = json.load(open(state_path, encoding='utf-8'))

read = {r['id'] for r in json.load(open(refresh, encoding='utf-8')).get('rows') or [] if r.get('id')}
catalogue = {}
for p in glob.glob(os.path.join(CH, 'c-*.json.br')):
    for r in json.loads(brotli.decompress(open(p, 'rb').read()).decode('utf-8')):
        if r.get('s') == store:
            catalogue[r['id']] = r
missing_now = set(catalogue) - read
print('store %s: catalogue %d · read %d · missing now %d · known missing %d'
      % (store, len(catalogue), len(read), len(missing_now), len(state)))

confirmed, fresh = [], 0
for pid in missing_now:
    if pid in state:                       # missing in an earlier read too: proof enough
        confirmed.append(pid)
    else:
        state[pid] = tag
        fresh += 1
for pid in list(state):
    if pid not in missing_now:             # it came back: forget it
        del state[pid]

json.dump(state, open(state_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=0, sort_keys=True)
print('newly missing %d · confirmed missing twice %d · still tracked %d' % (fresh, len(confirmed), len(state)))
if confirmed:
    print('confirmed ids:', ' '.join(sorted(confirmed)[:12]), '…' if len(confirmed) > 12 else '')
    if '--write-remove' in sys.argv:
        out = 'laqta-remove-%s-%s.json' % (tag, store)
        json.dump({'mode': 'remove', 'label': 'missing twice: ' + store,
                   'rows': [{'id': pid} for pid in sorted(confirmed)]},
                  open(out, 'w', encoding='utf-8'), ensure_ascii=False)
        print('wrote', out, '· apply with: python3 tools/apply_refresh.py', out)

#!/usr/bin/env python3
"""Every live slot in rows.bin must have a card in its card page (mp/cp/cp-<store>-<page>.json).
A null there is a row the index counts and the store/section view can never draw (the build once
flushed a store's pages before its last deal and left 25,224 of them null).
usage: python3 tools/check_cards.py   (exit 1 on any missing card)"""
import json, os, struct, sys, collections
CH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'apps', 'laqta', 'chunks')
st = [s['id'] for s in json.load(open(CH + '/manifest.json'))['stores']]
b = open(CH + '/mp/rows.bin', 'rb').read()
cache, miss, live = {}, collections.Counter(), 0
for i in range(len(b) // 12):
    o = i * 12
    if b[o] == 255:
        continue
    live += 1
    s = st[struct.unpack_from('<H', b, o + 1)[0]]
    pg = struct.unpack_from('<H', b, o + 9)[0]
    pos = b[o + 11]
    k = (s, pg)
    if k not in cache:
        f = '%s/mp/cp/cp-%s-%d.json' % (CH, s, pg)
        cache[k] = json.load(open(f)) if os.path.exists(f) else None
    c = cache[k]
    if c is None or pos >= len(c) or c[pos] is None:
        miss[s] += 1
print('live slots %d · slots without a card %d' % (live, sum(miss.values())))
for s, n in miss.most_common(8):
    print('  ', s, n)
sys.exit(1 if miss else 0)

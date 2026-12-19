#!/usr/bin/env python3
"""Recount counts.chunkRows from the shard files that are about to ship.

Main 10:00 19/12: chunkRows was counted in the middle of the publish, and a later step rewrote a
shard (the withdrawn-row pass), so the manifest claimed one row fewer than the tree held and
gate_shards refused the round: shard rows 497151 ≠ chunkRows 497150. The number describes the
files, so it is counted from the files, last, after every write — the index total (`total`) is a
different number and is left alone.

usage: python3 tools/recount_chunkrows.py [--chunks apps/laqta/chunks]
"""
import argparse, glob, json, os, sys

try:
    import brotli
except ImportError:
    sys.exit('recount_chunkrows: brotli missing')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--chunks', default=os.path.join('apps', 'laqta', 'chunks'))
    a = ap.parse_args()
    man_p = os.path.join(a.chunks, 'manifest.json')
    man = json.load(open(man_p, encoding='utf-8'))
    rows = 0
    files = 0
    for p in sorted(glob.glob(os.path.join(a.chunks, 'c-*.json.br'))):
        try:
            arr = json.loads(brotli.decompress(open(p, 'rb').read()).decode('utf-8'))
        except Exception as e:
            sys.exit('recount_chunkrows: %s unreadable — %s' % (os.path.basename(p), e))
        if not isinstance(arr, list):
            sys.exit('recount_chunkrows: %s is %s, not a list' % (os.path.basename(p), type(arr).__name__))
        rows += len(arr)
        files += 1
    old = (man.get('counts') or {}).get('chunkRows')
    man.setdefault('counts', {})['chunkRows'] = rows
    tmp = man_p + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(man, f, ensure_ascii=False, separators=(',', ':'))
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, man_p)
    print('recount_chunkrows: %d files · %d rows (was %s) · index total %s' % (files, rows, old, man.get('total')))


if __name__ == '__main__':
    main()

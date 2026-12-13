#!/usr/bin/env python3
"""check_index_stamp.py - refuse a publish whose search shards are not the current rows.bin.

The s2/s3 shards are a copy of mp/rows.bin, and the section pills and category filters read the
category byte out of those shards. A rows.bin rebuilt without apps/laqta/tools/build_search_v2.py
leaves every category change invisible while the catalogue looks correct, so the round stops here
instead of shipping numbers that disagree with the rows behind them.

usage: python3 tools/check_index_stamp.py [--chunks apps/laqta/chunks]
"""
import argparse, hashlib, json, os, sys


def md5(path):
    h = hashlib.md5()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--chunks', default='apps/laqta/chunks')
    a = ap.parse_args()
    rows = os.path.join(a.chunks, 'mp', 'rows.bin')
    stamp_p = os.path.join(a.chunks, 's2', 'index_stamp.json')
    man_p = os.path.join(a.chunks, 'manifest.json')
    for p in (rows, stamp_p, man_p):
        if not os.path.exists(p):
            sys.exit('check_index_stamp: missing %s' % p)
    stamp = json.load(open(stamp_p, encoding='utf-8'))
    man = json.load(open(man_p, encoding='utf-8'))
    cats = (man.get('counts') or {}).get('cat') or {}
    total = sum(cats.values())
    live = md5(rows)
    if stamp.get('rows_md5') != live:
        sys.exit('check_index_stamp: the search shards were built from a different rows.bin '
                 '(shards %s, rows.bin %s) - run apps/laqta/tools/build_search_v2.py'
                 % (str(stamp.get('rows_md5'))[:8], live[:8]))
    if stamp.get('rows') and total and stamp['rows'] != total:
        sys.exit('check_index_stamp: the shards hold %s rows, the catalogue holds %s'
                 % (stamp['rows'], total))
    cats_md5 = hashlib.md5(json.dumps(cats, sort_keys=True).encode()).hexdigest()
    if stamp.get('cats_md5') and stamp['cats_md5'] != cats_md5:
        sys.exit('check_index_stamp: the shards were built with a different category split - '
                 'run apps/laqta/tools/build_search_v2.py')
    rules = ''
    for rp in ('tools/cat_fix.json', 'tools/build_search.js'):
        try:
            rules += open(rp, encoding='utf-8').read()
        except Exception:
            pass
    if stamp.get('rules_md5') and stamp['rules_md5'] != hashlib.md5(rules.encode()).hexdigest():
        sys.exit('check_index_stamp: the category rules changed after the shards were built - '
                 'run apps/laqta/tools/build_search_v2.py')
    print('OK — the search shards match rows.bin (%s, %s rows, %s)'
          % (live[:8], total, stamp.get('updated', '')))
    return 0


if __name__ == '__main__':
    sys.exit(main())

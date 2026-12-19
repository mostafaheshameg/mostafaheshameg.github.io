#!/usr/bin/env python3
"""Recount counts.cat from the shard files that are about to ship.

Main 12:33 19/12: the section numbers alternated between two states every ~20 minutes while the
total stayed put — fashion 184,588 in one build, 183,992 in the next, and the same ~835 products
moved back and forth. The cause is order, not data: build_search stamps counts.cat from the index
it just built, and unify_cats then moves rows between sections, so the manifest described the
tree as it was before the fix-up. The next build indexed the fixed tree, moved the rows back, and
the numbers flipped again.

counts.cat now comes from the shards themselves, last, after every writer — the same rule the row
count follows.

usage: python3 tools/recount_cats.py [--chunks apps/laqta/chunks]
"""
import argparse, glob, json, os, sys

try:
    import brotli
except ImportError:
    sys.exit('recount_cats: brotli missing')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--chunks', default=os.path.join('apps', 'laqta', 'chunks'))
    a = ap.parse_args()
    man_p = os.path.join(a.chunks, 'manifest.json')
    man = json.load(open(man_p, encoding='utf-8'))
    counts = {}
    rows = 0
    for p in sorted(glob.glob(os.path.join(a.chunks, 'c-*.json.br'))):
        try:
            arr = json.loads(brotli.decompress(open(p, 'rb').read()).decode('utf-8'))
        except Exception as e:
            sys.exit('recount_cats: %s unreadable — %s' % (os.path.basename(p), e))
        rows += len(arr)
        # the row's own section, not the file it sits in: the shards are store partitions, so a
        # home row lives in c-fashion-3.json.br as often as not
        for r in arr:
            if not isinstance(r, dict):
                continue
            if r.get('av') in (0, False):
                continue   # withdrawn: no slot in the index, no section a reader can browse
            c = str(r.get('c') or 'other')
            counts[c] = counts.get(c, 0) + 1
    old = (man.get('counts') or {}).get('cat') or {}
    man.setdefault('counts', {})['cat'] = counts
    tmp = man_p + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(man, f, ensure_ascii=False, separators=(',', ':'))
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, man_p)
    moved = [k for k in set(list(old) + list(counts)) if old.get(k) != counts.get(k)]
    print('recount_cats: %s · %d rows · changed %s'
          % (json.dumps(counts, ensure_ascii=False, sort_keys=True), rows,
             ', '.join('%s %s→%s' % (k, old.get(k), counts.get(k)) for k in sorted(moved)) or 'nothing'))


if __name__ == '__main__':
    main()

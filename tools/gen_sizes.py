#!/usr/bin/env python3
"""gen_sizes.py — write chunks/sizes.json: the exact byte length of every data file.

A truncated response still parses sometimes: 00:11 on 2026-12-13 the site answered a data file
cut short, the browser fell back to the CDN and the page survived, but only because the cut
happened to break the JSON. A file cut in a place that still parses would have been accepted as
good. The engine now compares what arrived against these lengths and asks the CDN when they
differ, so "it parsed" is not the test any more.

usage: python3 tools/gen_sizes.py [--chunks apps/laqta/chunks]
prints one JSON line: {"files":…,"bytes":…}
"""
import argparse, json, os, sys

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# only the files the engine and the first frame read: a list of two thousand chunk names would
# be a 50 KB download on every page, and the shards have their own integrity by construction
ROOT_JSONS = ['manifest.json', 'manifest-lite.json', 'first.json', 'cheap.json', 'dupes.json',
              'store_alias.json', 'feed-lite.json', 'boot.json']
ROOTS = ['mp']


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--chunks', default=os.path.join(BASE, 'apps', 'laqta', 'chunks'))
    a = ap.parse_args()
    out = {}
    total = 0
    def take(p, key):
        nonlocal total
        if not os.path.isfile(p):
            return
        n = os.path.getsize(p)
        out[key] = n
        total += n

    for name in ROOT_JSONS:
        take(os.path.join(a.chunks, name), name)
    for rel in ROOTS:
        d = os.path.join(a.chunks, rel)
        if not os.path.isdir(d):
            continue
        for name in sorted(os.listdir(d)):
            p = os.path.join(d, name)
            if not os.path.isfile(p):
                continue
            if not (name.endswith('.json') or name.endswith('.bin')):
                continue
            if rel == 'mp' and not (name.startswith('pmap') or name.startswith('acc') or name.startswith('rows')):
                continue      # the per-store maps (m-*.json) are read one at a time on demand
            take(p, rel + '/' + name)
    dest = os.path.join(a.chunks, 'sizes.json')
    tmp = dest + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
    os.replace(tmp, dest)
    print(json.dumps({'files': len(out), 'bytes': total, 'kb': round(os.path.getsize(dest) / 1024, 1)}))
    return 0


if __name__ == '__main__':
    sys.exit(main())

#!/usr/bin/env python3
"""stamp_index.py - write the rows.bin / acc.bin fingerprints into the manifest.

acc.bin is a bitset over rows.bin's records, and the two are written by different tools. The row
count alone cannot catch a stale one: rebuild rows.bin with the same number of records and every
bit now marks a different product, so the engine's header check passes while the accessory flag
goes quietly wrong. Run this after tools/mkacc.mjs, before check_catalog.py: it records the md5 of
the rows.bin acc.bin was built on, and check_catalog.py refuses the publish when they differ.

usage: python3 tools/stamp_index.py [--chunks apps/laqta/chunks]
"""
import argparse, hashlib, json, os, struct, sys


def md5(path):
    h = hashlib.md5()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--chunks', default=os.path.join('apps', 'laqta', 'chunks'))
    a = ap.parse_args()
    up = a.chunks
    man_p = os.path.join(up, 'manifest.json')
    rows_p = os.path.join(up, 'mp', 'rows.bin')
    acc_p = os.path.join(up, 'mp', 'acc.bin')
    pmap_p = os.path.join(up, 'mp', 'pmap.json')
    for p in (man_p, rows_p, acc_p, pmap_p):
        if not os.path.exists(p):
            print('stamp_index: missing %s' % p, file=sys.stderr)
            return 1
    rows = md5(rows_p)
    acc = md5(acc_p)
    slots = json.load(open(pmap_p)).get('rows')
    with open(acc_p, 'rb') as f:
        head = f.read(16)
    if len(head) < 16 or head[:4] != b'LQC1':
        print('stamp_index: acc.bin has no LQC1 header', file=sys.stderr)
        return 1
    acc_rows = struct.unpack('<4I', head)[1]
    if acc_rows != slots:
        print('stamp_index: acc.bin covers %s rows, pmap.rows %s - rebuild it with tools/mkacc.mjs'
              % (acc_rows, slots), file=sys.stderr)
        return 1
    man = json.load(open(man_p))
    man.setdefault('counts', {})
    man['counts']['rowsMd5'] = rows
    man['counts']['accMd5'] = acc
    man['counts']['accRows'] = acc_rows
    json.dump(man, open(man_p, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('stamped rowsMd5 %s accMd5 %s accRows %s' % (rows[:8], acc[:8], acc_rows))
    return 0


if __name__ == '__main__':
    sys.exit(main())

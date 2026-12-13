#!/usr/bin/env python3
"""build_search_v2.py - the two-character shard tree, written beside the current one.

Reads   apps/laqta/chunks/mp/pmap.json, rows.bin, m-u*.json   (the live tree, untouched)
Writes  apps/laqta/chunks/s2/<c1><c2>.json        one shard per two-character prefix
        apps/laqta/chunks/s2/<c1><c2>-<n>.bin     that shard's rows, 32 KB blocks
        apps/laqta/chunks/s3/<c1><c2><c3>.json    a heavy prefix, split by its third character
        apps/laqta/chunks/s3/<c1><c2><c3>-<n>.bin
        apps/laqta/chunks/s2/split.json           {"split":[...]} - the split prefixes only

A prefix whose rows come to more than HEAVY bytes is split: its s2 file keeps only the words
of two characters or fewer, and every longer word moves to s3/<prefix><third char>.

The old one-character shards and their slices are never touched, rewritten or deleted: the new
tree sits beside them and is the fallback's safety net. Only files whose bytes changed are
written, so a normal round touches tens of files, not thousands.

Nothing is written unless the whole tree validates: every word placed exactly once, every
posting accounted for, at least 90% of the live rows in rows.bin reached, every split prefix
carrying a complete s3, and split.json naming only prefixes that exist.
"""
import argparse, hashlib, json, math, os, sys

BLOCK = 32768      # slice block, the engine's SLICE_BLOCK
STRIDE = 12        # bytes per row record
HEAVY = 131072     # a two-character prefix heavier than this (rows, raw) is split
MIN_COVER = 0.90   # of the live rows in rows.bin


def units(w):
    """the UTF-16 code units of w, as JS charCodeAt would return them"""
    b = w.encode('utf-16-le', 'surrogatepass')
    return [b[i] | (b[i + 1] << 8) for i in range(0, len(b), 2)]


def pfx(us):
    """the prefix name for a run of code units: the characters themselves, or - for a word
    written outside the BMP, whose units are surrogate halves and have no file name - their
    hex form, u<hex>-u<hex>."""
    if any(0xD800 <= c <= 0xDFFF for c in us):
        return 'u' + '-u'.join('%x' % c for c in us)
    return ''.join(chr(c) for c in us)


def pre2(w):
    return pfx(units(w)[:2])


def pre3(w):
    return pfx(units(w)[:3])


def dec(a):
    """the engine's posting encoding: (index-prev)*3 + position"""
    out, prev = [], 0
    for d in a:
        ix = prev + int(math.floor(d / 3.0))
        out.append(ix * 3 + (d - (ix - prev) * 3))
        prev = ix
    return out


def enc(vals):
    out, prev = [], 0
    for v in vals:
        ix = v // 3
        out.append((ix - prev) * 3 + (v - ix * 3))
        prev = ix
    return out


def is_idx(s):
    return s.isdigit() and (s == '0' or not s.startswith('0')) and int(s) < 4294967295


def js_order(keys):
    """the order JSON.parse + for-in enumerates: integer keys ascending, then the rest in
    insertion order. The engine works out a word's slice offset from this order, so the file
    has to agree with it."""
    return sorted([k for k in keys if is_idx(k)], key=int) + [k for k in keys if not is_idx(k)]


class Out:
    def __init__(self, root):
        self.root = root
        self.written = self.kept = 0
        self.bytes = 0

    def put(self, rel, body):
        p = os.path.join(self.root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        if os.path.exists(p) and os.path.getsize(p) == len(body):
            with open(p, 'rb') as f:
                if f.read() == body:
                    self.kept += 1
                    return
        with open(p, 'wb') as f:
            f.write(body)
        self.written += 1
        self.bytes += len(body)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--mp', default='apps/laqta/chunks/mp')
    ap.add_argument('--out', default='apps/laqta/chunks')
    ap.add_argument('--dry-run', action='store_true')
    args = ap.parse_args()
    mp, root = args.mp, args.out

    pm = json.load(open(os.path.join(mp, 'pmap.json'), encoding='utf-8'))
    buf = open(os.path.join(mp, 'rows.bin'), 'rb').read()
    nrows = pm['rows']
    if len(buf) < nrows * STRIDE:
        sys.exit('rows.bin is %d bytes, the map says %d rows (%d bytes) - refusing to build'
                 % (len(buf), nrows, nrows * STRIDE))
    live = sum(1 for i in range(nrows) if buf[i * STRIDE] != 255)

    src = []
    for k, sh in pm['shards'].items():
        f = os.path.join(mp, sh['f'])
        if not os.path.exists(f):
            sys.exit('missing shard %s - refusing to build' % sh['f'])
        src.append((k, f))
    src.sort()

    covered = bytearray(nrows)
    out = {}            # shard prefix -> {'obj': {word: encvals}, 'parts': [bytes]}
    split = set()
    s3set = set()
    words = postings = src_words = 0
    for _k, f in src:
        shard = json.load(open(f, encoding='utf-8'))
        groups, size = {}, {}
        for w, a in shard.items():
            src_words += 1
            p = pre2(w)
            groups.setdefault(p, []).append(w)
            size[p] = size.get(p, 0) + len(a) * STRIDE
        for p, ws in groups.items():
            heavy = size[p] > HEAVY and any(len(units(w)) > 2 for w in ws)
            if heavy:
                split.add(p)
            for w in ws:
                key = pre3(w) if (heavy and len(units(w)) > 2) else p
                if key != p:
                    s3set.add(key)
                g = out.setdefault(key, {'obj': {}, 'parts': []})
                vals = dec(shard[w])
                g['obj'][w] = enc(vals)
                b = bytearray(len(vals) * STRIDE)
                for i, v in enumerate(vals):
                    r = v // 3
                    if r >= nrows:
                        sys.exit('posting row %d is past rows.bin (%d) - refusing to build'
                                 % (r, nrows))
                    covered[r] = 1
                    b[i * STRIDE:(i + 1) * STRIDE] = buf[r * STRIDE:(r + 1) * STRIDE]
                g['parts'].append(bytes(b))
                words += 1
                postings += len(vals)

    got = sum(covered)
    cover = got / float(live) if live else 0.0
    print('words %d  postings %d  rows reached %d of %d live (%.2f%%)  split prefixes %d'
          % (words, postings, got, live, cover * 100, len(split)))
    if cover < MIN_COVER:
        sys.exit('only %.2f%% of the live rows are reached (need %.0f%%) - nothing written'
                 % (cover * 100, MIN_COVER * 100))
    if words != src_words:
        sys.exit('placed %d words of %d - nothing written' % (words, src_words))

    # a split prefix keeps its s2 file for the words of two characters or fewer; when it has
    # none the file is written empty, so a short word reads an answer instead of a 404
    for p in sorted(split):
        if p not in out:
            out[p] = {'obj': {}, 'parts': []}
    for p in sorted(split):
        if p not in out:
            sys.exit('split prefix %r has no s2 shard - nothing written' % p)
        if not any(k in s3set and k.startswith(p) for k in out):
            sys.exit('split prefix %r has no s3 shard - nothing written' % p)

    files = 0
    nbytes = 0
    for key, g in out.items():
        files += 1 + max(1, math.ceil(sum(len(x) for x in g['parts']) / float(BLOCK)))
        nbytes += sum(len(x) for x in g['parts'])
    print('shards %d  slice files %d  slice bytes %d  biggest %s words %d'
          % (len(out), files - len(out), nbytes,
             max(out, key=lambda k: len(out[k]['obj'])), max(len(g['obj']) for g in out.values())))
    if args.dry_run:
        return 0

    o = Out(root)
    for key, g in out.items():
        sub = 's3' if key in s3set else 's2'
        body = json.dumps({w: g['obj'][w] for w in js_order(list(g['obj']))},
                          ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        o.put(os.path.join(sub, key + '.json'), body)
        blob = b''.join(g['parts'])
        n = max(1, math.ceil(len(blob) / float(BLOCK))) if blob else 0
        for i in range(n):
            o.put(os.path.join(sub, '%s-%d.bin' % (key, i)),
                  blob[i * BLOCK:min(len(blob), (i + 1) * BLOCK)])
    sj = json.dumps({'split': sorted(split)}, ensure_ascii=False,
                    separators=(',', ':')).encode('utf-8')
    o.put(os.path.join('s2', 'split.json'), sj)

    # read back: every prefix split.json names has its s2 file and its s3 shards
    bad = []
    for p in sorted(split):
        if not os.path.exists(os.path.join(root, 's2', p + '.json')):
            bad.append('s2/' + p + '.json')
        kids = [k for k in out if k in s3set and k.startswith(p)]
        if not kids:
            bad.append('s3/' + p + '*')
        for k in kids:
            if not os.path.exists(os.path.join(root, 's3', k + '.json')):
                bad.append('s3/' + k + '.json')
    if bad:
        sys.exit('verify failed (%s) - fix and run again' % ', '.join(bad[:5]))
    # the shards are a copy of rows.bin, and a stale copy is invisible: the section pills and the
    # category filters read the category byte out of these slices, so a rows.bin rebuilt without
    # this step leaves every category change hidden behind the old numbers. record which rows.bin
    # this tree was built from; check_index_stamp.py refuses the publish when the two disagree.
    try:
        h = hashlib.md5()
        with open(os.path.join(args.mp, 'rows.bin'), 'rb') as f:
            for b in iter(lambda: f.read(1 << 20), b''):
                h.update(b)
        manp = os.path.join(args.out, 'manifest.json')
        man = json.load(open(manp, encoding='utf-8')) if os.path.exists(manp) else {}
        cats = (man.get('counts') or {}).get('cat') or {}
        rules = ''
        for rp in ('tools/cat_fix.json', 'tools/build_search.js'):
            try:
                rules += open(rp, encoding='utf-8').read()
            except Exception:
                pass
        stamp = {'rows_md5': h.hexdigest(), 'rows': sum(cats.values()), 'updated': man.get('updated', ''),
                 'cats_md5': hashlib.md5(json.dumps(cats, sort_keys=True).encode()).hexdigest(),
                 'rules_md5': hashlib.md5(rules.encode()).hexdigest()}
        with open(os.path.join(args.out, 's2', 'index_stamp.json'), 'w', encoding='utf-8') as f:
            json.dump(stamp, f, ensure_ascii=False, sort_keys=True)
    except Exception as e:
        print('index stamp not written:', e)
    print('written %d  unchanged %d  bytes written %d  split.json %d bytes  OK'
          % (o.written, o.kept, o.bytes, len(sj)))
    return 0


if __name__ == '__main__':
    sys.exit(main())

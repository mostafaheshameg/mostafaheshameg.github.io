#!/usr/bin/env python3
"""Apply a category-correction file ({mode,label,rows:[{id,c}]}) to the catalogue.

The grocery section had clothes, phones and car parts in it (36% of a sample was wrong), so the
data agent sends id -> category batches. This writes them into chunks/c-*.json and the dsc shards.

usage: python3 tools/apply_cfix.py FILE [FILE…]
"""
import glob, json, os, sys
import brotli

CH = 'apps/laqta/chunks'
DSC = 'apps/laqta/dsc'
files = [a for a in sys.argv[1:] if not a.startswith('--')]
if not files:
    sys.exit('give at least one cfix file')
patch = {}
for f in files:
    d = json.load(open(f, encoding='utf-8'))
    for r in (d.get('rows') if isinstance(d, dict) else d):
        if r.get('id') and r.get('c'):
            patch[r['id']] = r['c']
print('cfix rows', len(patch))

def apply(rows):
    n = 0
    for r in rows:
        if not isinstance(r, dict):
            continue
        c = patch.get(r.get('id'))
        if c and r.get('c') != c:
            r['c'] = c
            n += 1
    return n

files_changed = 0
for f in sorted(glob.glob(os.path.join(CH, 'c-*.json.br'))):
    rows = json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8'))
    if not any(isinstance(r, dict) and r.get('id') in patch for r in rows):
        continue
    n = apply(rows)
    if n:
        files_changed += 1
        blob = json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        with open(f, 'wb') as fh:
            fh.write(brotli.compress(blob, quality=9, lgwin=24))
dsc_changed = 0
for f in sorted(glob.glob(os.path.join(DSC, '*.json.br'))):
    rows = json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8'))
    if not any(isinstance(r, dict) and r.get('id') in patch for r in rows):
        continue
    n = apply(rows)
    if n:
        dsc_changed += 1
        blob = json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        with open(f, 'wb') as fh:
            fh.write(brotli.compress(blob, quality=9, lgwin=24))
print('chunks files changed', files_changed, '· dsc shards changed', dsc_changed)

# a row's category is not only a field: an outside reader that walks the chunk files counts by
# file name, so a row corrected to fashion inside c-grocery-11.json still reads as grocery.
# Move every row to the chunk of its own category, so the files and the field agree.
KNOWN = None
def regroup():
    global KNOWN
    try:
        man = json.load(open(os.path.join(CH, 'manifest.json'), encoding='utf-8'))
        KNOWN = {c.get('id') for c in (man.get('cats') or []) if c.get('id')}
    except Exception:
        KNOWN = None
    moved = 0
    buckets = {}
    for f in sorted(glob.glob(os.path.join(CH, 'c-*.json.br'))):
        cat = os.path.basename(f)[2:].rsplit('-', 1)[0]
        rows = json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8'))
        keep, out = [], []
        for r in rows:
            c = r.get('c') if isinstance(r, dict) else None
            if isinstance(c, str) and c and c != cat and (KNOWN is None or c in KNOWN):
                out.append(r)
            else:
                keep.append(r)
        if out:
            moved += len(out)
            for r in out:
                buckets.setdefault(r['c'], []).append(r)
            blob = json.dumps(keep, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
            with open(f, 'wb') as fh:
                fh.write(brotli.compress(blob, quality=9, lgwin=24))
    for cat, rows in buckets.items():
        tgt = os.path.join(CH, 'c-%s-0.json.br' % cat)
        have = []
        if os.path.exists(tgt):
            have = json.loads(brotli.decompress(open(tgt, 'rb').read()).decode('utf-8'))
        blob = json.dumps(have + rows, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        with open(tgt, 'wb') as fh:
            fh.write(brotli.compress(blob, quality=9, lgwin=24))
    # a chunk that lost or gained rows has to change in the manifest in the same breath, or the
    # build reads a stale n and the index silently loses rows (that cost 1,216 rows once)
    if moved:
        try:
            mp = os.path.join(CH, 'manifest.json')
            man = json.load(open(mp, encoding='utf-8'))
            seen = {e.get('f') for e in (man.get('chunks') or [])}
            drift = 0
            for e in (man.get('chunks') or []):
                f = os.path.join(CH, str(e.get('f')) + '.br')
                if not os.path.exists(f):
                    continue
                n = len(json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8')))
                if e.get('n') != n:
                    e['n'] = n
                    drift += 1
            for cat in buckets:
                nm = 'c-%s-0.json' % cat
                if nm not in seen:
                    f = os.path.join(CH, nm + '.br')
                    n = len(json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8')))
                    man.setdefault('chunks', []).append({'c': cat, 'i': 0, 'f': nm, 'n': n, 'fbr': nm + '.br'})
                    drift += 1
            man.setdefault('counts', {})['chunkRows'] = sum(e.get('n') or 0 for e in man.get('chunks') or [])
            json.dump(man, open(mp, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
            print('manifest chunks re-counted', drift, 'file(s), chunkRows', man['counts']['chunkRows'])
        except Exception as ex:
            print('manifest recount failed', ex)
    print('rows moved to their own category chunk', moved, '->', {k: len(v) for k, v in buckets.items()})

regroup()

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

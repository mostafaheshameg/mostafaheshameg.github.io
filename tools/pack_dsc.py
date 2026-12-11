#!/usr/bin/env python3
"""Pack apps/laqta/dsc/<shard>.json -> <shard>.json.br (brotli) and drop the plain file.

dsc is build input only (nothing on the site fetches it), so it ships compressed:
brotli beats gzip by ~26% on this data. Readers (build_search.js, check_catalog.py)
take .json.br, .json.gz or .json, so a writer that still emits plain JSON keeps
working; run this again before the build.

usage: python3 tools/pack_dsc.py [--root apps/laqta/dsc] [--check]
"""
import glob, gzip, json, os, sys
import brotli

ROOT = 'apps/laqta/dsc'
if '--root' in sys.argv:
    ROOT = sys.argv[sys.argv.index('--root') + 1]
CHECK = '--check' in sys.argv
RECOMPRESS = '--recompress' in sys.argv
Q = int(sys.argv[sys.argv.index('--quality') + 1]) if '--quality' in sys.argv else 9

def packed_files():
    return sorted(glob.glob(os.path.join(ROOT, '*.json.br')))

if CHECK:
    plain = glob.glob(os.path.join(ROOT, '*.json'))
    print('br', len(packed_files()), 'plain', len(plain))
    sys.exit(1 if plain else 0)

raw = packed = rows = n = 0
srcs = glob.glob(os.path.join(ROOT, '*.json')) + glob.glob(os.path.join(ROOT, '*.json.gz'))
if RECOMPRESS:
    srcs = glob.glob(os.path.join(ROOT, '*.json.br'))
for f in sorted(srcs):
    base = f[:-3] if (f.endswith('.gz') or f.endswith('.br')) else f
    if f.endswith('.gz'):
        b = gzip.decompress(open(f, 'rb').read())
    elif f.endswith('.br'):
        b = brotli.decompress(open(f, 'rb').read())
    else:
        b = open(f, 'rb').read()
    a = json.loads(b)
    out = brotli.compress(b, quality=Q, lgwin=24)
    assert json.loads(brotli.decompress(out)) == a, f
    with open(base + '.br', 'wb') as fh:
        fh.write(out)
    if f != base + '.br':
        os.remove(f)
    raw += len(b); packed += len(out); rows += len(a); n += 1
print('packed %d files, %d rows: %.1f MB -> %.1f MB (%.1fx)'
      % (n, rows, raw / 1e6, packed / 1e6, (raw / packed) if packed else 0))
tot = sum(os.path.getsize(f) for f in packed_files())
print('dsc now %.1f MB in %d files' % (tot / 1e6, len(packed_files())))

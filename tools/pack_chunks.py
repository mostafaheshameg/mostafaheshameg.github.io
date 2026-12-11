#!/usr/bin/env python3
"""Pack chunks/c-*.json -> c-*.json.br and drop the plain file.

The catalogue chunks are build input only: nothing the live app fetches reads them (the app
reads chunks/sb-* slices, rows.bin, pmap.json and manifest.json). 176 MB of JSON ships as
about 25 MB of brotli. Readers use tools/jsonbr.py, so a writer that still emits plain JSON
keeps working — run this again before the build.

usage: python3 tools/pack_chunks.py [--root apps/laqta/chunks]
"""
import glob, json, os, sys
import brotli

ROOT = 'apps/laqta/chunks'
if '--root' in sys.argv:
    ROOT = sys.argv[sys.argv.index('--root') + 1]
raw = packed = rows = n = 0
for f in sorted(glob.glob(os.path.join(ROOT, 'c-*.json'))):
    b = open(f, 'rb').read()
    a = json.loads(b)
    out = brotli.compress(b, quality=9, lgwin=24)
    assert json.loads(brotli.decompress(out)) == a, f
    with open(f + '.br', 'wb') as fh:
        fh.write(out)
    os.remove(f)
    raw += len(b); packed += len(out); rows += len(a); n += 1
print('packed %d chunk files, %d rows: %.1f MB -> %.1f MB (%.1fx)'
      % (n, rows, raw / 1e6, packed / 1e6, (raw / packed) if packed else 0))
tot = sum(os.path.getsize(x) for x in glob.glob(os.path.join(ROOT, 'c-*.json.br')))
print('chunks now %.1f MB in %d files' % (tot / 1e6, len(glob.glob(os.path.join(ROOT, 'c-*.json.br')))))

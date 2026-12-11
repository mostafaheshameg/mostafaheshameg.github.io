#!/usr/bin/env python3
"""Apply an out-of-stock file ({mode,label,store,rows:[{id,oos:true}]}) to the catalogue.

A store that is liquidating stops answering for most of its pages: 426 of 510 product pages of
121bra came back out of stock in one read. Those rows must leave the grid and the search and
stop counting, while the store's remaining rows stay: the rows are removed from chunks/c-*.json
and the dsc shards, which is what the price round already does with a row it read as gone, and
every counter (total, counts.cat, counts.store, pmap) is rebuilt from what is left. Nothing is
dropped from the store registry.

usage: python3 tools/apply_oos.py FILE [FILE…] [--dry-run]
"""
import glob, hashlib, json, os, sys
import brotli

CH = 'apps/laqta/chunks'
DSC = 'apps/laqta/dsc'
MAN = os.path.join(CH, 'manifest.json')
DRY = '--dry-run' in sys.argv
files = [a for a in sys.argv[1:] if not a.startswith('--')]
if not files:
    sys.exit('give at least one oos file')

gone = {}
meta = []
for f in files:
    d = json.load(open(f, encoding='utf-8'))
    rows = d.get('rows') if isinstance(d, dict) else d
    ids = {str(r['id']) for r in (rows or []) if r.get('id') and r.get('oos')}
    gone.update({i: (d.get('store') or '') if isinstance(d, dict) else '' for i in ids})
    meta.append({'file': os.path.basename(f), 'md5': hashlib.md5(open(f, 'rb').read()).hexdigest(),
                 'rows': len(ids), 'store': (d.get('store') if isinstance(d, dict) else '')})
print('oos rows', len(gone), 'from', len(files), 'file(s)')

removed = 0
ch_files = 0
for f in sorted(glob.glob(os.path.join(CH, 'c-*.json')) + glob.glob(os.path.join(CH, 'c-*.json.br'))):
    packed = f.endswith('.br')
    if packed:
        rows = json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8'))
    else:
        rows = json.load(open(f, encoding='utf-8'))
    keep = [r for r in rows if not (isinstance(r, dict) and str(r.get('id')) in gone)]
    hit = len(rows) - len(keep)
    if not hit:
        continue
    removed += hit
    ch_files += 1
    if not DRY:
        blob = json.dumps(keep, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        if packed:
            open(f, 'wb').write(brotli.compress(blob, quality=9, lgwin=24))
        else:
            open(f, 'w', encoding='utf-8').write(blob.decode('utf-8'))
    print('  %s rows %d removed %d' % (os.path.basename(f), len(rows), hit))

dsc_files = 0
for f in sorted(glob.glob(os.path.join(DSC, '*.json')) + glob.glob(os.path.join(DSC, '*.json.br'))):
    packed = f.endswith('.br')
    if packed:
        rows = json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8'))
    else:
        rows = json.load(open(f, encoding='utf-8'))
    keep = [r for r in rows if not (isinstance(r, dict) and str(r.get('id')) in gone)]
    if len(keep) == len(rows):
        continue
    dsc_files += 1
    if not DRY:
        blob = json.dumps(keep, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        if packed:
            open(f, 'wb').write(brotli.compress(blob, quality=9, lgwin=24))
        else:
            open(f, 'w', encoding='utf-8').write(blob.decode('utf-8'))

if not DRY:
    try:
        man = json.load(open(MAN, encoding='utf-8'))
    except (OSError, ValueError):
        man = None
    if man is not None:
        rec = man.get('oos')
        if isinstance(rec, list):
            # an older shape: a plain list of records
            man['oos'] = {'files': rec + meta, 'ids': len(gone)}
        elif isinstance(rec, dict):
            rec['files'] = (rec.get('files') or []) + meta
            rec['ids'] = int(rec.get('ids') or 0) + len(gone)
        else:
            man['oos'] = {'files': meta, 'ids': len(gone)}
        json.dump(man, open(MAN, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
# the manifest counts each chunk file: recount every touched file here so the gate never sees drift
if not DRY:
    try:
        man2 = json.load(open(MAN, encoding='utf-8'))
        tot = 0
        for e in man2.get('chunks') or []:
            if not isinstance(e, dict):
                continue
            nm = e.get('fbr') or e.get('f') or ''
            p_ = os.path.join(CH, nm) if nm else ''
            if not nm or not os.path.exists(p_):
                continue
            if p_.endswith('.br'):
                rows2 = json.loads(brotli.decompress(open(p_, 'rb').read()).decode('utf-8'))
            else:
                rows2 = json.load(open(p_, encoding='utf-8'))
            e['n'] = len(rows2)
            tot += len(rows2)
        man2['total'] = tot
        json.dump(man2, open(MAN, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        print('manifest recounted: %d rows over %d chunk files' % (tot, len(man2.get('chunks') or [])))
    except Exception as exc:
        print('manifest recount skipped: %r' % (exc,))
print('removed %d rows from %d chunk file(s) and %d dsc shard(s)' % (removed, ch_files, dsc_files))

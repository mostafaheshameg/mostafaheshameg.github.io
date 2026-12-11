#!/usr/bin/env python3
"""Round every price in the catalogue to a whole pound, in one pass.

A shop that was not read today kept its old fractional price, so the range chip showed
«من ١١٤٫٩٥» on a build where every freshly read row was whole. The fix is one sweep over the
chunk files, not a rule in the reader: p and o both round, pct is recomputed from the two, and
a row with no discount left drops its struck-through price.
"""
import glob, json, os, sys

CH = 'apps/laqta/chunks'


def newpct(o, p):
    try:
        o = float(o); p = float(p)
    except (TypeError, ValueError):
        return None
    if not (o > 0 and p >= 0) or o <= p:
        return None
    return int(round((o - p) / o * 100))


def main():
    dry = '--dry-run' in sys.argv
    files = sorted(glob.glob(os.path.join(CH, 'c-*.json')) + glob.glob(os.path.join(CH, 'c-*.json.br')))
    changed_rows = 0
    changed_files = 0
    for f in files:
        packed = f.endswith('.br')
        if packed:
            import brotli
            rows = json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8'))
        else:
            rows = json.load(open(f, encoding='utf-8'))
        n = 0
        for r in rows:
            if not isinstance(r, dict):
                continue
            touched = False
            for k in ('p', 'o'):
                v = r.get(k)
                if isinstance(v, (int, float)) and float(v) != round(float(v)):
                    r[k] = int(round(float(v)))
                    touched = True
            if touched:
                pc = newpct(r.get('o'), r.get('p'))
                if pc is None:
                    if r.get('pct'):
                        r['pct'] = 0
                        if r.get('o') is not None:
                            r['o'] = r.get('p')
                elif r.get('pct') != pc:
                    r['pct'] = pc
                n += 1
        if n:
            changed_files += 1
            changed_rows += n
            if not dry:
                blob = json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
                if packed:
                    import brotli
                    open(f, 'wb').write(brotli.compress(blob, quality=9, lgwin=24))
                else:
                    open(f, 'w', encoding='utf-8').write(blob.decode('utf-8'))
                # read back: a killed write once left a zero-byte chunk
                back = json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8')) if packed else json.load(open(f, encoding='utf-8'))
                assert len(back) == len(rows), f
            print('  %s rows %d rounded %d' % (os.path.basename(f), len(rows), n))
    print('rounded %d rows in %d files%s' % (changed_rows, changed_files, ' (dry run)' if dry else ''))


if __name__ == '__main__':
    main()

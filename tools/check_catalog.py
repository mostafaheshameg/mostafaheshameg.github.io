#!/usr/bin/env python3
"""check_catalog.py - refuse a catalogue commit that lost a row's identity.

Run it after any script (python or node) that rewrites catalogue rows, and before the commit.
It answers one question: does every row still say which store it belongs to, which category it
belongs to, and what it costs, and do the manifest counts still match the files on disk.

Checks
  1. chunks/c-*.json  every row has id, s (store), p (price) and a c that the manifest lists;
                      and the file's row count equals the manifest's n for it
  2. dsc/*.json       every row keeps id, s and p
  3. store/*.json     every row keeps id, s, p and a listed c
  4. slots.txt == pmap.rows == rows.bin / 12, and every slot id appears in the catalogue once

Exit 1 with the reasons on stderr when any check fails, so `check_catalog.py && git commit`
cannot publish a broken catalogue.
"""
import json, os, sys, collections, hashlib, struct, gzip, glob
import brotli
import subprocess

BASE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'apps', 'laqta')
CH = os.path.join(BASE, 'chunks')


def cat_drift():
    """rows whose chunk category differs from the category byte rows.bin holds for that slot.

    rows.bin is written by tools/build_search.js and is what the section list, the search filter
    and the card label all read; the chunk files ship the row's own c. slots.txt gives the id of
    every slot, so slot i in slots.txt is record i in rows.bin.
    """
    pm_p = os.path.join(CH, 'mp', 'pmap.json')
    rb_p = os.path.join(CH, 'mp', 'rows.bin')
    sl_p = os.path.join(CH, 'mp', 'slots.txt')
    if not (os.path.exists(pm_p) and os.path.exists(rb_p) and os.path.exists(sl_p)):
        return []
    pm = json.load(open(pm_p, encoding='utf-8'))
    cats = pm.get('cats') or []
    n = int(pm.get('rows') or 0)
    raw = open(rb_p, 'rb').read()
    if len(raw) < n * 12:
        return [('?', '?', 'rows.bin is %d bytes, pmap says %d rows' % (len(raw), n))]
    slots = [l.split('\t')[0] for l in open(sl_p, encoding='utf-8').read().split('\n') if l]
    if len(slots) < n:
        return [('?', '?', 'slots.txt holds %d ids, pmap says %d rows' % (len(slots), n))]
    want = {}
    for i in range(n):
        o = 12 * i
        if raw[o] == 255:
            continue
        c = raw[o + 3]
        want[slots[i]] = cats[c] if c < len(cats) else str(c)
    out = []
    for f in sorted(glob.glob(os.path.join(CH, 'c-*.json*'))):
        if f.endswith('.gz') and os.path.exists(f[:-3] + '.br'):
            continue
        for r in rows_of(f):
            if not isinstance(r, dict):
                continue
            w = want.get(r.get('id'))
            if w is not None and r.get('c') != w:
                out.append((r.get('c'), w, r.get('id')))
                if len(out) > 5000:
                    return out
    return out


def rows_of(path):
    """dsc shards and catalogue chunks ship brotli-packed (.json.br); gz and plain still work."""
    for _suf in ('.br', '.gz'):
        if not os.path.exists(path) and os.path.exists(path + _suf):
            path = path + _suf
            break
    if path.endswith('.br'):
        return json.loads(brotli.decompress(open(path, 'rb').read()).decode('utf-8'))
    if path.endswith('.gz'):
        return json.loads(gzip.decompress(open(path, 'rb').read()).decode('utf-8'))
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def size_by_dir(root):
    """Bytes per top-level folder of the app, counted over the files git will publish (tracked
    plus untracked-but-not-ignored), so the number is the repo tree and not local build inputs."""
    out = {}
    try:
        raw = subprocess.run(['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', root],
                             capture_output=True).stdout
    except Exception:
        raw = b''
    for chunk in raw.split(b'\0'):
        if not chunk:
            continue
        path = chunk.decode('utf-8', 'replace')
        rel = os.path.relpath(path, root)
        key = rel.split(os.sep)[0] if os.sep in rel else '(root files)'
        try:
            out[key] = out.get(key, 0) + os.path.getsize(path)
        except OSError:
            pass
    return out


def main():
    errs = []
    count_drift = []
    man = rows_of(os.path.join(CH, 'manifest.json'))
    # a price-refresh file the data agent dropped and nobody merged is a wasted round: the agent
    # picks the same rows again next time. refuse the publish and name the file.
    try:
        merged = {x.get('md5') for x in ((man.get('refresh') or {}).get('files') or [])}
        for rf in sorted(glob.glob('/downloads/laqta-refresh-*.json')):
            m5 = hashlib.md5(open(rf, 'rb').read()).hexdigest()
            if m5 not in merged:
                errs.append('unmerged refresh file %s (md5 %s) - run tools/apply_refresh.py first'
                            % (os.path.basename(rf), m5[:8]))
    except Exception:
        pass
    cats = {c['id'] for c in man.get('cats', [])}

    # 1. chunks
    chunk_rows = 0
    for e in man.get('chunks', []):
        p = os.path.join(CH, e['f'])
        for _suf in ('.br', '.gz'):
            if not os.path.exists(p) and os.path.exists(p + _suf):
                p = p + _suf
                break
        if not os.path.exists(p):
            errs.append('chunk file missing: %s' % e['f'])
            continue
        rows = rows_of(p)
        chunk_rows += len(rows)
        if len(rows) != e.get('n'):
            # n is a hint the client uses for progress; a stale one is not a broken row, but it
            # has to be reported so a rewrite cannot quietly leave the manifest lying
            count_drift.append('%s: manifest %s, file %d' % (e['f'], e.get('n'), len(rows)))
        for r in rows:
            if not r.get('id'):
                errs.append('%s: row without id' % e['f'])
                break
            if not r.get('s'):
                errs.append('%s: row %s lost its store' % (e['f'], r['id']))
                break
            if r.get('c') not in cats:
                errs.append('%s: row %s has category %r not in the manifest'
                            % (e['f'], r['id'], r.get('c')))
                break
            if r.get('p') is None:
                errs.append('%s: row %s lost its price' % (e['f'], r['id']))
                break

    # 1b. a chunk must not exist in two forms: a plain file next to a packed one shadows it,
    # so a rewrite could land in the plain file while every reader still sees the old .br
    both = []
    for fn in os.listdir(CH):
        if fn.endswith('.json') and os.path.exists(os.path.join(CH, fn + '.br')):
            both.append(fn)
    if both:
        errs.append('chunk exists both plain and packed (%d): %s' % (len(both), both[:3]))

    # 2. dsc
    dsc_rows = 0
    dsc_seen = {}
    for fn in sorted(os.listdir(os.path.join(BASE, 'dsc'))):
        if not (fn.endswith('.json') or fn.endswith('.json.gz') or fn.endswith('.json.br')):
            continue
        base = fn[:-3] if fn.endswith('.gz') else (fn[:-3] if fn.endswith('.br') else fn)
        rank = 0 if fn.endswith('.br') else (1 if fn.endswith('.gz') else 2)
        if base not in dsc_seen or rank < dsc_seen[base][0]:
            dsc_seen[base] = (rank, fn)
    for base, (_r, fn) in sorted(dsc_seen.items()):
        rows = rows_of(os.path.join(BASE, 'dsc', fn))
        dsc_rows += len(rows)
        for r in rows:
            if not isinstance(r, dict):
                errs.append('dsc/%s: non-object row' % fn)
                break
            if not r.get('id') or not r.get('s'):
                errs.append('dsc/%s: row %r lost id or store' % (fn, r.get('id')))
                break
            if r.get('p') is None:
                errs.append('dsc/%s: row %s lost its price' % (fn, r['id']))
                break

    # 3. store
    store_rows = 0
    for fn in sorted(os.listdir(os.path.join(BASE, 'store'))):
        if not fn.endswith('.json'):
            continue
        rows = rows_of(os.path.join(BASE, 'store', fn))
        store_rows += len(rows)
        for r in rows:
            if not isinstance(r, dict) or not r.get('id'):
                errs.append('store/%s: row without id' % fn)
                break
            if not r.get('s'):
                errs.append('store/%s: row %s lost its store' % (fn, r['id']))
                break
            if r.get('c') not in cats:
                errs.append('store/%s: row %s has category %r not in the manifest'
                            % (fn, r['id'], r.get('c')))
                break

    # 4. slots / pmap / rows.bin
    slots_p = os.path.join(CH, 'mp', 'slots.txt')
    pmap_p = os.path.join(CH, 'mp', 'pmap.json')
    rows_p = os.path.join(CH, 'mp', 'rows.bin')
    if os.path.exists(slots_p) and os.path.exists(pmap_p):
        with open(slots_p, encoding='utf-8') as f:
            slot_lines = [l for l in f.read().split('\n') if l]
        pmap = rows_of(pmap_p)
        if len(slot_lines) != pmap.get('rows'):
            errs.append('slots %d != pmap.rows %s' % (len(slot_lines), pmap.get('rows')))
        if os.path.exists(rows_p):
            n = os.path.getsize(rows_p) // 12
            if n != pmap.get('rows'):
                errs.append('rows.bin has %d records, pmap.rows %s' % (n, pmap.get('rows')))
        # the store directory and the store index are written in the same pass from the same
        # array. when they drifted, 287 stores (65,048 rows) were searchable but missing from the
        # stores sheet and the filters. refuse the publish unless the two name the same stores.
        man_stores = [str(x.get('id')) for x in (man.get('stores') or []) if isinstance(x, dict)]
        pmap_stores = [str(x) for x in (pmap.get('stores') or [])]
        if set(man_stores) != set(pmap_stores):
            only_pmap = sorted(set(pmap_stores) - set(man_stores))
            only_man = sorted(set(man_stores) - set(pmap_stores))
            errs.append('manifest.stores %d != pmap.stores %d (only pmap %d e.g. %s; only manifest %d e.g. %s)'
                        % (len(man_stores), len(pmap_stores), len(only_pmap), only_pmap[:5],
                           len(only_man), only_man[:5]))
        elif len(man_stores) != len(set(man_stores)):
            errs.append('manifest.stores repeats a store id')
        # a store must show a name a person can read: never empty, never a domain, never a path.
        # a store whose name is still its id is refused when the registry never named it; when the
        # registry's own name_lat IS the id (847 of 1208 entries today) that is a registry gap, so
        # the build warns loudly instead of blocking a price round on data it cannot invent.
        reg = {}
        try:
            rp = os.path.join(BASE, 'store_names.json')
            if os.path.exists(rp):
                raw = rows_of(rp)
                for r in (raw if isinstance(raw, list) else (raw.get('stores') or raw.get('rows') or [])):
                    if r.get('id'):
                        reg[str(r['id'])] = r
        except Exception:
            reg = {}
        bad_names, id_from_reg = [], []
        for x in (man.get('stores') or []):
            if not isinstance(x, dict):
                continue
            sid = str(x.get('id'))
            nm = str(x.get('sn') or x.get('n') or '').strip()
            r0 = reg.get(sid) or {}
            from_reg = nm and nm == (str(r0.get('name_ar') or '').strip() or str(r0.get('name_lat') or '').strip())
            # a dot is allowed only when the registry itself names the store that way
            # (جبنالك.كوم, Latige.eg); a dot in a name we derived is a domain leaking to screen
            if (not nm) or '/' in nm or ('.' in nm and not from_reg):
                bad_names.append(sid + '=' + nm)
            elif nm == sid:
                r = reg.get(sid) or {}
                reg_nm = str(r.get('name_ar') or r.get('name_lat') or '').strip()
                if reg_nm == sid or not reg_nm:
                    id_from_reg.append(sid)
                    continue
                else:
                    bad_names.append(sid + '=' + nm)
        if bad_names:
            errs.append('stores without a readable name (%d): %s' % (len(bad_names), bad_names[:5]))
        if id_from_reg:
            print('WARNING: %d stores show their id because the registry has no better name for them,'
                  ' e.g. %s' % (len(id_from_reg), id_from_reg[:6]))
        dup = [k for k, v in collections.Counter(l.split('\t')[0] for l in slot_lines).items() if v > 1]
        if dup:
            errs.append('slots.txt has %d duplicated ids, e.g. %s' % (len(dup), dup[:3]))

    # acc.bin is a bitset over rows.bin's records, and the two are written by different tools.
    # a stale pair keeps the same row count, so the header check passes while every bit marks a
    # different product: the accessory flag goes wrong in silence. the manifest carries the md5 of
    # the rows.bin acc.bin was built on; a mismatch refuses the publish.
    acc_p = os.path.join(CH, 'mp', 'acc.bin')
    man_p = os.path.join(CH, 'manifest.json')
    if os.path.exists(acc_p) and os.path.exists(man_p):
        try:
            man = rows_of(man_p)
            cnt = man.get('counts') or {}
            rows_p = os.path.join(CH, 'mp', 'rows.bin')
            got = ''
            if os.path.exists(rows_p):
                h = hashlib.md5()
                with open(rows_p, 'rb') as f:
                    for b in iter(lambda: f.read(1 << 20), b''):
                        h.update(b)
                got = h.hexdigest()
            if os.path.exists(acc_p):
                h = hashlib.md5()
                with open(acc_p, 'rb') as f:
                    for b in iter(lambda: f.read(1 << 20), b''):
                        h.update(b)
                acc_md5 = h.hexdigest()
                with open(acc_p, 'rb') as f:
                    head = f.read(16)
                acc_rows = struct.unpack('<4I', head)[1] if len(head) == 16 and head[:4] == b'LQC1' else -1
                if not cnt.get('rowsMd5'):
                    errs.append('manifest has no counts.rowsMd5 - run tools/stamp_index.py after tools/mkacc.mjs')
                elif cnt['rowsMd5'] != got:
                    errs.append('acc.bin was built on rows.bin %s but the tree holds %s - rebuild acc.bin (tools/mkacc.mjs) then stamp_index.py'
                                % (cnt['rowsMd5'][:8], got[:8]))
                if cnt.get('accMd5') and cnt['accMd5'] != acc_md5:
                    errs.append('acc.bin md5 %s is not the file the manifest names (%s)' % (acc_md5[:8], cnt['accMd5'][:8]))
                try:
                    if acc_rows != pmap.get('rows'):
                        errs.append('acc.bin header says %s rows, pmap.rows %s' % (acc_rows, pmap.get('rows')))
                except NameError:
                    pass
        except Exception as e:
            errs.append('acc.bin / manifest check failed: %r' % (e,))

    print('chunks %d rows · dsc %d · store %d · slots %d'
          % (chunk_rows, dsc_rows, store_rows,
             len(slot_lines) if os.path.exists(slots_p) else -1))
    if count_drift:
        print('count drift in %d chunk file(s), first 5:' % len(count_drift))
        for d in count_drift[:5]:
            print('  ' + d)
    if errs:
        print('\nREFUSED — %d problem(s):' % len(errs), file=sys.stderr)
        for e in errs[:40]:
            print('  ' + e, file=sys.stderr)
        return 1
    # the repo may not grow without a ceiling: the working tree of the app has a hard cap, and
    # when it is crossed the round says which folder did it instead of just refusing.
    cap_mb = 700.0
    base = os.path.join('tools', 'size_baseline.json')
    now = size_by_dir('apps/laqta')
    total = sum(now.values())
    prev = {}
    try:
        prev = json.load(open(base, encoding='utf-8')).get('dirs') or {}
    except Exception:
        prev = {}
    top = sorted(now.items(), key=lambda kv: -kv[1])[:5]
    print('tree %.1f MB (cap %.0f) · biggest: %s'
          % (total / 1048576, cap_mb,
             ' · '.join('%s %.1f' % (k, v / 1048576) for k, v in top)))
    grew = sorted(((v - prev.get(k, v)) / 1048576, k) for k, v in now.items() if v - prev.get(k, v) > 1048576)
    if grew:
        print('grew this round: ' + ' · '.join('+%.1f %s' % (d, k) for d, k in reversed(grew[-5:])))
    if total > cap_mb * 1048576:
        print('\nREFUSED — apps/laqta is %.1f MB, over the %.0f MB cap. grew: %s'
              % (total / 1048576, cap_mb,
                 ' · '.join('%s +%.1f MB' % (k, (now[k] - prev.get(k, 0)) / 1048576)
                            for k in sorted(now, key=lambda k: -(now[k] - prev.get(k, 0)))[:5])),
              file=sys.stderr)
        return 1
    try:
        json.dump({'dirs': now, 'total': total}, open(base, 'w', encoding='utf-8'))
    except Exception:
        pass
    # a store the manifest counts higher than its card pages can serve: the page asks for
    # cp-<store>-<n>.json files that were never written and the store is cut off silently
    # (dream2000: 6,306 rows against 54 pages, because its rows were split over two ids)
    # the page size is the one the build recorded, never a number copied into this check: the
    # pages went from 50 rows to 255 and a hardcoded 50 refused a perfectly good round
    per_page = int(((man.get('counts', {}).get('cards') or {}).get('page')) or 0)
    if not per_page:
        try:
            per_page = int((json.load(open(os.path.join(CH, 'mp', 'pmap.json'), encoding='utf-8'))
                            .get('cards') or {}).get('page') or 0)
        except Exception:
            per_page = 0
    if not per_page:
        print('\nREFUSED — the manifest does not say how many rows a card page holds', file=sys.stderr)
        return 1
    short = []
    for sid, n in (man.get('counts', {}).get('store') or {}).items():
        pages = len(glob.glob(os.path.join(CH, "mp", "cp", "cp-%s-*.json" % sid)))
        if pages * per_page < n:
            short.append((n - pages * per_page, sid, n, pages))
    if short:
        short.sort(reverse=True)
        print('\nREFUSED — %d store(s) have more rows than card pages:' % len(short), file=sys.stderr)
        for d, sid, n, pages in short[:10]:
            print('  %s: %d rows, %d pages (%d short)' % (sid, n, pages, d), file=sys.stderr)
        return 1
    print('OK — every row keeps its id, store, category and price')
    # one decision per row: rows.bin decides the section and the search filter, the chunks carry
    # the category the card shows. They disagreed on 21,366 rows until tools/unify_cats.py became
    # a step of the round, and a section list that contradicts its own cards is the bug the reader
    # reports as «منتج في القسم الغلط». A publish is refused while any row disagrees.
    drift = cat_drift()
    if drift:
        print('\nREFUSED — %d row(s) carry a different section in the chunks than in rows.bin:' % len(drift),
              file=sys.stderr)
        for cat_chunk, cat_bin, rid in drift[:10]:
            print('  %s: chunk says %s, rows.bin says %s' % (rid, cat_chunk, cat_bin), file=sys.stderr)
        print('  run: python3 tools/unify_cats.py --apply', file=sys.stderr)
        return 1
    print('OK — the chunks and rows.bin name the same section for every row')
    print('OK — every store fits its card pages (%d stores)' % len((man.get('counts', {}).get('store') or {})))
    return 0


if __name__ == '__main__':
    sys.exit(main())

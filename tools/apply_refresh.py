#!/usr/bin/env python3
"""Merge the data agent's price-refresh files into the catalogue.

A refresh file is {"mode":"upsert","label":…,"rows":[{id,p,o,cat_path,last_verified}]}.
Nothing used to read them, so a verified round was thrown away and the agent picked the same
rows again next round. This applies every file it is given to the rows in chunks/c-*.json and
the matching discount shards in dsc/, and records each merged file (name + md5 + rows) in the
manifest so the publish can refuse a round that left one behind.

usage: python3 tools/apply_refresh.py FILE [FILE…] [--dry-run]
"""
import glob, gzip, hashlib, json, os, sys
from datetime import datetime, timezone, timedelta
import brotli

CH = 'apps/laqta/chunks'
DSC = 'apps/laqta/dsc'

def _write_shard(path, blob):
    """Write a shard so a cut-off process can never leave an empty one behind.

    Main 08:16 19/12: c-home-49.json.br came out 0 bytes during a round — the file was opened
    'wb' (which truncates first) and the process died before the bytes landed, so the tree held
    an empty shard and every reader after it failed with «brotli: decoder failed». Write beside
    it and rename: a reader sees the old file or the new one, never half of one.
    """
    tmp = path + '.tmp'
    with open(tmp, 'wb') as fh:
        fh.write(blob)
        fh.flush()
        os.fsync(fh.fileno())
    os.replace(tmp, path)

DRY = '--dry-run' in sys.argv
files = [a for a in sys.argv[1:] if not a.startswith('--')]
if not files:
    sys.exit('give at least one refresh file')

patch = {}
# a file whose mode is "remove" names rows the pipeline wants gone (a price under five pounds
# is a broken row, not a product). It used to be read as an upsert with no fields, so the row
# stayed and kept answering searches.
remove_ids = set()
for f in files:
    d = json.load(open(f, encoding='utf-8'))
    mode = str(d.get('mode') or 'upsert').lower()
    for r in (d.get('rows') or []):
        if not r.get('id'):
            continue
        if mode == 'remove':
            remove_ids.add(r['id'])
        else:
            patch[r['id']] = r
print('refresh rows', len(patch), '· remove rows', len(remove_ids), 'from', len(files), 'file(s)')

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from price_guard import verdict as price_verdict   # a price the catalogue cannot back up is held

HELD = []          # rows this round refused to publish, for review


def newpct(o, p):
    try:
        o = float(o); p = float(p)
        return int(round((o - p) / o * 100)) if o > 0 and p < o else 0
    except Exception:
        return None

def _ts(v):
    # a file can mix stamps with an offset and stamps without one; comparing the two raised
    # «can't compare offset-naive and offset-aware datetimes» and the whole round was lost.
    # A stamp with no offset is read as UTC so every comparison happens on the same clock.
    d = None
    try:
        d = datetime.strptime(str(v), '%Y-%m-%dT%H:%M:%S%z')
    except Exception:
        try:
            d = datetime.strptime(str(v)[:19], '%Y-%m-%dT%H:%M:%S')
        except Exception:
            return None
    if d is not None and d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return d

def merge(rows):
    n = 0
    for r in rows:
        if not isinstance(r, dict):
            continue
        u = patch.get(r.get('id'))
        if not u:
            continue
        # Main 12:19 19/12: the data line sends a product the shop has run out of as
        # {id, s, av:0, oos:true} — no price, no picture, no title. It is a deliberate shape, not a
        # half-written row: mark the row unavailable and leave everything it already knows intact,
        # so the page can still say what the product was and what it last cost.
        if u.get('oos') or u.get('av') in (0, False):
            if r.get('av') != 0 or not r.get('oos'):
                r['av'] = 0
                r['oos'] = 1
                n += 1
            continue
        # an older round must never overwrite a fresher read: the files are applied oldest
        # first, and a row already verified later than this file keeps what it has
        cur, new = _ts(r.get('last_verified') or r.get('v')), _ts(u.get('last_verified'))
        if cur and new and cur > new:
            continue
        # a refresh row can carry a list or null-only value where a price belongs: the noon batch
        # on 16/12 10:40 sent `"o": [null]` for two rows and mkog crashed the publish with
        # «float() argument must be … not 'list'». A price that is not a number is not a price.
        for k in ('p', 'o'):
            v = u.get(k)
            if isinstance(v, (list, dict)) or (isinstance(v, str) and not v.strip().replace('.', '', 1).isdigit()):
                u[k] = None
        # Main 06:17 19/12: a row the data line flags as a bad old price keeps that flag, and the
        # build's store rule adds to it (ob = store rule OR pipeline flag) — never the other way
        # round. It rides as `obp` so the store step can recompute its own `obs` without erasing it.
        if u.get('oldprice_bad'):
            r['obp'] = 1
        before = (r.get('p'), r.get('o'), r.get('last_verified'))
        if u.get('p') is not None:
            # Main 17:31 17/12: a price that jumps to under 20% of the one the catalogue holds, or
            # that hangs a 90% badge on a struck price with no reading behind it, is a broken read
            # far more often than an offer. It is held here instead of published.
            # only the drop rule here: the badge is computed after this point, so a struck price
            # that is simply bigger than the new price is not evidence of anything yet
            why = price_verdict(u['p'], r.get('p'), None, None)
            if why:
                HELD.append({'id': r.get('id'), 's': r.get('s'), 'p': u['p'], 'was': r.get('p'), 'why': why})
                continue
            r['p'] = u['p']
        if u.get('o') is not None:
            r['o'] = u['o']
        if u.get('p') is not None and u.get('o') is not None:
            pc = newpct(u['o'], u['p'])
            if pc is not None:
                r['pct'] = pc
        elif u.get('p') is not None:
            # the badge is only honest when the struck-through price was read in the same round as
            # the price. A file that carries the new price alone left yesterday's struck price in
            # place, and the page then claimed 42% while the shop showed 9%. No struck price this
            # round means no badge: the row's own o becomes its price and the percentage is zero.
            r['o'] = r['p']
            r['pct'] = 0
        # a shop that dropped a product keeps the row but leaves the list: `av: 0` is the flag
        # the index already honours (build_search skips `r.av===0`). Main 16/12 09:11: the row
        # stays, it is only marked unavailable.
        if u.get('av') is not None:
            r['av'] = u['av']
        if u.get('note'):
            r['gone_note'] = str(u['note'])
            r['gone_at'] = str(u.get('last_verified') or '')[:10]
        if u.get('cat_path'):
            r['cat_path'] = u['cat_path']
        if u.get('last_verified'):
            # Main 07:56 19/12: `v` is the moment the pipeline FIRST saw the product, and the
            # «جديد النهاردة» chip counts rows whose `v` is today. Overwriting it on every price
            # re-check made every verified row «new»: a 361,470-row round turned the chip into
            # 362,059 cards and a 128 MB new-cards.json, which GitHub refuses (>100 MB). A
            # re-check moves `last_verified` only; `v` is written once, when the row is new.
            if not r.get('v'):
                r['v'] = u['last_verified']
            r['last_verified'] = u['last_verified']
        # Main 15:06 18/12: the pipeline now records who sells the row, read from the same page it
        # reads the price from. Kept on the row as `sl` so «مين بيبيع؟» can answer from the
        # catalogue instead of guessing a shop name from the store id.
        if u.get('seller'):
            r['sl'] = str(u['seller']).strip()[:60]
        # Main 00:54 19/12: «بيبيعه» may only speak when the seller came off the product page.
        # `sl` alone cannot tell a page read from a list read, so the source rides with it.
        if u.get('seller_src'):
            r['sls'] = str(u['seller_src']).strip()[:10]
        if (r.get('p'), r.get('o'), r.get('last_verified')) != before:
            n += 1
    return n

touched_ids = set()
found_ids = set()          # every id the catalogue already holds, for the insert check
files_changed = 0
# the chunks ship brotli-packed (c-*.json.br): a plain-only glob matched nothing and a whole
# refresh round was written to dsc alone while the catalogue kept the old price
for f in sorted(glob.glob(os.path.join(CH, 'c-*.json')) + glob.glob(os.path.join(CH, 'c-*.json.br'))):
    packed = f.endswith('.br')
    if packed:
        rows = json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8'))
    else:
        rows = json.load(open(f, encoding='utf-8'))
    if remove_ids:
        kept = [r for r in rows if not (isinstance(r, dict) and r.get('id') in remove_ids)]
        if len(kept) != len(rows):
            print('  %s removed %d' % (os.path.basename(f), len(rows) - len(kept)))
            rows = kept
            files_changed += 1
            if not DRY:
                blob = json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
                if packed:
                    _write_shard(f, brotli.compress(blob, quality=9, lgwin=24))
                else:
                    open(f, 'w', encoding='utf-8').write(blob.decode('utf-8'))
    for r in rows:
        if isinstance(r, dict) and r.get('id'):
            found_ids.add(r['id'])
    hit = sum(1 for r in rows if isinstance(r, dict) and r.get('id') in patch)
    if not hit:
        continue
    n = merge(rows)
    if n:
        files_changed += 1
        if not DRY:
            blob = json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
            if packed:
                _write_shard(f, brotli.compress(blob, quality=9, lgwin=24))
            else:
                open(f, 'w', encoding='utf-8').write(blob.decode('utf-8'))
    print('  %s rows %d changed %d' % (os.path.basename(f), hit, n))

# a product that is new in the shop has to enter the catalogue, or a deals site gets narrower
# every day. But a row carrying only an id and a price is not a product: it has no name to show,
# no picture, no link to buy from. Those are counted and named, never inserted half-built.
NEED = ('t', 'u', 's', 'img')
# a new row without a section would land in c-other and never show under the section a reader
# browses: the section is required, and it has to be one the catalogue actually has
CATS = set()
for _f in glob.glob(os.path.join(CH, 'c-*.json.br')) + glob.glob(os.path.join(CH, 'c-*.json')):
    _m = os.path.basename(_f).split('-')
    if len(_m) > 2:
        CATS.add(_m[1])
# Main 12:19 19/12: an out-of-stock row names a product we already hold; one whose id is not in
# the catalogue is not a new product and must not be created as a half-empty one
new_ids = [i for i in patch if i not in found_ids and not (patch[i].get('oos') or patch[i].get('av') in (0, False))]
adds, thin = [], []
for pid in new_ids:
    r = patch[pid]
    try:
        price = float(r.get('p') or 0)
    except Exception:
        price = 0
    cat_ok = str(r.get('c') or '').strip() in CATS
    if price > 0 and cat_ok and all(str(r.get(k) or '').strip() for k in NEED):
        adds.append(r)
    else:
        thin.append(pid + ('' if cat_ok else '(no category)'))
print('new products: %d complete, %d new without details (not added)' % (len(adds), len(thin)))
if thin:
    print('  new without details:', ' '.join(sorted(thin)[:12]), '…' if len(thin) > 12 else '')
by_cat = {}
for r in adds:
    by_cat.setdefault(str(r.get('c')), []).append(r)
for cat, rows_new in by_cat.items():
    f = os.path.join(CH, 'c-%s-0.json.br' % cat)
    existing = []
    if os.path.exists(f):
        existing = json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8'))
    for r in rows_new:
        r['c'] = cat
        if r.get('o') is not None:
            pc = newpct(r.get('o'), r.get('p'))
            r['pct'] = pc if pc is not None else 0
        if r.get('last_verified'):
            r['v'] = r['last_verified']
    existing.extend(rows_new)
    if not DRY:
        blob = json.dumps(existing, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        _write_shard(f, brotli.compress(blob, quality=9, lgwin=24))
    print('  added %d to %s' % (len(rows_new), os.path.basename(f)))
    files_changed += 1

dsc_changed = 0
for f in sorted(glob.glob(os.path.join(DSC, '*.json.br'))):
    rows = json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8'))
    if remove_ids:
        kept = [r for r in rows if not (isinstance(r, dict) and r.get('id') in remove_ids)]
        if len(kept) != len(rows):
            print('  %s removed %d' % (os.path.basename(f), len(rows) - len(kept)))
            rows = kept
            dsc_changed += 1
            if not DRY:
                blob = json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
                _write_shard(f, brotli.compress(blob, quality=9, lgwin=24))
    for r in rows:
        if isinstance(r, dict) and r.get('id'):
            found_ids.add(r['id'])
    hit = sum(1 for r in rows if isinstance(r, dict) and r.get('id') in patch)
    if not hit:
        continue
    n = merge(rows)
    if n:
        dsc_changed += 1
        if not DRY:
            blob = json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
            _write_shard(f, brotli.compress(blob, quality=9, lgwin=24))
print('chunks files changed', files_changed, '· dsc shards changed', dsc_changed)

def _report_holds():
    if not HELD:
        return
    uniq = {(h['id'], h['p']): h for h in HELD}
    print('held %d row(s) for review — a price the catalogue cannot back up:' % len(uniq))
    for h in list(uniq.values())[:12]:
        print('  ', h['id'], h['s'], h['was'], '->', h['p'], '·', h['why'])
    try:
        json.dump(list(uniq.values()), open('/tmp/price_holds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('  holds written to /tmp/price_holds.json')
    except Exception:
        pass


_report_holds()
if DRY:
    sys.exit(0)
man_p = os.path.join(CH, 'manifest.json')
man = json.load(open(man_p, encoding='utf-8'))
rec = man.get('refresh') or {'files': []}
have = {x.get('md5') for x in rec['files']}
for f in files:
    md5 = hashlib.md5(open(f, 'rb').read()).hexdigest()
    if md5 in have:
        continue
    rec['files'].append({'f': os.path.basename(f), 'md5': md5,
                         'rows': len((json.load(open(f, encoding='utf-8')).get('rows') or [])),
                         'at': json.load(open(f, encoding='utf-8')).get('label') or ''})
# the list is the record of what has been merged: a file that falls out of it looks unmerged to
# check_catalog, which then refuses every publish. It was 400 and the Dec 11 batch fell off it.
rec['files'] = rec['files'][-4000:]
man['refresh'] = rec
# Main 06:41 18/12: the stamp that says when the catalogue was last refreshed was written only by
# verify_prices.py, so a round that merged price files left `updated` hours old and the app
# advertised stale prices. A merge that changed rows IS a refresh: the stamp moves here.
if files_changed or dsc_changed:
    man['updated'] = datetime.now(timezone(timedelta(hours=2))).strftime('%Y-%m-%dT%H:%M+02:00')
# the store line, the store pages and the section counters read counts.store. It was stamped by
# an older build, so 84 shops kept showing a number the catalogue no longer held (their sum said
# 350,992 while the chunk files held 375,549 rows). A refresh changes rows, so the count is
# recounted here from the rows themselves, every time one lands.
store_counts = {}
total_rows = 0
for f in sorted(glob.glob(os.path.join(CH, 'c-*.json.br')) + glob.glob(os.path.join(CH, 'c-*.json'))):
    try:
        raw = open(f, 'rb').read()
        if f.endswith('.br'):
            raw = brotli.decompress(raw)
        rows = json.loads(raw.decode('utf-8'))
    except Exception:
        continue
    for r in rows:
        if not isinstance(r, dict):
            continue
        total_rows += 1
        s_id = str(r.get('s') or '')
        store_counts[s_id] = store_counts.get(s_id, 0) + 1
man.setdefault('counts', {})['store'] = store_counts
# Main 10:00 19/12: the shard files are rewritten later in the round (the withdrawn-row pass),
# so counting them here left chunkRows one short of what gate_shards reads off the tree. The
# manifest's own per-file counts are written from the files that ship: derive it from those.
_ch_n = sum((c.get('n') or 0) for c in (man.get('chunks') or []) if isinstance(c, dict))
man['counts']['chunkRows'] = _ch_n or total_rows
# Main 07:09 18/12: the chunk files can hold a row the build refuses to render (a tombstone, or an
# id another store claimed first), so stamping total from them made the sections add up to one less
# than the total on the same screen. The section counts are the source of truth; the chunk row
# count is only a fallback for a manifest that has no section counts yet.
_cat = (man.get('counts') or {}).get('cat') or {}
_cat_sum = sum(v for v in _cat.values() if isinstance(v, int))
man['total'] = _cat_sum if _cat_sum else total_rows
for c in man.get('chunks', []):
    f = os.path.join(CH, c.get('f', ''))
    for cand in (f + '.br', f):
        if os.path.exists(cand):
            try:
                raw = open(cand, 'rb').read()
                if cand.endswith('.br'):
                    raw = brotli.decompress(raw)
                c['n'] = len(json.loads(raw.decode('utf-8')))
            except Exception:
                pass
            break
print('store counts recomputed:', len(store_counts), 'stores · sum(count)', sum(store_counts.values()), '· rows', total_rows)
if sum(store_counts.values()) != total_rows:
    print('WARN: sum(count) != rows — a row with no store id')
with open(man_p, 'w', encoding='utf-8') as fh:
    json.dump(man, fh, ensure_ascii=False, separators=(',', ':'))
print('manifest refresh files', len(rec['files']))

if HELD:
    print('held %d row(s) for review — a price the catalogue cannot back up:' % len(HELD))
    for h in HELD[:12]:
        print('  ', h['id'], h['s'], h['was'], '->', h['p'], '·', h['why'])
    try:
        json.dump(HELD, open('/tmp/price_holds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('  holds written to /tmp/price_holds.json')
    except Exception:
        pass


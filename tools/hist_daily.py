#!/usr/bin/env python3
"""Record one price point a day for the products a reader actually sees.

hist/<xx>.jz already holds a price point per product per Cairo day, but a point was only written
when a price was verified, so after four days only 1,415 of 496,769 products had a record — a
«أقل سعر» badge that almost never appears (Main 19:53). This writes today's point for the rows
that reach the screen: the first forty, the cheap and new strips, the offers, and the biggest
discounts of every section. Nothing is invented — the price is the one in the row.

usage: python3 tools/hist_daily.py            (writes today's point where it is missing)
       python3 tools/hist_daily.py --dry      (report only)
"""
import glob, gzip, json, os, sys
from datetime import datetime, timedelta, timezone

APP = 'apps/laqta'
HIST = os.path.join(APP, 'hist')
CAIRO = timezone(timedelta(hours=2))
KEEP = 8            # points per product, the same cap the verifier uses
TARGET = 24000      # rows to keep a daily point for: the visible ones, not the whole catalogue
ALL = ('--all' in sys.argv) or os.environ.get('LAQTA_HIST_ALL') == '1'   # every priced row, once a day
DRY = '--dry' in sys.argv


def daynum(d):
    return (d - datetime(1970, 1, 1, tzinfo=timezone.utc).date()).days


def today_num():
    return daynum(datetime.now(timezone.utc).astimezone(CAIRO).date())


def rows():
    out = []
    for f in sorted(glob.glob(os.path.join(APP, 'chunks', 'c-*.json.br'))):
        try:
            import brotli
            out.extend(json.loads(brotli.decompress(open(f, 'rb').read()).decode('utf-8')))
        except Exception:
            pass
    return out


def visible_ids(rs):
    """the rows a reader can see without scrolling for a minute"""
    want = []

    def add(ids):
        for i in ids:
            if i:
                want.append(str(i))

    for name in ('first40.json', 'chunks/new.json', 'chunks/cheap.json', 'chunks/offers.json'):
        p = os.path.join(APP, name)
        try:
            d = json.load(open(p, encoding='utf-8'))
        except Exception:
            continue
        if isinstance(d, dict) and isinstance(d.get('items'), list):
            add([it.get('id') for it in d['items'] if isinstance(it, dict)])
        elif isinstance(d, dict) and isinstance(d.get('offers'), list):
            for o in d['offers']:
                if isinstance(o, dict):
                    add(o.get('ids') or [])
    best = {}
    for r in rs:
        c = r.get('c')
        p = r.get('p')
        o = r.get('o')
        if not (isinstance(p, (int, float)) and isinstance(o, (int, float)) and o > p > 0):
            continue
        if o > p * 5 or (1 - p / o) * 100 >= 85:
            continue
        off = (o - p) / o
        best.setdefault(c, []).append((off, r.get('id')))
    for c, lst in best.items():
        lst.sort(reverse=True)
        add([i for _, i in lst[:300]])
    seen, out = set(), []
    for i in want:
        if i in seen:
            continue
        seen.add(i)
        out.append(i)
        if len(out) >= TARGET:
            break
    return out


def shard_paths(prefix):
    base = os.path.join(HIST, prefix)
    return [base + '.jz'] + sorted(glob.glob(base + '-[0-9]*.jz'))


def load_shard(prefix):
    data = {}
    for p in shard_paths(prefix):
        try:
            obj = json.loads(gzip.decompress(open(p, 'rb').read()).decode('utf-8'))
        except Exception:
            continue
        if isinstance(obj, dict):
            for k, v in obj.items():
                if isinstance(v, list):
                    data[k] = v
    return data


def save_shard(prefix, data):
    """one file per prefix, split in two when it grows past 1.6 MB (a product page reads one)"""
    body = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    gz = gzip.compress(body, compresslevel=9, mtime=0)
    path = os.path.join(HIST, prefix + '.jz')
    if len(gz) < 1_600_000:
        for extra in shard_paths(prefix)[1:]:
            if not DRY:
                try:
                    os.remove(extra)
                except OSError:
                    pass
        if not DRY:
            try:
                if open(path, 'rb').read() == gz:
                    return 0
            except OSError:
                pass
            open(path, 'wb').write(gz)
        return len(gz)
    half = len(data) // 2
    keys = sorted(data)
    a, b = keys[:half], keys[half:]
    if not DRY:
        for i, part in enumerate((a, b)):
            sub = {k: data[k] for k in part}
            g2 = gzip.compress(json.dumps(sub, ensure_ascii=False, separators=(',', ':')).encode('utf-8'),
                               compresslevel=9, mtime=0)
            open('%s-%d.jz' % (os.path.join(HIST, prefix), i), 'wb').write(g2)
        try:
            os.remove(path)
        except OSError:
            pass
    return len(gz)


def main():
    rs = rows()
    byid = {}
    for r in rs:
        rid = r.get('id')
        if rid:
            byid[str(rid)] = r
    if ALL:
        ids = [i for i, r in byid.items()
               if isinstance(r.get('p'), (int, float)) and r['p'] > 0]
    else:
        ids = [i for i in visible_ids(rs) if i in byid]
    today = today_num()
    prefixes = {}
    for i in ids:
        prefixes.setdefault(i[:2], []).append(i)
    added = 0
    touched = 0
    for pre, group in prefixes.items():
        data = load_shard(pre)
        changed = False
        for i in group:
            r = byid[i]
            p = r.get('p')
            if not isinstance(p, (int, float)) or p <= 0:
                continue
            pts = data.get(i) or []
            if pts and isinstance(pts[-1], list) and int(pts[-1][0]) == today:
                continue
            if pts and abs(float(pts[-1][1]) - float(p)) < 0.005:
                continue
            pt = [today, round(float(p), 2)]
            o = r.get('o')
            if isinstance(o, (int, float)) and o:
                pt.append(round(float(o), 2))
            pts.append(pt)
            data[i] = pts[-KEEP:]
            added += 1
            changed = True
        if changed:
            save_shard(pre, data)
            touched += 1
    print('rows %d · tracked %d · points added %d · shards touched %d%s' % (
        len(rs), len(ids), added, touched, ' (dry)' if DRY else ''))


if __name__ == '__main__':
    main()

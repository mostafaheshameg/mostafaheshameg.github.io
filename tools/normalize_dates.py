#!/usr/bin/env python3
"""Rewrite every timestamp in the shipped files to one shape: YYYY-MM-DDTHH:MM:SS+HH:MM.

Main 11:13 19/12: 363,693 values in the catalogue carried the offset as +0200 (no colon). Anything
that parses ISO strictly reads those as «no date», so a daily «how many rows were verified in the
last 24 hours» number built on them is wrong by two thirds of the catalogue. The data line fixed
its own side; these came from the catalogue generators, so they are fixed here and a strict check
(tools/check_dates.py) stops the next build that writes the old shape.

usage: python3 tools/normalize_dates.py [--dry-run]
"""
import glob, json, os, re, sys
from datetime import datetime
try:
    from zoneinfo import ZoneInfo
    CAIRO = ZoneInfo('Africa/Cairo')
except Exception:
    CAIRO = None

try:
    import brotli
except ImportError:
    sys.exit('normalize_dates: brotli missing')

CH = 'apps/laqta/chunks'
# +0200 / -0500 → +02:00 / -05:00, seconds optional so 10:33 becomes 10:33:00
OFF = re.compile(r'^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::(\d{2}))?([+-])(\d{2})(\d{2})$')
DATE_ONLY = re.compile(r'^\d{4}-\d{2}-\d{2}$')
# +02:00 already, but no seconds: 2026-12-08T05:40+02:00 → 2026-12-08T05:40:00+02:00
NOSEC = re.compile(r'^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})([+-]\d{2}:\d{2})$')
NAIVE = re.compile(r'^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d+)?$')
DRY = '--dry-run' in sys.argv
naive_seen = [0]


def fix(v):
    ns = NOSEC.match(v)
    if ns:
        return ns.group(1) + ':00' + ns.group(2)
    m = OFF.match(v)
    if not m:
        n = NAIVE.match(v)
        if n and CAIRO:
            # Main 11:53 19/12: ASSUMPTION, recorded here because it cannot be proved from the
            # file: a timestamp with no zone was written by our own scrapers, which run on Cairo
            # wall-clock time. The offset is taken for that date, not fixed, because Egypt moves
            # between +02:00 and +03:00 (July comes out +03:00). If a source ever turns out to be
            # UTC, those rows are 2-3 hours ahead — harmless for «last verified», which is read at
            # day precision, and the wall-clock time a reader sees does not move either way.
            try:
                dt = datetime.strptime(n.group(1), '%Y-%m-%dT%H:%M:%S').replace(tzinfo=CAIRO)
                naive_seen[0] += 1
                return dt.isoformat()
            except Exception:
                return v
        return v
    base, sec, sign, hh, mm = m.groups()
    return '%s:%s%s%s:%s' % (base, sec or '00', sign, hh, mm)


def walk(obj, stats):
    """Rewrite in place; returns True when something changed."""
    changed = False
    if isinstance(obj, dict):
        for k, v in obj.items():
            if isinstance(v, str):
                nv = fix(v)
                if nv != v:
                    obj[k] = nv
                    stats[k] = stats.get(k, 0) + 1
                    changed = True
            elif isinstance(v, (dict, list)):
                changed = walk(v, stats) or changed
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            if isinstance(v, str):
                nv = fix(v)
                if nv != v:
                    obj[i] = nv
                    stats['[]'] = stats.get('[]', 0) + 1
                    changed = True
            elif isinstance(v, (dict, list)):
                changed = walk(v, stats) or changed
    return changed


def write_atomic(path, blob):
    tmp = path + '.tmp'
    with open(tmp, 'wb') as f:
        f.write(blob)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def app_files():
    """the JSON the app reads beside the shards: they are written from the shards, so a stale one
    keeps the old shape after the shards are fixed"""
    out = []
    for p in sorted(glob.glob('apps/laqta/*.json')):
        if os.path.basename(p) == 'aff.json':
            continue
        out.append(p)
    return out


def main():
    total = 0
    files = 0
    per_field = {}
    for p in sorted(glob.glob(os.path.join(CH, 'c-*.json.br'))):
        raw = open(p, 'rb').read()
        try:
            rows = json.loads(brotli.decompress(raw).decode('utf-8'))
        except Exception as e:
            sys.exit('normalize_dates: %s unreadable — %s' % (os.path.basename(p), e))
        stats = {}
        if not walk(rows, stats):
            continue
        files += 1
        n = sum(stats.values())
        total += n
        for k, v in stats.items():
            per_field[k] = per_field.get(k, 0) + v
        if not DRY:
            write_atomic(p, brotli.compress(json.dumps(rows, ensure_ascii=False,
                                                       separators=(',', ':')).encode('utf-8')))
    for p in app_files():
        try:
            doc = json.load(open(p, encoding='utf-8'))
        except Exception:
            continue
        stats = {}
        if not walk(doc, stats):
            continue
        files += 1
        n = sum(stats.values())
        total += n
        for k, v in stats.items():
            per_field[k] = per_field.get(k, 0) + v
        if not DRY:
            tmp = p + '.tmp'
            with open(tmp, 'w', encoding='utf-8') as f:
                json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, p)
    top = sorted(per_field.items(), key=lambda kv: -kv[1])[:6]
    print('normalize_dates: %d values in %d shard files%s · %s'
          % (total, files, ' (dry run)' if DRY else '', ', '.join('%s %d' % kv for kv in top)))
    if naive_seen[0]:
        print('  naive timestamps given the Cairo offset for their own date: %d' % naive_seen[0])
    if DRY and total:
        print('  dry run: nothing written')


if __name__ == '__main__':
    main()

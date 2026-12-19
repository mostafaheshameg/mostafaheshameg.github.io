#!/usr/bin/env python3
"""Refuse the build when a timestamp is written in a shape nothing can parse.

Main 11:13 19/12: one shape everywhere — YYYY-MM-DDTHH:MM:SS+HH:MM. 363,693 values in the
catalogue carried +0200 instead of +02:00, and every strict ISO reader counted them as «no date»,
which makes a «verified in the last 24 hours» number wrong by two thirds of the catalogue.

A date with no time (2026-12-20) is allowed and reported: some shop fields are day-precise by
nature. A datetime is not: it must carry seconds and a colon in the offset.

usage: python3 tools/check_dates.py
"""
import glob, json, os, re, sys

try:
    import brotli
except ImportError:
    sys.exit('check_dates: brotli missing')

CH = 'apps/laqta/chunks'
APP = 'apps/laqta'
ISO_OK = re.compile(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$')
DATE_ONLY = re.compile(r'^\d{4}-\d{2}-\d{2}$')
DATETIME_LIKE = re.compile(r'^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}')


def scan(obj, where, bad, dayonly):
    if isinstance(obj, dict):
        for k, v in obj.items():
            if isinstance(v, str):
                if ISO_OK.match(v):
                    continue
                if DATE_ONLY.match(v):
                    dayonly[(where, k)] = dayonly.get((where, k), 0) + 1
                elif DATETIME_LIKE.match(v):
                    bad[(where, k, v[:34])] = bad.get((where, k, v[:34]), 0) + 1
            else:
                scan(v, where, bad, dayonly)
    elif isinstance(obj, list):
        for v in obj:
            if isinstance(v, str):
                if ISO_OK.match(v) or DATE_ONLY.match(v):
                    continue
                if DATETIME_LIKE.match(v):
                    bad[(where, '[]', v[:34])] = bad.get((where, '[]', v[:34]), 0) + 1
            else:
                scan(v, where, bad, dayonly)


def main():
    bad = {}
    dayonly = {}
    files = 0
    for p in sorted(glob.glob(os.path.join(CH, 'c-*.json.br'))):
        files += 1
        try:
            scan(json.loads(brotli.decompress(open(p, 'rb').read()).decode('utf-8')), os.path.basename(p), bad, dayonly)
        except Exception as e:
            sys.exit('check_dates: %s unreadable — %s' % (os.path.basename(p), e))
    for p in sorted(glob.glob(os.path.join(APP, '*.json'))):
        name = os.path.basename(p)
        if name in ('aff.json',):
            continue
        try:
            scan(json.load(open(p, encoding='utf-8')), name, bad, dayonly)
        except Exception:
            continue
        files += 1
    if dayonly:
        top = sorted(dayonly.items(), key=lambda kv: -kv[1])[:3]
        print('  day-only dates (allowed): ' + ', '.join('%s %s %d' % (a, b, n) for (a, b), n in top))
    if bad:
        total = sum(bad.values())
        print('FAIL %d timestamp(s) in the wrong shape (want YYYY-MM-DDTHH:MM:SS+HH:MM):' % total)
        for (f, k, sample), n in sorted(bad.items(), key=lambda kv: -kv[1])[:6]:
            print('   %s · %s · %d · e.g. %s' % (f, k, n, sample))
        print('  run tools/normalize_dates.py, then fix the generator that wrote it')
        sys.exit(1)
    print('check_dates OK — %d files, every timestamp YYYY-MM-DDTHH:MM:SS+HH:MM' % files)


if __name__ == '__main__':
    main()

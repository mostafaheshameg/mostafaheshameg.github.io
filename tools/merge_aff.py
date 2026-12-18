#!/usr/bin/env python3
"""Merge JForce affiliate links into apps/laqta/aff.json.

Main 11:13 18/12: every purchase through laqta must count, and JForce hands out a short jmia.io
link per SKU. Each delivery arrives as /downloads/jforce-links-<date>-<id>.json, a list of
{sku, url}. This merges every one of them, keeps the old entries, and is idempotent: the same file
applied twice changes nothing. It runs inside publish.sh, so a delivery lands in the next round
without anyone asking.

An existing sku keeps the link it already has: a short link that has already been shared must not
change under a reader's finger. A new sku is added.
"""
import glob
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AFF = os.path.join(ROOT, 'apps/laqta/aff.json')
INBOX = os.path.join(ROOT, 'inbox')
PATTERNS = [
    '/downloads/jforce-links-*.json',
    os.path.join(INBOX, 'jforce-links-*.json'),
]

try:
    aff = json.load(open(AFF, encoding='utf-8'))
except Exception:
    aff = {}
if not isinstance(aff, dict):
    aff = {}

before = len(aff)
added = 0
files = []
for pat in PATTERNS:
    files.extend(sorted(glob.glob(pat)))

for f in files:
    try:
        rows = json.load(open(f, encoding='utf-8'))
    except Exception:
        continue
    if isinstance(rows, dict):
        rows = rows.get('links') or rows.get('items') or []
    for r in rows:
        if not isinstance(r, dict):
            continue
        sku = str(r.get('sku') or '').strip()
        url = str(r.get('url') or '').strip()
        if not sku or 'jmia.io' not in url:
            continue
        if sku not in aff:
            aff[sku] = url
            added += 1

if added:
    json.dump(aff, open(AFF, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print('aff.json: %d links (+%d new, %d files read)' % (len(aff), added, len(files)))

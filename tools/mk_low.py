#!/usr/bin/env python3
"""Write hist/low.json: the products sitting at the lowest price we have ever recorded for them.

The pipeline already keeps one price point per product per Cairo day in hist/<xx>.jz. This reads
those points and answers two things at once: which ids are at their recorded low after a real
drop, and how long the record actually is. The page prints the window it is given — «أقل سعر في
آخر ٤ أيام» while the record is four days old, «أقل سعر في ٣٠ يوم» once it reaches thirty — so the
badge never claims a window we do not have.

out: hist/low.json {asOf, days, ids:[...]}
"""
import glob, gzip, json, os
from datetime import datetime, timezone

HIST = 'apps/laqta/hist'
out = {'asOf': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'days': 0, 'ids': []}
ids = []
max_span = 0
for f in sorted(glob.glob(os.path.join(HIST, '*.jz'))):
    try:
        d = json.loads(gzip.decompress(open(f, 'rb').read()).decode('utf-8'))
    except Exception:
        continue
    if not isinstance(d, dict):
        continue
    for rid, pts in d.items():
        if not isinstance(pts, list) or len(pts) < 2 or not isinstance(pts[0], list):
            continue
        try:
            prices = [float(p[1]) for p in pts if len(p) > 1 and p[1] is not None]
            days = [int(p[0]) for p in pts if p]
        except Exception:
            continue
        if len(prices) < 2:
            continue
        span = max(days) - min(days)
        if span > max_span:
            max_span = span
        last, lo, hi = prices[-1], min(prices), max(prices)
        if span >= 1 and last <= lo + 0.001 and hi > last + 0.001:
            ids.append(rid)

out['days'] = max_span
out['ids'] = sorted(set(ids))
path = os.path.join(HIST, 'low.json')
json.dump(out, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('low: %d ids at their recorded low · record spans %d day(s) · %s KB' % (
    len(out['ids']), max_span, round(os.path.getsize(path) / 1024, 1)))

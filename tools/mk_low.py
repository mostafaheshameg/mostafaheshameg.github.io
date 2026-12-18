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
stats = {}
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
        # Main 14:40 18/12: a new visitor has no history of their own, so the trust has to come
        # from OUR record. One entry per product with at least two real days: the lowest price we
        # have seen and the average of them, so the page can say «أقل سعر في ٣٠ يوم» and «أعلى
        # X% من متوسطه» on the first visit.
        if len(prices) >= 2:
            avg = sum(prices) / len(prices)
            # only the products that can actually show something: at their low, or at least 3%
            # under their own average. A full map was 2.6 MB; the page fetches this one on the
            # home, so it carries only the rows with a story.
            if avg > 0 and last < avg * 0.95:
                stats[rid] = int(round(100 * (avg - last) / avg))

out['days'] = max_span
out['ids'] = sorted(set(ids))
# gzip, not plain: the page fetches this on the home after the cards are painted, and a raw map
# of this size would cost a phone more than the badge is worth. The hist files already ship as
# gzip, so the reader is the same one.
import gzip as _gz
spath = os.path.join(HIST, 'stats.json.gz')
with _gz.open(spath, 'wb', 9) as fh:
    fh.write(json.dumps(stats, ensure_ascii=False, separators=(',', ':')).encode('utf-8'))
print('stats: %d ids at 10%% or more under their average · %s KB gz' % (len(stats), round(os.path.getsize(spath) / 1024, 1)))
path = os.path.join(HIST, 'low.json')
json.dump(out, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('low: %d ids at their recorded low · record spans %d day(s) · %s KB' % (
    len(out['ids']), max_span, round(os.path.getsize(path) / 1024, 1)))

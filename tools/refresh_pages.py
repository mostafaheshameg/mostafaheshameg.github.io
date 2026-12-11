#!/usr/bin/env python3
"""Rewrite every /p/ product page from the catalogue row it stands for.

The pages are snapshots: they were built on 9 December and kept saying «3,819» for a row the
pipeline had already re-read at 29,620. A visitor arrives from Google or a post and lands on a
price we know is wrong. This reads each page's id, finds the row in chunks/c-*.json and rewrites
the price, the old price (only when the discount survives the 80% guard), «آخر تأكيد للسعر» from
the row's own last_verified, the title/og/description and the ld+json offer.

usage: python3 tools/refresh_pages.py [--apply]
"""
import glob, json, os, re, sys
from datetime import datetime, timedelta, timezone
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import jsonbr

CH = 'apps/laqta/chunks'; P = 'apps/laqta/p'
APPLY = '--apply' in sys.argv
CAIRO = timezone(timedelta(hours=2))
MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر']
CAP = 80

def money(v):
    return '{:,.0f}'.format(round(float(v)))

def off_of(r):
    try:
        p = float(r.get('p') or 0); o = float(r.get('o') or 0)
    except Exception:
        return 0
    if not (o > p > 0):
        return 0
    pct = min(99, round((1 - p / o) * 100))
    if pct > CAP or o > p * 5:
        return 0
    return pct

def date_ar(raw):
    try:
        s = str(raw or '')
        dt = datetime.fromisoformat(s.replace('Z', '+00:00'))
        dt = dt.astimezone(CAIRO)
        return '%d %s %d' % (dt.day, MONTHS[dt.month - 1], dt.year)
    except Exception:
        return None

def main():
    man = json.load(open(os.path.join(CH, 'manifest.json'), encoding='utf-8'))
    rows = {}
    for c in man['chunks']:
        for r in jsonbr.load(os.path.join(CH, c['f'])):
            rows[r['id']] = r
    stores = {}
    for s in (man.get('stores') or []):
        if isinstance(s, dict) and s.get('id'):
            stores[s['id']] = s.get('sn') or s.get('name') or s['id']
    pvu = (datetime.now(CAIRO) + timedelta(days=5)).strftime('%Y-%m-%d')
    pages = glob.glob(os.path.join(P, '*', 'index.html'))
    changed = missing = 0
    for path in pages:
        pid = os.path.basename(os.path.dirname(path))
        r = rows.get(pid)
        if not r:
            missing += 1
            continue
        s = open(path, encoding='utf-8').read()
        before = s
        p = float(r.get('p') or 0)
        if p <= 0:
            continue
        off = off_of(r)
        store = stores.get(r.get('s') or '') or r.get('s') or ''
        title = (r.get('t') or '').replace('<', '').replace('>', '')
        # the card: price, and an old price only when the discount survives the guard
        s = re.sub(r'<span class="price">[^<]*</span>', '<span class="price">%s ج.م</span>' % money(p), s, count=1)
        if off:
            s = re.sub(r'<span class="old">[^<]*</span>',
                       '<span class="old">%s ج.م</span>' % money(r.get('o')), s, count=1)
        else:
            s = re.sub(r'<span class="old">[^<]*</span>', '', s, count=1)
        s = re.sub(r'<span class="badge">[^<]*</span>',
                   ('<span class="badge">خصم %d٪</span>' % off) if off else '', s, count=1)
        # «آخر تأكيد للسعر» is the row's own verification time, not the build date
        d = date_ar(r.get('last_verified') or r.get('v'))
        if d:
            s = re.sub(r'آخر تأكيد للسعر: [^<]*', 'آخر تأكيد للسعر: ' + d, s)
        tail = ' بـ%s ج.م' % money(p) + ((' بدل ' + money(r.get('o'))) if off else '')
        s = re.sub(r'<title>[^<]*</title>', '<title>%s%s — %s | لقطة</title>' % (title, tail, store), s, count=1)
        s = re.sub(r'<meta property="og:title" content="[^"]*"',
                   '<meta property="og:title" content="%s%s — %s | لقطة"' % (title, tail, store), s, count=1)
        desc = ('أرخص سعر لقيناه %s ج.م' % money(p)) + ((' بدل %s (خصم %d٪)' % (money(r.get('o')), off)) if off else '') \
            + (' من %s.' % store) + ((' آخر تأكيد للسعر %s.' % d) if d else '')
        s = re.sub(r'<meta name="description" content="[^"]*"',
                   '<meta name="description" content="%s"' % desc, s, count=1)
        s = re.sub(r'<meta property="og:description" content="[^"]*"',
                   '<meta property="og:description" content="%s"' % desc, s, count=1)
        s = re.sub(r'"price": "[0-9.]+"', '"price": "%.2f"' % p, s, count=1)
        s = re.sub(r'"priceValidUntil": "[0-9-]+"', '"priceValidUntil": "%s"' % pvu, s, count=1)
        if s != before:
            changed += 1
            if APPLY:
                open(path, 'w', encoding='utf-8').write(s)
    print('pages=%d rows=%d changed=%d no_row=%d pvu=%s apply=%s' % (len(pages), len(rows), changed, missing, pvu, APPLY))

if __name__ == '__main__':
    main()

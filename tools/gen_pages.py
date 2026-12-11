#!/usr/bin/env python3
"""Generate /p/ product pages by rule, so the pages Google indexes are the ones worth indexing.

A page is worth building when it answers a search someone actually types: the same model sold in
several stores (twins — nobody else has that), a discount a shopper would believe (20–80%), a
section people search in, and a brand+model in the name. The price on the page is the catalogue
row's price at build time, and an old price is shown only when the 80% guard backs it.

usage: python3 tools/gen_pages.py [--limit N] [--apply] [--out DIR]
"""
import glob, gzip, json, os, re, sys
from datetime import datetime, timedelta, timezone
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import jsonbr

APP = 'apps/laqta'; CH = APP + '/chunks'; P = APP + '/p'
APPLY = '--apply' in sys.argv
SKIP_EXISTING = '--skip-existing' in sys.argv
LIMIT = 5000
for i, a in enumerate(sys.argv):
    if a == '--limit':
        LIMIT = int(sys.argv[i + 1])
CAIRO = timezone(timedelta(hours=2))
MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر']
CAP = 80
CATS_WANTED = ('home', 'phones', 'fashion')
BRANDS = ['زانوسي','تورنيدو','سامسونج','إل جي','ال جي','نايك','أديداس','أبل','شاومي','هواوي','أوبو','ريلمي',
          'فيليبس','براون','تيفال','كينوود','هاس','فريش','بيكو','أريستون','اندست','شارب','توشيبا','كانون',
          'نيكون','سوني','بوش','ديل','لينوفو','اتش بي','ريمو','كولمان','مولينكس','سيمنز','بلاك اند ديكر',
          'samsung','apple','nike','adidas','xiaomi','huawei','oppo','realme','philips','braun','tefal',
          'kenwood','bosch','toshiba','sharp','canon','sony','dell','lenovo','hp','lg']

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

def pct_raw(r):
    try:
        p = float(r.get('p') or 0); o = float(r.get('o') or 0)
    except Exception:
        return 0
    return round((1 - p / o) * 100) if o > p > 0 else 0

def date_ar(raw):
    try:
        dt = datetime.fromisoformat(str(raw).replace('Z', '+00:00')).astimezone(CAIRO)
        return '%d %s %d' % (dt.day, MONTHS[dt.month - 1], dt.year)
    except Exception:
        return None

def twin_ids():
    out = set()
    for f in glob.glob(os.path.join(APP, 'twins', 'p', '*.jz')) + glob.glob(os.path.join(APP, 'twins', 'p', '*.gz')):
        try:
            raw = gzip.decompress(open(f, 'rb').read())
            d = json.loads(raw.decode('utf-8'))
        except Exception:
            continue
        for k, v in (d.items() if isinstance(d, dict) else []):
            if isinstance(v, list) and len(v) >= 1:
                out.add(k)
    return out

def main():
    man = json.load(open(os.path.join(CH, 'manifest.json'), encoding='utf-8'))
    catname = {c['id']: c['n'] for c in man.get('cats') or []}
    stores = {s['id']: s for s in (man.get('stores') or []) if isinstance(s, dict) and s.get('id')}
    rows = {}
    for c in man['chunks']:
        for r in jsonbr.load(os.path.join(CH, c['f'])):
            rows[r['id']] = r
    twins = twin_ids()
    scored = []
    for rid, r in rows.items():
        p = float(r.get('p') or 0)
        if p <= 0 or not r.get('img') or not (r.get('u') or '').startswith('http'):
            continue
        pct = pct_raw(r)
        t = (r.get('t') or '')
        low = t.lower()
        s = 0
        if rid in twins:
            s += 3
        if 20 <= pct <= 80:
            s += 2
        if r.get('c') in CATS_WANTED:
            s += 1
        if any(b in t or b in low for b in BRANDS):
            s += 2
        if s < 4:
            continue
        scored.append((s, pct, rid))
    scored.sort(key=lambda x: (-x[0], -x[1]))
    if SKIP_EXISTING:
        # a page already on disk is left alone unless its row changed: the generator runs in
        # batches, and every batch must move forward instead of rebuilding the same top ids
        kept = []
        for s_, pct_, rid_ in scored:
            f_ = os.path.join(P, rid_, 'index.html')
            if os.path.exists(f_):
                r_ = rows.get(rid_) or {}
                txt = open(f_, encoding='utf-8').read()
                price_now = '%.2f' % float(r_.get('p') or 0)
                if ('"price": "%s"' % price_now) in txt:
                    continue
            kept.append((s_, pct_, rid_))
        scored = kept
    pick = scored[:LIMIT]
    print('candidates=%d picked=%d twins_known=%d' % (len(scored), len(pick), len(twins)))
    # one template: the head + stylesheet of a page that is already live, then the body here
    tpl = open(os.path.join(P, 'rn449bebd1', 'index.html'), encoding='utf-8').read()
    head = tpl[:tpl.index('<title>')]
    css = tpl[tpl.index('<style>'):tpl.index('</style>') + 8]
    pvu = (datetime.now(CAIRO) + timedelta(days=5)).strftime('%Y-%m-%d')
    base = 'https://mostafaheshameg.github.io/apps/laqta'
    by_cat = {}
    for rid, r in rows.items():
        if r.get('img'):
            by_cat.setdefault(r.get('c'), []).append(rid)
    made = 0
    for s, pct, rid in pick:
        r = rows[rid]
        p = float(r['p'])
        off = off_of(r)
        store = stores.get(r.get('s') or '') or {}
        sn = store.get('sn') or store.get('n') or r.get('s') or ''
        cn = catname.get(r.get('c') or '', r.get('c') or '')
        title = re.sub(r'[<>]', '', r.get('t') or '')
        d = date_ar(r.get('last_verified') or r.get('v'))
        img = (r.get('img') or '').replace('&', '&amp;')
        tail = ' بـ%s ج.م' % money(p) + ((' بدل ' + money(r['o'])) if off else '')
        desc = ('أرخص سعر لقيناه %s ج.م' % money(p)) + ((' بدل %s (خصم %d٪)' % (money(r['o']), off)) if off else '') \
            + (' من %s.' % sn) + ((' آخر تأكيد للسعر %s.' % d) if d else '')
        url = '%s/p/%s/' % (base, rid)
        sib = [x for x in by_cat.get(r.get('c'), []) if x != rid][:6]
        tiles = ''.join(
            '<a class="tile" href="/apps/laqta/p/%s/"><img loading="lazy" src="%s" referrerpolicy="no-referrer" alt=""><span>%s</span><b>%s ج.م</b>%s</a>'
            % (x, (rows[x].get('img') or '').replace('&', '&amp;'), re.sub(r'[<>]', '', rows[x].get('t') or '')[:70],
               money(rows[x]['p']),
               ('<s>%s</s>' % money(rows[x]['o'])) if off_of(rows[x]) else '')
            for x in sib)
        html = head + (
            '<title>%s%s — %s | لقطة</title>\n'
            '<meta name="description" content="%s">\n'
            '<link rel="canonical" href="%s">\n'
            '<meta property="og:type" content="product">\n<meta property="og:site_name" content="لقطة">\n'
            '<meta property="og:locale" content="ar_EG">\n'
            '<meta property="og:title" content="%s%s — %s | لقطة">\n'
            '<meta property="og:description" content="%s">\n<meta property="og:url" content="%s">\n'
            '<meta property="og:image" content="%s">\n<meta name="twitter:card" content="summary_large_image">\n'
            '<meta name="author" content="Mostafa Hesham">\n'
            '<link rel="icon" href="%s/icon.svg" type="image/svg+xml">\n'
        ) % (title, tail, sn, desc, url, title, tail, sn, desc, url, img, base) + css + (
            '</head>\n<body>\n<header><div class="wrap"><a class="logo" href="%s/">لقطة</a>'
            '<nav>عروض وتخفيضات المتاجر المصرية</nav></div></header>\n<div class="wrap"> '
            '<div class="crumbs"><a href="%s/">لقطة</a> › <a href="/apps/laqta/c/%s/">%s</a> › '
            '<a href="/apps/laqta/store/%s/">%s</a></div>\n<h1>%s</h1>\n'
            '<div class="card deal"> <div><img class="p" src="%s" referrerpolicy="no-referrer" alt="%s"></div> '
            '<div> <div>%s<span class="price">%s ج.م</span>%s</div> '
            '<div class="meta">من %s · آخر تأكيد للسعر: %s</div> '
            '<a class="btn" href="%s/#/d/%s">افتح العرض في لقطة</a> '
            '<a class="btn alt" href="%s" rel="nofollow noopener" target="_blank">روح لصفحة المتجر</a> '
            '<div class="note">السعر بيتغير من المتجر. السعر النهائي هو اللي في صفحة المتجر وقت الشراء.</div> </div>\n</div>\n'
            '<h2>عروض تانية في %s</h2>\n<div class="grid">%s</div>\n'
            '<h2>كل عروض %s</h2>\n<div class="list"><a href="/apps/laqta/store/%s/">تصفح كل عروض %s في لقطة <span>←</span></a></div> </div>\n'
            '<footer>© 2026 Mostafa Hesham · لقطة بتجمع عروض المتاجر المصرية، والسعر النهائي هو اللي في صفحة المتجر.</footer>\n'
            '</body>\n</html>\n'
        ) % (base, base, r.get('c') or '', cn, r.get('s') or '', sn, title, img, title,
             ('<span class="badge">خصم %d٪</span>' % off) if off else '',
             money(p), ('<span class="old">%s ج.م</span>' % money(r['o'])) if off else '',
             sn, d or '', base, rid, r.get('u') or '', cn, tiles, sn, r.get('s') or '', sn)
        html = html.replace('<script type="application/ld+json">', '<script type="application/ld+json">')
        # the availability the catalogue actually knows, never a blanket InStock: a page that
        # claims InStock for a sold-out product sends people to a shop that has nothing, which
        # is the same lie as a wrong price. No field at all when the row does not say.
        _av = r.get('av', None)
        if _av is True or _av == 1:
            _avs = ', "availability": "https://schema.org/InStock"'
        elif _av is False or _av == 0:
            _avs = ', "availability": "https://schema.org/OutOfStock"'
        else:
            _avs = ''
        ld = (('<script type="application/ld+json">{"@context": "https://schema.org", "@type": "Product", "name": "%s", '
               '"image": ["%s"], "offers": {"@type": "Offer", "price": "%.2f", "priceCurrency": "EGP"'
               + _avs +
               ', "url": "%s", "priceValidUntil": "%s", '
               '"seller": {"@type": "Organization", "name": "%s"}}}</script>')
              % (title.replace('"', ' '), (r.get('img') or '').replace('"', ''), p, r.get('u') or '', pvu, sn))
        html = html.replace('</head>', ld + '\n</head>', 1)
        d_out = os.path.join(P, rid)
        if APPLY:
            os.makedirs(d_out, exist_ok=True)
            open(os.path.join(d_out, 'index.html'), 'w', encoding='utf-8').write(html)
        made += 1
    print('pages written:', made, 'apply=', APPLY)

if __name__ == '__main__':
    main()

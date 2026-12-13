#!/usr/bin/env python3
"""gen_ogmeta.py — write the share description from the manifest.

The link preview is the first thing anyone sees when the site is shared on WhatsApp, and it
carried numbers typed by hand («409,477 عرض من 1,208 متجر») for weeks after the catalogue had
moved to 496,769 offers across 1,173 shops. It is now read out of chunks/manifest.json on every
publish, the same numbers the counter prints, so the two cannot drift apart again.

usage: python3 tools/gen_ogmeta.py [--chunks apps/laqta/chunks] [--page apps/laqta/index.html]
prints one JSON line: {"offers":…,"stores":…}
"""
import argparse, json, os, re, sys

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--chunks', default=os.path.join(BASE, 'apps', 'laqta', 'chunks'))
    ap.add_argument('--page', default=os.path.join(BASE, 'apps', 'laqta', 'index.html'))
    a = ap.parse_args()

    man = json.load(open(os.path.join(a.chunks, 'manifest.json'), encoding='utf-8'))
    total = int(man.get('total') or 0)
    counts = (man.get('counts') or {})
    stores = counts.get('store') or {}
    nstores = len([k for k, v in stores.items() if (v or 0) > 0]) or len(man.get('stores') or [])
    if not total or not nstores:
        print('og meta: manifest has no total/stores — left alone')
        return 1

    desc = '{:,} عرض من {:,} متجر مصري، بأسعار متحدّثة كل يوم. قارن واختار الأرخص.'.format(total, nstores)

    html = open(a.page, encoding='utf-8').read()
    pat = re.compile(r'(<meta property="og:description" content=")([^"]*)(")')
    m = pat.search(html)
    if not m:
        print('og meta: no og:description tag in the page')
        return 1
    if m.group(2) == desc:
        print(json.dumps({'offers': total, 'stores': nstores, 'changed': False}))
        return 0
    html = html[:m.start(2)] + desc + html[m.end(2):]
    open(a.page, 'w', encoding='utf-8').write(html)
    print(json.dumps({'offers': total, 'stores': nstores, 'changed': True}, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())

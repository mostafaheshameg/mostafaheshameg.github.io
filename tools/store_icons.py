#!/usr/bin/env python3
"""Resolve each store's own icon: apple-touch-icon, then favicon, then og:image.

The store's real mark is clearer to a user than a made-up letter, so this only records what
the store's own site serves. A store with nothing usable is left out of the map and the app
keeps the initials it already draws. Nothing is downloaded into the repo: the app points at
the store's own file.
"""
import glob
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

REPO = '/home/sandbox/repo/apps/laqta'
UA = 'Mozilla/5.0 (compatible; LaqtaBot/1.0; +https://mostafaheshameg.github.io/apps/laqta/)'
MIN_BYTES = 1200      # below this it is a 16px stub, not a mark
MAX_BYTES = 120000    # an og:image above this is a banner, not an icon


def head(url, timeout=7):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = r.read(200000)
        return r.status, r.headers.get('Content-Type', ''), len(data), data


def icon_for(store, domain):
    base = 'https://' + domain
    tried = []
    # the pages we know, in the order a store usually publishes its mark
    for path in ('/apple-touch-icon.png', '/apple-touch-icon-precomposed.png', '/favicon.ico'):
        u = base + path
        try:
            st, ct, n, data = head(u)
            tried.append((u, st, ct, n))
            if st == 200 and n >= MIN_BYTES and ('image' in ct or data[:4] in (b'\x89PNG', b'\x00\x00\x01\x00')):
                return {'icon': u, 'bytes': n, 'kind': 'touch' if 'apple' in path else 'favicon'}, tried
        except Exception as e:
            tried.append((u, 'err', str(e)[:60], 0))
    # last resort: what the store's home page declares
    try:
        st, ct, n, data = head(base + '/')
        html = data.decode('utf-8', 'ignore')
        for pat, kind in ((r'<link[^>]+rel=["\']apple-touch-icon[^>]*href=["\']([^"\']+)', 'touch'),
                          (r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)', 'og'),
                          (r'<link[^>]+rel=["\'][^"\']*icon[^>]*href=["\']([^"\']+)', 'favicon')):
            m = re.search(pat, html, re.I)
            if m:
                u = urllib.parse.urljoin(base + '/', m.group(1))
                if u.startswith('http://'):
                    u = 'https://' + u[7:]
                try:
                    st2, ct2, n2, d2 = head(u)
                    if kind == 'og':
                        if st2 == 200 and MIN_BYTES <= n2 <= MAX_BYTES:
                            return {'icon': u, 'bytes': n2, 'kind': kind}, tried
                    elif st2 == 200 and n2 >= MIN_BYTES:
                        return {'icon': u, 'bytes': n2, 'kind': kind}, tried
                except Exception as e:
                    tried.append((u, 'err', str(e)[:60], 0))
    except Exception as e:
        tried.append((base + '/', 'err', str(e)[:60], 0))
    return None, tried


def main():
    only = sys.argv[1:] or None
    out = {}
    jobs = []
    for f in sorted(glob.glob(os.path.join(REPO, 'store', '*.json'))):
        code = os.path.basename(f)[:-5]
        if only and code not in only:
            continue
        try:
            d = json.load(open(f, encoding='utf-8'))
        except Exception:
            continue
        rows = d if isinstance(d, list) else (d.get('rows') or [])
        dom = ''
        for r in rows[:5]:
            try:
                h = urllib.parse.urlparse(str(r.get('u') or '')).netloc.lower()
            except Exception:
                h = ''
            if h:
                dom = h.replace('www.', '')
                break
        if dom:
            jobs.append((code, dom))
    print('stores to resolve', len(jobs))

    def work(job):
        code, dom = job
        icon, tried = icon_for(code, dom)
        return code, dom, icon, tried

    done = 0
    with ThreadPoolExecutor(max_workers=16) as ex:
        for code, dom, icon, tried in ex.map(work, jobs):
            done += 1
            if icon:
                out[code] = {'d': dom, 'u': icon['icon'], 'b': icon['bytes'], 'k': icon['kind']}
            if done % 40 == 0:
                json.dump(out, open(os.path.join(REPO, 'store_icons.json'), 'w', encoding='utf-8'),
                          ensure_ascii=False, sort_keys=True)
                print('resolved', done, 'with icon', len(out), flush=True)
    path = os.path.join(REPO, 'store_icons.json')
    json.dump(out, open(path, 'w', encoding='utf-8'), ensure_ascii=False, sort_keys=True)
    print('icons', len(out), 'of', len(jobs), '->', path)


if __name__ == '__main__':
    main()

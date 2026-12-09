#!/usr/bin/env python3
"""Print the IMG_HOSTS array the worker's /img proxy allows.

The rule is mechanical: a host may be proxied when a catalog row carries an image from
it. The worker embeds the result because it cannot read the chunks, so this script
exists to regenerate that list whenever a batch adds a store.

Two shapes are allowed for each catalog host:
  * the exact hostname (media.btech.com, cdn.shopify.com, ...);
  * the merchant's own base domain (www.mazaya.eg -> mazaya.eg), because a shop may
    302 its images to a sibling host (backend.mazaya.eg). Hosts that are shared CDNs
    are kept exact: allowing *.shopify.com or *.hypernode.io would open the proxy to
    every other customer of that CDN.

    python3 tools/img_hosts.py            # the array, ready to paste into the worker
    python3 tools/img_hosts.py --hosts    # exact catalog hostnames, one per line
"""
import glob
import json
import os
import sys
from urllib.parse import urlparse

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
APP = os.path.join(ROOT, 'apps', 'laqta')

# shared CDNs and hosts: never widened to their base domain
EXACT_ONLY = {
    'cdn.shopify.com',
    'eg.jumia.is',
    'm.media-amazon.com',
    'f.nooncdn.com',
    'rayashop.hypernode.io',
    'cdnprod.mafretailproxy.com',
    'cdn.mafrservices.com',
}


def hosts():
    out = set()
    for f in glob.glob(os.path.join(APP, 'chunks', 'c-*.json')):
        d = json.load(open(f, encoding='utf-8'))
        for r in (d if isinstance(d, list) else d.get('rows', [])):
            img = r.get('img') or ''
            if img:
                h = (urlparse(img).hostname or '').lower()
                if h:
                    out.add(h)
    return sorted(out)


def base(h):
    parts = h.split('.')
    if len(parts) <= 2:
        return h
    if len(parts) >= 3 and parts[-1] == 'eg' and parts[-2] in ('com', 'net', 'org'):
        return '.'.join(parts[-3:])
    return '.'.join(parts[-2:])


def allow():
    out = set(hosts())
    for h in list(out):
        if h not in EXACT_ONLY:
            out.add(base(h))
    return sorted(out)


def main():
    if '--hosts' in sys.argv:
        print('\n'.join(hosts()))
        return
    print('const IMG_HOSTS = [')
    for h in allow():
        print('  "%s",' % h)
    print('];')


if __name__ == '__main__':
    main()

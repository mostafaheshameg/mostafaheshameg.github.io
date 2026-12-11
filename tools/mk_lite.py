#!/usr/bin/env python3
"""Write the two files the first screen actually needs.

The published manifest carried every bookkeeping map the pipeline keeps (audStore, storeOf,
storeChunks, search, ...): 1.17 MB decoded, of which the app reads two keys, counts.cat and
counts.store. The feed carried the same bookkeeping plus 1,341 items, and the home grid shows
forty at a time. So the page paid ~600 KB of transfer for numbers nothing on it asks for.

manifest-lite.json  {updated, total, cats, stores, counts:{cat, store}}
feed-lite.json      {updated, total, items[0:240]}

The full files stay where they are: the pipeline and the checks read them.
"""
import json, os

CH = 'apps/laqta/chunks'
APP = 'apps/laqta'

man = json.load(open(os.path.join(CH, 'manifest.json'), encoding='utf-8'))
c = man.get('counts') or {}
lite = {
    'updated': man.get('updated'),
    'total': man.get('total'),
    'cats': man.get('cats') or [],
    'stores': man.get('stores') or [],
    'counts': {'cat': c.get('cat') or {}, 'store': c.get('store') or {}},
}
out_man = os.path.join(CH, 'manifest-lite.json')
json.dump(lite, open(out_man, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

feed = json.load(open(os.path.join(APP, 'feed.json'), encoding='utf-8'))
items = (feed.get('items') or [])[:240]
fl = {'updated': feed.get('updated'), 'total': feed.get('total'), 'items': items}
out_feed = os.path.join(APP, 'feed-lite.json')
json.dump(fl, open(out_feed, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

kb = lambda p: round(os.path.getsize(p) / 1024, 1)
print('lite: manifest %s KB (full %s) · feed %s KB / %d items (full %s)' % (
    kb(out_man), kb(os.path.join(CH, 'manifest.json')), kb(out_feed), len(items), kb(os.path.join(APP, 'feed.json'))))

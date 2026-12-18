#!/usr/bin/env python3
"""bump_tag.py - give index.html a fresh cache tag on every publish.

The tag is what tells a phone that search.js and the data behind it moved. It used to be typed
in by hand with the code, so a publish that only changed data left the tag on the old value and
a reader with the file already cached kept the old catalogue. One tag, four places (og:image,
twitter:image, the search.js src and the PAGEV regex that reads it back), written together.

usage: python3 tools/bump_tag.py [--index apps/laqta/index.html]
"""
import argparse, re, time

ap = argparse.ArgumentParser()
ap.add_argument('--index', default='apps/laqta/index.html')
a = ap.parse_args()
s = open(a.index, encoding='utf-8').read()
m = re.findall(r'20\d{6}e\d+', s)
if not m:
    raise SystemExit('bump_tag: no tag found in %s' % a.index)
old = m[0]
new = time.strftime('%Y%m%d') + 'e' + time.strftime('%H%M')
if new == old:
    new = old[:-1] + str((int(old[-1]) + 1) % 10)
s = s.replace(old, new)
# Main 17:11 18/12: the app.js src carried a tag of its own that this loop never touched, so a
# returning reader kept the old script for ever. Every ?v= on a script gets the new tag.
s = re.sub(r'(app\.js|search\.js|sw\.js|laqta-fixes\.js)\?v=20\d{6}e\d+', lambda m: m.group(1) + '?v=' + new, s)
open(a.index, 'w', encoding='utf-8').write(s)
print('tag', old, '->', new, 'in', len(m), 'places')

import re

p = 'apps/laqta/index.html'
s = open(p, encoding='utf-8').read()

# 1. raw first for every file
old = "    var hosts=BIG.test(r)?[RAW,JSD]:[JSD,RAW];"
new = """    /* Main 13:02 18/12: raw is first for every file. jsDelivr refuses a repo over 50 MB whenever it
       tries to warm a new version, so it can only be a fallback now; the site's own copy stays
       behind both. */
    var hosts=[RAW,JSD];"""
assert old in s, 'host line not found'
s = s.replace(old, new, 1)

# 2. the stray skeleton cards left outside the grid by an earlier edit
stray = ('<div class="card lqsk" aria-hidden="true"><div class="thumb skthumb"></div>'
         '<div class="skline sk1"></div><div class="skline sk2"></div><div class="skline sk3"></div></div>')
n_stray = s.count(stray)
s = s.replace(stray, '')
s = s.replace('<div class="empty" id="bootline" style="grid-column:1/-1;display:none">بنجهّز الأسعار…</div></div><div class="empty" id="bootline" style="grid-column:1/-1;display:none">بنجهّز الأسعار…</div>',
              '<div class="empty" id="bootline" style="grid-column:1/-1;display:none">بنجهّز الأسعار…</div>')

# 3. the filters block goes before the grid
start = s.index('    <div id="filtersbelow">')
end = s.index('    </div>', start) + len('    </div>')
block = s[start:end]
s = s[:start] + s[end:]
anchor = '    <div class="grid" id="grid">'
assert anchor in s, 'grid not found'
s = s.replace(anchor, block + '\n' + anchor, 1)

open(p, 'w', encoding='utf-8').write(s)
print('raw first | stray skeletons removed:', n_stray, '| filtersbelow before grid')

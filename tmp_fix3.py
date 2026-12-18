p = 'apps/laqta/index.html'
s = open(p, encoding='utf-8').read()

# 1. raw first for every file (Main 13:02 confirmed: the repo is over jsDelivr's 50 MB limit)
old = "    var hosts=BIG.test(r)?[RAW,JSD]:[JSD,RAW];"
new = """    /* Main 13:02 18/12: raw is first for every file. jsDelivr refuses a repo over 50 MB whenever it
       tries to warm a new version, so it can only be a fallback now; the site's own copy stays
       behind both. */
    var hosts=[RAW,JSD];"""
assert old in s, 'host line not found'
s = s.replace(old, new, 1)

# 2. the filters block belongs before the grid, not after it
start = s.index('    <div id="filtersbelow">')
end = s.index('</div>', s.index('<div class="sortrow" id="twinrow"', start)) + len('</div>')
block = s[start:end]
s = s[:start] + s[end:]
anchor = '    <div class="grid" id="grid">'
assert anchor in s, 'grid not found'
s = s.replace(anchor, block + '\n' + anchor, 1)

open(p, 'w', encoding='utf-8').write(s)
print('raw first; filtersbelow now before the grid')

#!/usr/bin/env python3
"""Write the static crawl block into apps/laqta/index.html.

Google fetched the app's home page and called it «Crawled - currently not indexed»: 216 KB of
HTML with no product link in it, because every card is drawn by JavaScript. The static pages
(/c/ and /store/ and /best/) are the ones that do get indexed, so the home page has to name
them in plain HTML - no script, no fetch, just <a href>.

    python3 tools/gen_crawl_block.py      # rewrites the block between the markers
"""
import json, os, re, io

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, 'apps', 'laqta')
SITE = 'https://mostafaheshameg.github.io/apps/laqta/'
START = '<!-- crawl:start -->'
END = '<!-- crawl:end -->'

# the eight sections that have a /c/ page
CATS = [('grocery', 'سوبرماركت'), ('phones', 'إلكترونيات'), ('home', 'أجهزة منزلية'),
        ('fashion', 'أزياء'), ('beauty', 'صحة وجمال'), ('kids', 'أطفال'),
        ('sports', 'رياضة'), ('books', 'كتب'),
        ('auto', 'سيارات'), ('pets', 'حيوانات أليفة'), ('other', 'أخرى')]
# every /best/ pair, including the three sections that only have the static page
BEST = CATS


def esc(s):
    return str(s).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;')


def main():
    names = {}
    try:
        d = json.load(io.open(os.path.join(APP, 'store_names.json'), encoding='utf-8'))
        for st in d.get('stores', []):
            if st.get('id'):
                names[st['id']] = st.get('name_ar') or st.get('name_lat') or st['id']
    except Exception:
        pass
    slugs = sorted(x for x in os.listdir(os.path.join(APP, 'store'))
                   if os.path.isdir(os.path.join(APP, 'store', x)))
    # the home page carries a sample of them and one link to the full list: two hundred links on
    # one page is noise, and /stores/ already lists every one of them
    home_slugs = slugs[:58]
    parts = ['<nav class="crawl" aria-label="كل صفحات لقطة">',
             '<h2>كل أقسام لقطة</h2>', '<ul class="crl">']
    for slug, name in CATS:
        parts.append('<li><a href="%sc/%s/">%s</a></li>' % (SITE, slug, esc(name)))
    parts.append('</ul>')
    parts.append('<h2>كل المتاجر</h2>')
    parts.append('<ul class="crl">')
    parts.append('<li><a href="%sstores/">كل المتاجر في صفحة واحدة</a></li>' % SITE)
    for slug in home_slugs:
        parts.append('<li><a href="%sstore/%s/">%s</a></li>' % (SITE, slug, esc(names.get(slug, slug))))
    parts.append('</ul>')
    parts.append('<h2>أرخص الأقسام وأكبر الخصومات</h2>')
    parts.append('<ul class="crl">')
    for slug, name in BEST:
        parts.append('<li><a href="%sbest/%s/">أرخص %s</a></li>' % (SITE, slug, esc(name)))
        parts.append('<li><a href="%sbest/%s-deals/">أكبر خصم %s</a></li>' % (SITE, slug, esc(name)))
    parts.append('</ul>')
    parts.append('</nav>')
    block = START + '\n' + '\n'.join(parts) + '\n' + END

    path = os.path.join(APP, 'index.html')
    s = io.open(path, encoding='utf-8').read()
    if START in s and END in s:
        s = re.sub(re.escape(START) + r'.*?' + re.escape(END), block, s, flags=re.S)
    else:
        anchor = '\n</main>'
        assert s.count(anchor) == 1, 'no </main> to put the block before'
        s = s.replace(anchor, '\n' + block + anchor)
    io.open(path, 'w', encoding='utf-8').write(s)
    links = block.count('<a href=')
    print('crawl block: %d links (%d categories, %d stores, %d best pages)'
          % (links, len(CATS), len(home_slugs), 2 * len(BEST)))


if __name__ == '__main__':
    main()

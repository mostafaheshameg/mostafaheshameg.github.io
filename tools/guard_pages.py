#!/usr/bin/env python3
"""Strip a claimed discount from a product page when the old price cannot be trusted.

A page that says «بدل 45,045 (خصم 92٪)» for a 3,819 oven is publishing a misread, and the
title is what Google indexes. Above 80% off the page shows the price alone: no badge, no
«بدل», no percentage, in the visible body, the title, og/twitter tags and the description.
Everything below the line is untouched.
"""
import re, sys, pathlib, datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent / 'apps' / 'laqta' / 'p'
CAP = 80

def fix(text):
    m = re.search(r'خصم\s*([0-9]{1,2})\s*٪', text)
    if not m:
        return text, None
    pct = int(m.group(1))
    if pct <= CAP:
        return text, pct
    t = text
    # the badge in the body
    t = re.sub(r'<span class="badge">\s*خصم\s*\d+\s*٪\s*</span>', '', t)
    # "بدل 45,045" in title / og:title / og:description / description
    t = re.sub(r'\s*بدل\s*[0-9٬,\.]+', '', t)
    # the "(خصم 92٪)" aside, and any bare "خصم 92٪" left in text
    t = re.sub(r'\s*\(\s*خصم\s*\d+\s*٪\s*\)', '', t)
    t = re.sub(r'خصم\s*\d+\s*٪', '', t)
    t = re.sub(r'\s{2,}', ' ', t)
    return t, pct

def main():
    pages = sorted(ROOT.glob('*/index.html'))
    changed, high = 0, 0
    for p in pages:
        s = p.read_text(encoding='utf-8')
        out, pct = fix(s)
        if pct and pct > CAP:
            high += 1
            if out != s:
                p.write_text(out, encoding='utf-8')
                changed += 1
    print(f'pages={len(pages)} over_cap={high} rewritten={changed}')

if __name__ == '__main__':
    main()

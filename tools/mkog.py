#!/usr/bin/env python3
"""mkog.py - draw the share card (og.jpg) from the built index.

The card used to carry numbers typed by hand, so it kept saying «٣٤٧ ألف عرض · ٩٢١ متجر» long
after the catalogue had moved on. This reads them out of chunks/manifest.json and the chunk rows
every run, so the picture can only ever show what the build just wrote.

usage: python3 tools/mkog.py [--chunks apps/laqta/chunks] [--out apps/laqta/og.jpg] [--keep-html]

prints one JSON line: {"offers":…,"stores":…,"maxPct":…,"bytes":…,"md5":…}
"""
import argparse, hashlib, json, os, re, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import jsonbr
from PIL import Image

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(BASE, 'apps', 'laqta', 'tools', 'fonts')
AR = str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩')


def ar(n):
    """Arabic-Indic digits with the Arabic thousands separator"""
    return ('{:,}'.format(int(n))).replace(',', '٬').translate(AR)


def short(n):
    """the catalogue size as the card says it: 409,477 -> «٤٠٩ ألف»"""
    n = int(n)
    if n >= 100000:
        return ar(int(round(n / 1000.0))) + ' ألف'
    return ar(n)


def max_pct(chunks):
    """the biggest discount the app will actually show: it drops price_unverified rows, the
    «أخرى» section and anything at or above 85% or with an old price 5x the new one, so the card
    must not promise more than that filter lets through"""
    man = json.load(open(os.path.join(chunks, 'manifest.json'), encoding='utf-8'))
    best = 0
    for e in man['chunks']:
        for r in jsonbr.load(os.path.join(chunks, e['f'])):
            if r.get('c') == 'other' or r.get('price_unverified'):
                continue
            p, o = r.get('p'), r.get('o')
            pct = float(r.get('pct') or 0)
            if pct >= 85:
                continue
            if p and o and float(o) >= 5 * float(p):
                continue
            if not pct and p and o and float(o) > float(p):
                pct = round((float(o) - float(p)) / float(o) * 100)
            if pct > best:
                best = pct
    return man, int(best)


def font_face(name, weight, path):
    with open(path, 'rb') as f:
        import base64
        b64 = base64.b64encode(f.read()).decode()
    return ("@font-face{font-family:'%s';font-weight:%d;font-style:normal;"
            "src:url(data:font/ttf;base64,%s) format('truetype')}" % (name, weight, b64))


HTML = """<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<style>
%(faces)s
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1200px;height:630px;overflow:hidden}
body{background:#0a0709;
  font-family:Cairo,'Noto Sans Arabic',sans-serif;position:relative}
.glow{position:absolute;inset:0;
  background:
    radial-gradient(60%% 55%% at 16%% 80%%, rgba(196,32,54,.34), rgba(10,7,9,0) 62%%),
    radial-gradient(45%% 45%% at 88%% 8%%, rgba(150,24,44,.16), rgba(10,7,9,0) 70%%)}
.pct{position:absolute;left:-96px;top:-34px;font-weight:800;font-size:540px;line-height:1;
  color:rgba(122,22,36,.26);letter-spacing:-10px;user-select:none}
.brand-txt{position:absolute;top:20px;left:938px;font-weight:800;font-size:40px;color:#f6f1e7;letter-spacing:1px}
.brand-ico{position:absolute;top:28px;left:1084px}
.head{position:absolute;top:150px;left:180px;width:840px;text-align:center}
.head h1{font-weight:800;font-size:74px;line-height:1.24;color:#f6f1e7;letter-spacing:-1px}
.head h1 em{font-style:normal;color:#e23b53}
.head p{margin-top:22px;font-weight:600;font-size:28px;color:#b3aca4}
.pills{position:absolute;top:424px;left:0;width:1200px;display:flex;justify-content:center;gap:16px}
.pill{border:1px solid rgba(255,255,255,.17);background:rgba(255,255,255,.045);
  border-radius:999px;padding:13px 27px;font-weight:600;font-size:27px;color:#f2ede5;white-space:nowrap}
.pill b{font-weight:800;color:#e23b53}
.url{position:absolute;bottom:26px;left:40px;font-weight:400;font-size:21px;color:#8b857f;
  letter-spacing:.4px;direction:ltr}
</style></head><body>
<div class="glow"></div><div class="pct">%%</div>
<div class="brand-txt">لقطة</div>%(logo)s
<div class="head">
  <h1>عروض وتخفيضات مصر<br><em>في مكان واحد</em></h1>
  <p>سعر قبل وبعد، ونسبة الخصم، ومقارنة بين المتاجر.</p>
</div>
<div class="pills">
  <div class="pill"><b>%(offersNum)s</b> ألف عرض</div>
  <div class="pill">خصم لحد <b>%(pct)s٪</b></div>
  <div class="pill"><b>%(stores)s</b> متجر</div>
</div>
<div class="url">mostafaheshameg.github.io/apps/laqta</div>
</body></html>
"""

LOGO = ('<div class="brand-ico"><svg width="34" height="34" viewBox="0 0 34 34" fill="none" stroke="#f6f1e7" '
        'stroke-width="2"><circle cx="17" cy="17" r="11"/><circle cx="17" cy="17" r="4" fill="#f6f1e7" '
        'stroke="none"/><path d="M17 1v6M17 27v6M1 17h6M27 17h6"/></svg></div>')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--chunks', default=os.path.join(BASE, 'apps', 'laqta', 'chunks'))
    ap.add_argument('--out', default=os.path.join(BASE, 'apps', 'laqta', 'og.jpg'))
    ap.add_argument('--keep-html', action='store_true')
    a = ap.parse_args()

    man, pct = max_pct(a.chunks)
    offers = short(man['total'])
    offers_num = ar(int(round(man['total'] / 1000.0))) if man['total'] >= 100000 else ar(man['total'])
    stores = ar(len(man['counts']['store']))

    faces = ''.join([
        font_face('Cairo', 800, os.path.join(FONTS, 'Cairo-800.ttf')),
        font_face('Cairo', 600, os.path.join(FONTS, 'Cairo-600.ttf')),
        font_face('Cairo', 400, os.path.join(FONTS, 'Cairo-400.ttf')),
    ])
    html = HTML % {'faces': faces, 'offers': offers, 'offersNum': offers_num, 'stores': stores,
                   'pct': ar(pct), 'logo': LOGO}
    tmp = tempfile.mkdtemp(prefix='mkog-')
    hp = os.path.join(tmp, 'og.html')
    open(hp, 'w', encoding='utf-8').write(html)
    png = os.path.join(tmp, 'og.png')
    cmd = ['google-chrome', '--headless=new', '--disable-gpu', '--hide-scrollbars',
           '--window-size=1200,630', '--force-device-scale-factor=1',
           '--virtual-time-budget=4000', '--allow-file-access-from-files',
           '--default-background-color=ff0a0709',
           '--screenshot=' + png, 'file://' + hp]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if not os.path.exists(png):
        print('mkog: chrome wrote no screenshot: %s' % (r.stderr[-400:]), file=sys.stderr)
        return 1
    im = Image.open(png).convert('RGB')
    if im.size != (1200, 630):
        im = im.resize((1200, 630), Image.LANCZOS)
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    im.save(a.out, 'JPEG', quality=92, optimize=True, progressive=True)
    if a.keep_html:
        keep = os.path.join(os.path.dirname(a.out), 'og.html')
        open(keep, 'w', encoding='utf-8').write(html)
    body = open(a.out, 'rb').read()
    print(json.dumps({'offers': offers, 'stores': stores, 'maxPct': pct,
                      'bytes': len(body), 'md5': hashlib.md5(body).hexdigest()}, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())

#!/usr/bin/env python3
"""«إيه اللي اتحسن»: one static page, the last ten items of whatsnew.json, newest first.

Main 22:32 17/12: the strip said «43 تحسين» with nothing behind it. The page is built from the
same file at publish time, so it can never disagree with the counter, and it needs no script.
"""
import html, json

P = 'apps/laqta/whatsnew.json'
OUT = 'apps/laqta/whatsnew.html'
d = json.load(open(P, encoding='utf-8'))
items = sorted(d.get('items') or [], key=lambda i: -int(i.get('n') or 0))[:10]
total = len(d.get('items') or [])

MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر']

def day_ar(iso):
    try:
        y, m, d = str(iso).split('-')
        return '%d %s' % (int(d), MONTHS[int(m) - 1])
    except Exception:
        return str(iso or '')

# the page is read by the user: a commit line about commission links must never surface here
def neutral(txt):
    t = str(txt or '')
    for a, b in (('لينك عمولة', 'لينك شراء'), ('عمولة', 'شراء'), ('العمولة', 'الشراء')):
        t = t.replace(a, b)
    return t

rows = []
for it in items:
    t = html.escape(neutral(it.get('t', '')))
    s = html.escape(neutral(it.get('s', '') or ''))
    day = html.escape(day_ar(it.get('d', '')))
    rows.append('<li><span class="n">%d</span><div style="flex:1"><b>%s</b>%s</div><i>%s</i></li>' % (
        int(it.get('n') or 0), t, ('<p>%s</p>' % s) if s else '', day))

page = """<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>إيه اللي اتحسن · لقطة</title>
<meta name="description" content="آخر التحسينات اللي نزلت في تطبيق لقطة.">
<style>
:root{--bg:#0d1013;--ink:#f2efe6;--ink2:#b9b4a8;--line:#232a32;--brand:#2a3038;--ok:#38b27a}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.7 'Cairo',system-ui,-apple-system,'Segoe UI',sans-serif}
header{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--line);position:sticky;top:0;background:var(--bg)}
header a{color:var(--ink);text-decoration:none;font-weight:800}
h1{font-size:17px;margin:0}
main{padding:14px 16px 40px;max-width:640px;margin:0 auto}
.sum{color:var(--ink2);font-size:13px;margin:0 0 14px}
ul{list-style:none;margin:0;padding:0}
li{display:flex;gap:12px;padding:12px 0;border-bottom:1px solid var(--line)}
li .n{flex:none;width:30px;height:30px;border-radius:9px;background:var(--brand);color:var(--ink2);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px}
li b{display:block;font-size:14.5px}
li p{margin:2px 0 0;color:var(--ink2);font-size:13px}
li i{flex:none;color:#7d7669;font-size:11px;font-style:normal;white-space:nowrap;margin-top:3px}
footer{padding:18px 16px 34px;text-align:center}
footer a{color:var(--ok);text-decoration:none;font-weight:700}
</style>
</head>
<body>
<header><a href="./">لقطة</a><h1>إيه اللي اتحسن</h1></header>
<main>
<p class="sum">آخر %d تحسين من إجمالي %d — الأحدث فوق.</p>
<ul>
%s
</ul>
</main>
<footer><a href="./">ارجع للتطبيق</a></footer>
</body>
</html>
""" % (len(items), total, '\n'.join(rows))

open(OUT, 'w', encoding='utf-8').write(page)
print('whatsnew.html: %d of %d items' % (len(items), total))

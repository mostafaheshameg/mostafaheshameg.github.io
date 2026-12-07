import pathlib, sys
p = pathlib.Path("apps/index.html")
s = p.read_text(encoding="utf-8")
if 'href="laqta/"' in s:
    print("already there")
    sys.exit(0)
card = ('<div class="app"><a class="app-link" href="laqta/">'
        '<div class="ico"><img alt="" src="laqta/icon.svg"></div>'
        '<div class="meta"><div class="name">لقطة</div>'
        '<div class="desc">أقوى عروض وتخفيضات المتاجر المصرية: السعر قبل وبعد، نسبة الخصم، حفظ ومقارنة.</div></div>'
        '<span class="tag">جديد</span></a></div>')
i = s.find('<div class="app">')
if i < 0:
    print("anchor not found")
    sys.exit(1)
p.write_text(s[:i] + card + s[i:], encoding="utf-8")
print("inserted")

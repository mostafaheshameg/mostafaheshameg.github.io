import re,json,time,urllib.request,html
UA="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
def get(u):
    r=urllib.request.Request(u,headers={'User-Agent':UA,'Accept-Language':'ar,en;q=0.8'})
    return urllib.request.urlopen(r,timeout=25).read().decode('utf-8','ignore')
def num(s):
    s=s.replace('\u00a0',' ').replace('ج.م','')
    m=re.search(r'([\d][\d,]*\.?\d*)',s)
    return float(m.group(1).replace(',','')) if m else None
rows=[];seen=set();bad=0
for p in range(1,92):
    h=get('https://www.shoroukbookstores.com/offers/default.aspx?order=latest&size=36&page=%d'%p)
    blocks=re.split(r'<li><div class="bookListItem">',h)[1:]
    if not blocks: break
    for b in blocks:
        bid=re.search(r"data-book-id='([^']+)'",b)
        if not bid: continue
        bid=bid.group(1)
        tm=re.search(r"<strong[^>]*>\s*<a[^>]*>\s*([^<]+)",b)
        title=html.unescape(tm.group(1).strip()) if tm else ''
        dm=re.search(r'class="priceDisc js-card-price"[^>]*>\s*([^<]+)',b)
        om=re.search(r'class="oriPrice js-card-price"[^>]*>\s*([^<]+)',b)
        im=re.search(r"src='(https://www\.shoroukbookstores\.com/images/[^']+)'",b)
        bm=re.search(r'class="discount"[\s\S]{0,160}?خصم\s*([\d.]+)\s*%',b)
        o=num(dm.group(1)) if dm else None      # السعر
        pr=num(om.group(1)) if om else None     # بعد التخفيض
        if not (o and pr and o>pr and title): bad+=1; continue
        if bid in seen: continue
        seen.add(bid)
        pct=round((o-pr)/o*100)
        rows.append({'bid':bid,'t':title,'p':pr,'o':o,'pct':pct,'badge':(float(bm.group(1)) if bm else None),
                     'img':(im.group(1) if im else ''),
                     'u':'https://www.shoroukbookstores.com/books/view.aspx?id='+bid,'page':p})
    time.sleep(0.3)
json.dump(rows,open('/tmp/shorouk_rows.json','w'),ensure_ascii=False)
print('rows',len(rows),'bad',bad)
from collections import Counter
print('pct dist',Counter(r['pct'] for r in rows).most_common(8))
mis=[r for r in rows if r['badge'] is not None and abs(r['badge']-r['pct'])>0.6]
print('badge mismatch',len(mis), mis[:3])

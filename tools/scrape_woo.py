import json,sys,time,urllib.request,re,html
UA="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
def get(u):
    r=urllib.request.Request(u,headers={'User-Agent':UA,'Accept-Language':'ar,en;q=0.8'})
    with urllib.request.urlopen(r,timeout=30) as x:
        return x.read().decode('utf-8','ignore'), dict(x.headers)
def scrape(host,cat,out):
    rows=[];page=1;seen=set();total_pages=None
    while True:
        body,hdr=get('https://%s/wp-json/wc/store/v1/products?per_page=100&page=%d&on_sale=true'%(host,page))
        total_pages=int(hdr.get('X-WP-TotalPages') or hdr.get('x-wp-totalpages') or 1)
        d=json.loads(body)
        if not d: break
        for x in d:
            pr=x.get('prices') or {}
            try:
                p=float(pr.get('price') or 0); o=float(pr.get('regular_price') or 0)
            except: continue
            if not (p>0 and o>p): continue
            if pr.get('currency_code')!='EGP': continue
            if x['id'] in seen: continue
            seen.add(x['id'])
            pct=round((o-p)/o*100)
            rows.append({'wid':x['id'],'t':html.unescape(re.sub('<[^>]+>','',x.get('name') or '')).strip(),
                         'p':p,'o':o,'pct':pct,'c':cat,'s':None,
                         'u':x.get('permalink'),'img':(x.get('images') or [{}])[0].get('src',''),
                         'cats':[c.get('name') for c in (x.get('categories') or [])]})
        if page>=total_pages: break
        page+=1; time.sleep(0.4)
    json.dump(rows,open(out,'w'),ensure_ascii=False)
    print(host,'rows',len(rows),'pages',page,'of',total_pages)
    from collections import Counter
    print(' pct',Counter(r['pct'] for r in rows).most_common(6))
    print(' sample cats',Counter(tuple(r['cats'][:2]) for r in rows).most_common(5))
if __name__=='__main__':
    scrape(sys.argv[1],sys.argv[2],sys.argv[3])

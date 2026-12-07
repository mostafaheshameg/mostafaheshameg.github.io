#!/usr/bin/env python3
"""يجدد عروض أمازون مصر في deals.json ويسيب عروض جوميا زي ما هي.
بيخرج بكود 1 لو ملقاش عروض كفاية، عشان يبان إنه فشل بدل ما يعدي بصمت."""
import json, re, sys, urllib.parse, urllib.request, datetime, pathlib

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
QUERIES = [
 ("grocery",["أرز مصري","زيت عباد الشمس","سكر","شاي","تونة","مكرونة","نسكافيه","جبنة"]),
 ("kids",["حفاضات بامبرز","حليب اطفال","مناديل مبللة"]),
 ("phones",["موبايل","سماعات بلوتوث","شاحن سريع","باور بانك","تابلت","لابتوب","تلفزيون"]),
 ("home",["ثلاجة","غسالة","مكواة بخار","مكنسة كهربائية","ميكروويف","مروحة","طقم حلل","خلاط","مقلاة"]),
 ("fashion",["حذاء رجالي","تيشيرت رجالي","حقيبة ظهر","جاكيت"]),
 ("beauty",["عطر رجالي","شامبو","كريم مرطب","فرشاة اسنان كهربائية","مزيل عرق"]),
 ("sports",["دمبل","سجادة يوغا","كرة قدم"]),
]
HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE / "deals.json"

def num(s):
    if not s: return None
    s = s.replace("\u200f","").replace("\xa0"," ").replace("جنيه","").replace("ج.م","")
    s = re.sub(r"[^\d.,]","",s).replace(",","")
    try:
        v = float(s); return v if v > 0 else None
    except ValueError:
        return None

def get(url):
    req = urllib.request.Request(url, headers={"User-Agent":UA,"Accept-Language":"ar,en;q=0.9"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8","ignore")

def main():
    from bs4 import BeautifulSoup
    deals, seen = [], set()
    misses = 0
    for cat, qs in QUERIES:
        for q in qs:
            try:
                html = get("https://www.amazon.eg/s?k=" + urllib.parse.quote(q))
            except Exception as e:
                print("fetch failed", q, e); misses += 1; continue
            if "s-search-result" not in html:
                print("blocked or empty:", q); misses += 1; continue
            soup = BeautifulSoup(html, "html.parser")
            for it in soup.select('div[data-component-type="s-search-result"]'):
                asin = it.get("data-asin") or ""
                if not re.fullmatch(r"[A-Z0-9]{10}", asin): continue
                t, p, lp = it.select_one("h2"), it.select_one(".a-price .a-offscreen"), it.select_one(".a-text-price .a-offscreen")
                img = it.select_one("img.s-image")
                if not (t and p and img) or asin in seen: continue
                price, old = num(p.get_text(strip=True)), (num(lp.get_text(strip=True)) if lp else None)
                if not price or not old or old <= price * 1.03: continue
                seen.add(asin)
                deals.append({"id":"a"+asin,"t":t.get_text(" ",strip=True)[:150],"img":img.get("src") or "",
                              "p":price,"o":old,"pct":round((old-price)/old*100),"c":cat,"s":"amazon",
                              "u":"https://www.amazon.eg/dp/"+asin})
    if len(deals) < 60:
        print("only %d deals, leaving file untouched (%d failed requests)" % (len(deals), misses))
        return 1
    data = json.loads(OUT.read_text(encoding="utf-8"))
    keep = [d for d in data["deals"] if d["s"] != "amazon"]
    for cat in {d["c"] for d in deals}:
        pass
    deals.sort(key=lambda d: -d["pct"])
    capped, per = [], {}
    for d in deals:
        per[d["c"]] = per.get(d["c"], 0) + 1
        if per[d["c"]] <= 40: capped.append(d)
    now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=2)))
    data["deals"] = capped + keep
    data["updated"] = now.isoformat(timespec="minutes")
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",",":")), encoding="utf-8")
    print("wrote %d deals (%d amazon, %d kept)" % (len(data["deals"]), len(capped), len(keep)))
    return 0

if __name__ == "__main__":
    sys.exit(main())

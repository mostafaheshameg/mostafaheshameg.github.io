#!/usr/bin/env python3
"""لقطة — بيجدد عروض أمازون مصر في deals.json.
كل تشغيل بيعيد تأكيد شريحة من البحث، بيحدّث السعر، وبيشيل أي عرض مش متأكد منه في آخر 90 دقيقة
وبينقله لقايمة oos (خلص من المخزون / محتاج تأكيد)."""
import json, re, sys, urllib.parse, urllib.request, datetime, pathlib

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
QUERIES = [
 ("grocery",["أرز مصري","زيت عباد الشمس","سكر","شاي","تونة","مكرونة","نسكافيه","جبنة","لبن بودرة","عسل","حلاوة طحينية","مياه معدنية","عصير","بسكويت","شيبسي","قهوة","دقيق","عدس","فول مدمس","صلصة"]),
 ("kids",["حفاضات بامبرز","حليب اطفال","مناديل مبللة","ببرونة","عربة اطفال","كرسي سيارة اطفال","العاب تعليمية","ليجو","حفاضات","مكمل غذائي اطفال"]),
 ("phones",["موبايل","سماعات بلوتوث","شاحن سريع","باور بانك","تابلت","لابتوب","تلفزيون","ساعة ذكية","كفر موبايل","كابل شحن","سماعة راس","شاشة كمبيوتر","راوتر","ماوس","كيبورد","فلاش ميموري","كاميرا"]),
 ("home",["ثلاجة","غسالة","مكواة بخار","مكنسة كهربائية","ميكروويف","مروحة","طقم حلل","خلاط","مقلاة","غلاية مياه","توستر","سجاد","ستائر","مرتبة","وسادة","تكييف","سخان مياه","ديب فريزر","طقم اكواب","ادوات مطحنة"]),
 ("fashion",["حذاء رجالي","تيشيرت رجالي","حقيبة ظهر","جاكيت","بنطلون جينز","قميص رجالي","حذاء رياضي","محفظة","ساعة رجالي","شنطة نسائية","فستان","حزام","نظارة شمسية"]),
 ("beauty",["عطر رجالي","شامبو","كريم مرطب","فرشاة اسنان كهربائية","مزيل عرق","عطر نسائي","مكياج","كريم شعر","صابون","معجون اسنان","سيروم","واقي شمس","مكواة شعر","سيشوار"]),
 ("sports",["دمبل","سجادة يوغا","كرة قدم","مشاية رياضية","دراجة","بار حديد","حبل نط","كرة سلة","بدلة رياضية","شيكر بروتين"]),
]
SLICE = 20          # عدد كلمات البحث في التشغيل العادي (أمازون بتبلوك لو أكتر من كده من سيرفرات GitHub)
FULL_BELOW = 0      # مسح كامل ممنوع من سيرفرات GitHub (بتتحظر)
PAGES = 1
CAP = 120           # أقصى عدد عروض لكل قسم
MAX_AGE_MIN = 90    # أي عرض مش اتأكد منه في المدة دي يتشال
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

def parse(html, cat, found):
    from bs4 import BeautifulSoup
    soup = BeautifulSoup(html, "html.parser")
    for it in soup.select('div[data-component-type="s-search-result"]'):
        a = it.get("data-asin") or ""
        if not re.fullmatch(r"[A-Z0-9]{10}", a): continue
        t = it.select_one("h2"); p = it.select_one(".a-price .a-offscreen")
        lp = it.select_one(".a-text-price .a-offscreen"); img = it.select_one("img.s-image")
        if not (t and p and img): continue
        price = num(p.get_text(strip=True)); old = num(lp.get_text(strip=True)) if lp else None
        if not price or not old or old <= price * 1.03: continue
        found["a"+a] = {"id":"a"+a,"t":t.get_text(" ",strip=True)[:150],"img":img.get("src") or "",
                        "p":price,"o":old,"pct":round((old-price)/old*100),"c":cat,"s":"amazon",
                        "u":"https://www.amazon.eg/dp/"+a}

def main():
    data = json.loads(OUT.read_text(encoding="utf-8"))
    now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=2)))
    nowiso = now.isoformat(timespec="minutes")
    flat = [(c,q) for c,qs in QUERIES for q in qs]
    amazon_now = [d for d in data.get("deals",[]) if d.get("s")=="amazon"]
    if len(amazon_now) < FULL_BELOW:
        batch = flat
    else:
        step = (int(now.timestamp())//300) % len(flat)
        batch = [flat[(step*SLICE+i) % len(flat)] for i in range(SLICE)]
    found, misses = {}, 0
    for cat,q in batch:
        for page in range(1, PAGES+1):
            url = "https://www.amazon.eg/s?k=" + urllib.parse.quote(q) + ("&page=%d" % page)
            try: html = get(url)
            except Exception as e:
                print("fetch failed", q, page, e); misses += 1; continue
            if "s-search-result" not in html:
                print("blocked or empty:", q, page); misses += 1; continue
            parse(html, cat, found)
    print("batch %d queries, found %d deals, misses %d" % (len(batch), len(found), misses))
    if not found and misses > 5:
        print("nothing verified and many misses (blocked) — leaving file untouched, not failing the run")
        return 0
    for d in found.values(): d["v"] = nowiso
    others = [d for d in data.get("deals",[]) if d.get("s")!="amazon"]
    amap = {d["id"]: d for d in amazon_now}
    amap.update(found)
    cutoff = now - datetime.timedelta(minutes=MAX_AGE_MIN)
    oos = {o["id"]: o for o in data.get("oos",[])}
    kept = []
    for k,d in amap.items():
        v = d.get("v")
        try:
            stale = bool(v) and datetime.datetime.fromisoformat(v) < cutoff
        except ValueError:
            stale = True
        if stale:
            oos[k] = {"id":d["id"],"t":d.get("t",""),"img":d.get("img",""),"u":d.get("u",""),
                      "s":d.get("s","amazon"),"c":d.get("c",""),"p":d.get("p"),"o":d.get("o"),"ts":nowiso}
            continue
        kept.append(d); oos.pop(k, None)
    kept.sort(key=lambda d: -d.get("pct",0))
    capped, per = [], {}
    for d in kept:
        per[d["c"]] = per.get(d["c"],0) + 1
        if per[d["c"]] <= CAP: capped.append(d)
    data["deals"] = capped + others
    data["oos"] = sorted(oos.values(), key=lambda o: o.get("ts",""), reverse=True)[:300]
    data["updated"] = nowiso
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",",":")), encoding="utf-8")
    print("wrote %d deals (%d amazon verified/kept, %d others), oos %d"
          % (len(data["deals"]), len(capped), len(others), len(data["oos"])))
    return 0

if __name__ == "__main__":
    sys.exit(main())

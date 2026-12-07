#!/usr/bin/env python3
# Splits the laqta catalog into per-category chunks + manifest so the app never
# downloads or paints the whole catalog at once. Run after any data update:
#   python3 make_chunks.py            -> writes chunks/
import json, os, sys
SRC = ["deals.json", "extra.json", "jumia.json", "multi.json"]
OUT = sys.argv[1] if len(sys.argv) > 1 else "chunks"
CH = int(sys.argv[2]) if len(sys.argv) > 2 else 400
base = json.load(open("deals.json", encoding="utf-8"))
cats, stores, updated = base["cats"], base["stores"], base["updated"]
have, byLink, byNS, deals = {}, {}, {}, []
def reg(x):
    have[x["id"]] = 1
    if x.get("u"): byLink[x["u"]] = x
    if x.get("t") and x.get("s"): byNS[x["t"] + "|" + x["s"]] = x
for x in base["deals"]:
    if x.get("store") and not x.get("s"): x["s"] = x["store"]
    x.setdefault("s", "amazon"); deals.append(x); reg(x)
oos = {}
for f in SRC[1:]:
    if not os.path.exists(f): continue
    j = json.load(open(f, encoding="utf-8"))
    for x in j.get("deals", []):
        ex = (byLink.get(x.get("u")) if x.get("u") else None)
        if not ex and x.get("t") and x.get("s"): ex = byNS.get(x["t"] + "|" + x["s"])
        if ex: continue
        if have.get(x.get("id")): continue
        x["_x"] = 1; deals.append(x); reg(x)
    for o in j.get("oos", []): oos[o["id"]] = o
for x in deals:
    try:
        o, p = float(x.get("o")), float(x.get("p"))
        x["pct"] = round((o - p) / o * 100) if o > 0 and p >= 0 and o > p else 0
    except Exception:
        x["pct"] = 0
cc, cs = {}, {}
for x in deals:
    cc[x["c"]] = cc.get(x["c"], 0) + 1
    cs[x["s"]] = cs.get(x["s"], 0) + 1
os.makedirs(OUT, exist_ok=True)
def dump(name, obj):
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as fh:
        json.dump(obj, fh, ensure_ascii=False, separators=(",", ":"))
dump("first.json", sorted(deals, key=lambda x: -x["pct"])[:120])
bycat = {}
for x in deals: bycat.setdefault(x["c"], []).append(x)
chunks = []
for c, arr in bycat.items():
    arr.sort(key=lambda x: -x["pct"])
    for i in range(0, len(arr), CH):
        part = arr[i:i + CH]
        fn = "c-%s-%d.json" % (c, i // CH)
        dump(fn, part)
        chunks.append({"c": c, "i": i // CH, "f": fn, "n": len(part)})
dump("manifest.json", {"updated": updated, "cats": cats, "stores": stores, "oos": list(oos.values()),
                      "total": len(deals), "counts": {"cat": cc, "store": cs},
                      "chunks": chunks, "first": "first.json", "size": CH})
print("deals", len(deals), "chunks", len(chunks), "cats", len(cc))

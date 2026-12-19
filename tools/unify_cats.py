"""unify_cats.py - the engine is the single source of a row's section.

A row's section is decided by tools/build_search.js (cat_fix.json rules, the kids guard, the
store-profile fallback) and that decision is what the section list, the search filter and the
card label all read from rows.bin. The catalogue chunks carried the upstream file's own
category, so the same product could sit in one section and be labelled as another: 21,366 rows
disagreed when this was first measured.

Run this after build_search has written rows.bin and before the publish, so the shipped chunks
say exactly what the engine says. Read-only by default; --apply rewrites the chunk files.
"""
import json,glob,brotli,collections,os,sys,hashlib
base='/home/sandbox/repo/apps/laqta'
APPLY = '--apply' in sys.argv
pm=json.load(open(base+'/chunks/mp/pmap.json'))
cats=pm['cats']
rb=open(base+'/chunks/mp/rows.bin','rb').read(); n=pm['rows']
slots=[l.split('\t')[0] for l in open(base+'/chunks/mp/slots.txt',encoding='utf-8').read().split('\n') if l]
print('slots',len(slots),'rows',n)
assert len(slots)==n, 'slot count != rows'
id2cat={}
for i in range(n):
    o=12*i
    if rb[o]==255: continue
    id2cat[slots[i]]=cats[rb[o+3]]
print('id2cat',len(id2cat))
changed=0; total=0; moves=collections.Counter(); nomap=0
out_files=[]
for f in sorted(glob.glob(base+'/chunks/c-*.json.br')):
    rows=json.loads(brotli.decompress(open(f,'rb').read()).decode())
    dirty=False
    for r in rows:
        if not isinstance(r,dict): continue
        total+=1
        c2=id2cat.get(r.get('id'))
        if c2 is None: nomap+=1; continue
        # Main 14:30 19/12: EVERY row gets `c0` on the first pass, not only the rows that change.
        # A rule cascade that starts from the previous round's answer for most rows is not a fixed
        # point: أطفال kept 14,146 rows in one round and 13,279 in the next with the same data.
        # Freezing every row's starting section is what makes the chain reproducible.
        if not r.get('c0'): r['c0']=r.get('c'); dirty=True
        if c2!=r.get('c'):
            # Main 14:30 19/12: the value being replaced is the SOURCE's own section on the first
            # pass; keep it as `c0` so build_search starts every later round from the same place
            # instead of from last round's answer. That feedback loop is what moved 3,716 rows
            # between أطفال and أخرى with no data change.
            if not r.get('c0'): r['c0']=r.get('c')
            moves[(r.get('c'),c2)]+=1; changed+=1; r['c']=c2; dirty=True
    if APPLY and dirty:
        buf=brotli.compress(json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode(),quality=9)
        open(f,'wb').write(buf); out_files.append(os.path.basename(f))
print('rows in chunks',total,'changed',changed,'no map',nomap,'files rewritten',len(out_files))
print('top moves:')
for (a,b),k in moves.most_common(12): print('   %s -> %s  %d' % (a,b,k))
# after counts
after=collections.Counter()
for f in glob.glob(base+'/chunks/c-*.json.br'):
    for r in json.loads(brotli.decompress(open(f,'rb').read()).decode()):
        # a row marked unavailable (av 0) is deliberately not in rows.bin: it stays in the chunk
        # as the record that the shop dropped it (Main 16/12 09:11) and must not make the two
        # counts disagree.
        if isinstance(r,dict) and not (r.get('av')==0 or r.get('av') is False): after[r.get('c')]+=1
print('chunks after', dict(after))
rbcat=collections.Counter(id2cat.values())
print('rows.bin    ', dict(rbcat))
print('MATCH', dict(after)==dict(rbcat))

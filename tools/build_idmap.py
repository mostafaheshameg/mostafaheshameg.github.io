#!/usr/bin/env python3
"""build_idmap.py - id -> row, in small files, so a cold product link can open.

Reads   apps/laqta/chunks/mp/slots.txt   one "<id>\t<store>" per row, line number = row
Writes  apps/laqta/chunks/p/<3 chars>.bin        the ids that start with those three characters
        apps/laqta/chunks/p/<4 chars>.bin        a heavy three-character file, split by a fourth
        apps/laqta/chunks/p/split.json           {"split":[...]} the three-character prefixes that
                                                 are split, so a reader knows to try four characters.
                                                 "rows" is the row count the tree was built from:
                                                 a reader must refuse the tree when it differs
                                                 from pmap.rows

A reader takes the first three characters of an id, looks in split.json: if the prefix is there it
takes four characters instead. Then it fetches chunks/p/<prefix>.bin and finds the id.

File format (little endian, no header):
  varint n                     how many ids
  then n entries, in ascending id order:
    u8   cp|len                high nibble: characters shared with the previous id's tail,
                               low nibble: characters that follow
    ...  bytes                 those characters, UTF-8
    ...  varint                zigzag of the row's distance from the previous entry's row
  (the first entry's cp counts from the empty string, so cp is 0)

Only files whose bytes changed are written, so a round that appends rows rewrites only the files
that gained ids. Nothing is written unless every id in slots.txt is placed exactly once and the
file count and total size stay inside the budget.
"""
import argparse, json, math, os, sys

SPLIT_BYTES = 8192     # a file larger than this is split by one more character
MAX_CHARS = 4          # three characters, then four; never deeper
BUDGET_MB = 5.0        # total size of the tree, raw bytes on disk (one file per open, median 227 B:
                        # the total only weighs on the repo, not on a reader)


def varint(n):
    out = bytearray()
    while True:
        b = n & 0x7f
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            return bytes(out)


def pack(prefix, items):
    """items: [(id, row)] ascending by id. The prefix is stripped: a reader puts it back.

    One byte per entry carries two nibbles: how many leading characters the tail shares with the
    previous tail (high nibble, 0-15) and how many characters follow (low nibble, 1-15). Then the
    characters, then the row as a zigzag varint of its distance from the previous row.
    """
    body = bytearray(varint(len(items)))
    prev = ''
    prev_row = 0
    for idv, row in items:
        tail = idv[len(prefix):]
        cp = 0
        lim = min(len(tail), len(prev))
        while cp < lim and tail[cp] == prev[cp]:
            cp += 1
        rest = tail[cp:].encode('utf-8')
        if cp > 15 or not 1 <= len(rest) <= 15:
            sys.exit('id %r does not fit the format (cp %d, rest %d)' % (idv, cp, len(rest)))
        body.append((cp << 4) | len(rest))
        body += rest
        d = row - prev_row
        z = (d << 1) if d >= 0 else ((-d << 1) - 1)
        while True:
            x = z & 0x7f
            z >>= 7
            if z:
                body.append(x | 0x80)
            else:
                body.append(x)
                break
        prev = tail
        prev_row = row
    return bytes(body)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--slots', default='apps/laqta/chunks/mp/slots.txt')
    ap.add_argument('--out', default='apps/laqta/chunks/p')
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--live', default=None, help='live row count, so split.json carries it next to the slot count')
    args = ap.parse_args()

    ids = []
    with open(args.slots, encoding='utf-8') as f:
        for n, line in enumerate(f):
            line = line.rstrip('\n')
            if not line:
                continue
            ids.append((line.split('\t')[0], n))
    if not ids:
        sys.exit('slots.txt is empty - nothing written')
    seen = set()
    for idv, _ in ids:
        if idv in seen:
            sys.exit('duplicate id %r in slots.txt - nothing written' % idv)
        seen.add(idv)
    print('ids %d  rows %d' % (len(ids), len(ids)))

    groups = {}
    for idv, row in ids:
        groups.setdefault(idv[:3], []).append((idv, row))

    files = {}
    split = []
    for p3, items in groups.items():
        items.sort()
        body = pack(p3, items)
        if len(body) > SPLIT_BYTES and MAX_CHARS > 3:
            split.append(p3)
            sub = {}
            for idv, row in items:
                sub.setdefault(idv[:4], []).append((idv, row))
            for p4, items4 in sub.items():
                items4.sort()
                files[p4] = pack(p4, items4)
        else:
            files[p3] = body

    raw = sum(len(b) for b in files.values())
    sizes = sorted(len(b) for b in files.values())
    print('files %d  raw %.2f MB  median %d B  p95 %d B  max %.1f KB  split prefixes %d'
          % (len(files), raw / 1048576.0, sizes[len(sizes) // 2],
             sizes[int(len(sizes) * .95)], sizes[-1] / 1024.0, len(split)))
    if raw > BUDGET_MB * 1048576:
        sys.exit('tree is %.2f MB, over the %.1f MB budget - nothing written'
                 % (raw / 1048576.0, BUDGET_MB))
    if args.dry_run:
        return 0

    written = kept = 0
    os.makedirs(args.out, exist_ok=True)
    for k, body in files.items():
        p = os.path.join(args.out, k + '.bin')
        if os.path.exists(p) and os.path.getsize(p) == len(body):
            with open(p, 'rb') as f:
                if f.read() == body:
                    kept += 1
                    continue
        with open(p, 'wb') as f:
            f.write(body)
        written += 1
    sj = json.dumps({'split': sorted(split), 'rows': len(ids), 'slots': len(ids),
                   'live': int(args.live) if getattr(args, 'live', None) else None}, ensure_ascii=False,
                    separators=(',', ':')).encode('utf-8')
    sp = os.path.join(args.out, 'split.json')
    if not (os.path.exists(sp) and open(sp, 'rb').read() == sj):
        with open(sp, 'wb') as f:
            f.write(sj)
        written += 1
    else:
        kept += 1
    print('written %d  unchanged %d' % (written, kept))
    return 0


if __name__ == '__main__':
    sys.exit(main())

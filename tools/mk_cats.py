#!/usr/bin/env python3
"""One byte of section per row, so a search can count its answer's sections without the row table.

rows.bin is 12 bytes a row (6.75 MB) and the section pills waited for all of it before they could
say a number: on a slow link that was 18 seconds after the cards (Main 20:14 17/12). The section
byte is the one at +3 of every record, so this writes those bytes alone (550 KB) and the engine
counts from them. Same bytes, same numbers, 1/12 of the download.

Run after rows.bin is built, before the data commit.
"""
import os, sys
MP = 'apps/laqta/chunks/mp'
rows = os.path.join(MP, 'rows.bin')
out = os.path.join(MP, 'cats.bin')
d = open(rows, 'rb').read()
if len(d) % 12:
    print('rows.bin is not a whole number of 12-byte records (%d bytes)' % len(d))
    sys.exit(1)
n = len(d) // 12
cats = bytes(d[i * 12 + 3] for i in range(n))
open(out, 'wb').write(cats)
print('cats.bin: %d rows, %d bytes' % (n, len(cats)))

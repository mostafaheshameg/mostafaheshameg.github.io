#!/bin/sh
# One full round: build, commit the data, point the app at the new pin, stamp, gate, ship.
#
# Main 15:50 19/12: the gate used to be a command the operator had to remember to run before
# ship.sh, and once it was forgotten a red gate shipped. Putting gate_fail inside publish.sh does
# not work either: gate_fail compares the tree against the PIN, and the pin does not exist until
# the data commit. So the round is one command with set -e: every step must succeed or the round
# stops, and ship.sh itself refuses without a gate marker for the exact stamped tree.
set -e
cd "$(dirname "$0")/.."

sh tools/publish.sh

NEW=$(sh tools/datacommit.sh "${1:-data: round}" | tail -1)
[ -n "$NEW" ] || { echo "ABORT: no pin from datacommit"; exit 1; }
echo "PIN $NEW"

python3 - "$NEW" <<'PY'
import re, sys
new = sys.argv[1]
for p in ('apps/laqta/index.html', 'apps/laqta/app.js'):
    s = open(p, encoding='utf-8').read()
    s2, n = re.subn(r'(github\.io[/@])([0-9a-f]{10,})(/apps/laqta/)', lambda m: m.group(1) + new + m.group(3), s)
    open(p, 'w', encoding='utf-8').write(s2)
    print('%s: %d pin reference(s) -> %s' % (p, n, new[:10]))
PY

git add -A >/dev/null 2>&1 || true
STAMP=$(git write-tree)
printf '%s\n%s\n' "$STAMP" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > .lq-stamp
echo "STAMP $STAMP"

node tools/gate5.mjs
node tools/gate_fail.mjs
head -1 .lq-stamp > /tmp/lq-fail-ok

LQ_GATE_DONE=$STAMP sh tools/ship.sh
echo "ROUND DONE pin=$NEW"

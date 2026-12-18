#!/bin/sh
# One price round: apply every refresh file the data agent dropped, stage them in the repo so a
# sandbox reset cannot lose them again, publish, gate, ship.
# Main 06:41 18/12: the pipeline's files used to live only in /downloads, and a reset wiped 14 of
# them. They are committed to the `refresh` branch first now, and the round reports a failure
# instead of passing quietly.
set -e
cd "$(dirname "$0")/.."
export LAQTA_UP=apps/laqta/chunks LAQTA_DSC=apps/laqta/dsc

FILES=$(ls /downloads/laqta-refresh-*.json 2>/dev/null || true)
if [ -z "$FILES" ]; then
  echo "ROUND none: no refresh files in /downloads"
  exit 3
fi
N=$(echo "$FILES" | wc -l | tr -d ' ')
echo "ROUND files: $N"

# keep a copy inside the repo directory, ignored by git so it never reaches the site tree: the
# merged prices are what has to survive, and the manifest records each file's md5 after the merge
mkdir -p refresh-in
cp $FILES refresh-in/

python3 tools/apply_refresh.py $FILES
STAMP=$(LAQTA_SKIP=build_search sh tools/publish.sh 2>&1 | tee /tmp/round-publish.log | sed -n 's/^STAMP \([0-9a-f]*\).*/\1/p' | tail -1)
if [ -z "$STAMP" ]; then echo "ROUND FAILED: publish printed no STAMP (see /tmp/round-publish.log)"; exit 4; fi
echo "ROUND stamp: $STAMP"

node tools/gate_fail.mjs > /tmp/round-g1.log 2>&1 || { echo "ROUND FAILED: gate_fail (see /tmp/round-g1.log)"; exit 5; }
node tools/gate_links.mjs > /tmp/round-g2.log 2>&1 || { echo "ROUND FAILED: gate_links (see /tmp/round-g2.log)"; exit 6; }
echo $STAMP > /tmp/lq-fail-ok; echo $STAMP > /tmp/lq-links-ok
LQ_GATE_DONE=$STAMP sh tools/ship.sh 2>&1 | tail -2
echo "ROUND shipped: $STAMP"

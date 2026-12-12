#!/bin/sh
# One publish round. The catalogue check gates the push for real: its exit status is the
# pipeline's, not tail's, so a refusal stops the round instead of printing and moving on.
set -e
export LAQTA_UP=apps/laqta/chunks LAQTA_DSC=apps/laqta/dsc
# build inputs ship packed: a writer that emitted plain JSON gets packed before the build
python3 tools/pack_chunks.py
python3 tools/pack_dsc.py
node tools/build_search.js --write
node tools/mkacc.mjs --root apps/laqta/chunks --engine apps/laqta/search.js --out apps/laqta/chunks/mp/acc.bin
python3 tools/stamp_index.py
python3 apps/laqta/tools/build_search_v2.py
python3 tools/build_idmap.py --slots apps/laqta/chunks/mp/slots.txt --out apps/laqta/chunks/p --live "${LIVE_ROWS:-409477}"
python3 tools/mkog.py
python3 tools/mk_lite.py
python3 tools/mk_low.py
# static «أرخص ٢٠» pages per section, plain HTML for the search engines: rebuilt every publish
# so their content is the current cheapest twenty and Google sees them change day to day
python3 tools/gen_best.py
python3 tools/bump_tag.py
python3 tools/bump_sw.py
python3 tools/check_catalog.py > /tmp/check.log 2>&1 || { cat /tmp/check.log; echo "REFUSED — not pushing"; exit 1; }
tail -3 /tmp/check.log
# THE ROUND IS NOT DONE WHEN THIS SCRIPT EXITS. The gate is the next command, and nothing is
# pushed until it passes: `node tools/gate.mjs`. It lives outside this script because the round
# already takes ~100 seconds and the shell it runs in is capped at 120; inline, the gate was
# being killed by that cap and the push went out ungated. GATE=1 runs it inline anyway, for
# anywhere without the cap.
if [ "${GATE:-0}" = "1" ]; then
  node tools/gate.mjs || { echo "REFUSED — the gate failed, not pushing"; exit 1; }
else
  echo "built and stamped — NEXT: node tools/gate.mjs (nothing is pushed until it passes)"
fi

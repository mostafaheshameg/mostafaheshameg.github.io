#!/bin/sh
# One publish round. The catalogue check gates the push for real: its exit status is the
# pipeline's, not tail's, so a refusal stops the round instead of printing and moving on.
set -e
# Main 15:50 19/12: two rounds overlapped and the second one's recount wrote the manifest after
# the first one's datacommit, so gate_fail failed on a pin that was already pushed. The fix is
# structural, not a habit: a round takes a lock, and a round that finds the lock taken exits
# immediately instead of waiting or interleaving.
LOCK=/tmp/lq-publish.lock
if ! mkdir "$LOCK" 2>/dev/null; then
  OWNER=$(cat "$LOCK/pid" 2>/dev/null || echo '?')
  if [ -n "$OWNER" ] && kill -0 "$OWNER" 2>/dev/null; then
    echo "REFUSED — دورة نشر شغالة (pid $OWNER). اتخطيت."
    exit 1
  fi
  echo "publish: clearing a stale lock left by pid $OWNER"
  rm -rf "$LOCK"
  mkdir "$LOCK" 2>/dev/null || { echo "REFUSED — مفيش قفل"; exit 1; }
fi
echo $$ > "$LOCK/pid"
trap 'rm -rf "$LOCK"' EXIT INT TERM
T0=$(date +%s)
step() { now=$(date +%s); echo "  [$((now - T0))s] $1"; T0=$now; }
export LAQTA_UP=apps/laqta/chunks LAQTA_DSC=apps/laqta/dsc
# build inputs ship packed: a writer that emitted plain JSON gets packed before the build
python3 tools/oldprice_flag.py
step oldprice_flag
python3 tools/pack_chunks.py
step pack_chunks
python3 tools/pack_dsc.py
step pack_dsc
# the store-level old-price mark, after the chunks are packed because it rewrites the packed
# shards: ob = (the store's own rule) OR (the pipeline's obp flag). Wired in on 19/12 after a
# write/read/byte-compare round-trip passed on all 1,802 packed files.
# Main 11:13 19/12: one timestamp shape in every file the app reads — YYYY-MM-DDTHH:MM:SS+HH:MM.
# The old +0200 offsets (and timestamps with no seconds) read as «no date» to any strict parser,
# which makes the daily «verified in the last 24 hours» number wrong. Normalise first, so every
# counter below sees real dates.
python3 tools/normalize_dates.py
step normalize_dates
python3 tools/oldprice_marks.py
step oldprice_marks
# Main 08:58 19/12: this step is NOT optional. A round was published with a stale index on top
# of fresh shards — the search answered from yesterday's rows while the catalogue had today's,
# and nothing in the tree said so. The skip switch is gone: the index is rebuilt every round.
node tools/build_search.js --write
step build_search
# the index files its own section for 889 rows from the same rules the chunks carry: the round
# reconciles them here, right after the index is built, or the publish refuses later on
# Main 12:44 19/12: (ج) is the fix — one derivation shared by build_search and unify_cats — and it
# is not done yet. Check-only mode was tried first and the publish refused at the later gate:
# 889 rows carry a different section in the chunks than in rows.bin, because the two rules really
# are different. Until the shared module lands, unify_cats keeps writing the engine's answer back
# so the tree can ship; recount_cats then makes the published numbers describe the shipped tree.
python3 tools/unify_cats.py --apply > /tmp/unify.log 2>&1 || { cat /tmp/unify.log; echo "REFUSED — unify_cats failed"; exit 1; }
grep -q "MATCH True" /tmp/unify.log || { cat /tmp/unify.log; echo "REFUSED — chunks and rows.bin disagree on a section"; exit 1; }
step unify_cats
# Main 10:41 19/12: mkacc loads the real engine, and the engine refuses to become ready while
# sizes.json describes the previous round's files — it read split.json, pmap.json, sizes.json and
# stopped: «index never became ready» twice, with the shards themselves fine. Sizes first, then
# the bitset; the late gen_sizes call still runs so the shipped sizes match the shipped bytes.
# Main 15:02 19/12: «الأرخص» carried no date at all (0/400), so its card had no «آخر تحقق» line
# while every other surface had one. The row's own date is stamped here from the shards before
# the sizes are measured, so the shipped file and its size describe the same bytes.
python3 tools/cheap_dates.py --write
step cheap_dates
python3 tools/gen_sizes.py
step gen_sizes_pre_mkacc
node tools/mkacc.mjs --root apps/laqta/chunks --engine apps/laqta/search.js --out apps/laqta/chunks/mp/acc.bin
step mkacc
# «جديد في اللقطة» grows from the New: lines of the commits that shipped something
python3 tools/mk_whatsnew.py
step mk_whatsnew
python3 tools/mk_whatsnew_page.py
step mk_whatsnew_page
python3 tools/inline_first.py
step inline_first
python3 tools/cat_first.py
step cat_first
python3 tools/inline_cats.py
step inline_first
python3 tools/stamp_index.py
step stamp_index
python3 apps/laqta/tools/build_search_v2.py
step build_search_v2
# the shards are a copy of rows.bin and the section pills read their category byte from them: a
# rows.bin rebuilt without this refuses the round instead of shipping numbers nobody can reach
python3 tools/check_index_stamp.py
step check_index_stamp
python3 tools/build_idmap.py --slots apps/laqta/chunks/mp/slots.txt --out apps/laqta/chunks/p --live "${LIVE_ROWS:-409477}"
step build_idmap
python3 tools/mkog.py
step mkog
python3 tools/merge_aff.py
step merge_aff
python3 tools/mk_feed.py
step mk_feed
python3 tools/mk_lite.py
step mk_lite
# one section byte per row: the pills count from it instead of waiting for rows.bin
python3 tools/mk_cats.py
step mk_cats
# one store's card pages in 40-row chunks so a search fetches a card, not a 255-row page
python3 tools/split_cp.py --store jumia --rows 40
step split_cp
# one price point a day for the rows a reader can see, then the lowest-price record is read from
# the whole history: without the first step the badge covers only the rows a refresh touched
python3 tools/hist_daily.py --all
step hist_daily
python3 tools/mk_low.py
step mk_low
# the first screen: forty finished cards the grid paints before the catalogue lands
python3 tools/mk_first.py
python3 tools/make_first40.py
step make_first40
# Main 04:12 19/12: inline_first runs at line 30, before feed-lite and before this file, so the
# page shipped the PREVIOUS build's forty cards while first40.json carried the new ones — one more
# reason the first screen changed under the reader. Inline again, now that the forty are current.
python3 tools/inline_first.py
step inline_first_after_first40
# static «أرخص ٢٠» pages per section, plain HTML for the search engines: rebuilt every publish
# so their content is the current cheapest twenty and Google sees them change day to day
python3 tools/gen_best.py
step gen_best
# the share description carries the counter's numbers, read from the manifest: the link
# preview said «409,477 عرض من 1,208 متجر» for weeks after the catalogue moved on
python3 tools/gen_ogmeta.py
step gen_ogmeta
# Main 09:39 19/12: the first call at line 41 runs before mk_lite, so the pills shipped the
# PREVIOUS round's counts (497,091 against the catalogue's 497,150). Inline again here, where
# manifest-lite is the same snapshot og:description was just written from.
python3 tools/inline_cats.py
step inline_cats_final
# the exact byte length of every data file: the engine refuses a short read instead of
# trusting that it parsed
# Main 08:58 19/12: the alias map the app reads for old store links is written here, and this
# step was not in the chain at all — the file on the pin was from a manual run. A file the app
# reads is generated by the round that ships it.
python3 tools/gen_store_pages.py
step gen_store_pages
# Main 11:06 19/12: the «عروض جوميا» shelf reads this file — the discounted rows that carry our
# JForce link. A file the app reads is generated by the round that ships it.
python3 tools/mk_jumia_deals.py
step mk_jumia_deals
python3 tools/gen_sizes.py
step gen_sizes
# Main 10:00 19/12: chunkRows describes the shard files, so it is counted from them here — last,
# after every write. Counting it mid-round left it one row short of the tree (gate_shards refused
# the round: 497151 shards against 497150 in the manifest).
python3 tools/recount_chunkrows.py
step recount_chunkrows
# Main 12:33 19/12: the section numbers flipped between two states every other build — ~835
# products moving back and forth while the total stood still — because build_search stamped them
# from the index before unify_cats moved the rows. Counted from the shards, last.
python3 tools/recount_cats.py
step recount_cats
# Main 11:53 19/12: generators that run after the first normalise pass write the old shape again
# (stores-top.json shipped 8 of them). Normalise once more, last, then refuse anything left.
python3 tools/normalize_dates.py
step normalize_dates_final
# Main 11:13 19/12: a timestamp in a shape nothing can parse stops the build here, not in a
# counter three days later.
python3 tools/check_dates.py
step check_dates
# «جديد النهاردة»: the ids first seen today, written from the chunks every publish so the chip
# counts today's rows, not the day the last import happened
python3 tools/gen_new_today.py
step gen_new_today
# the chip's place in the HTML follows the same file: a chip that unhides after the first paint
# takes 34px out of the home page and pushes the grid down (measured 0.40 of the viewport at 384kbps)
python3 tools/inline_newday.py
step inline_newday
python3 tools/bump_tag.py
step bump_tag
python3 tools/bump_sw.py
step bump_sw
python3 tools/check_catalog.py > /tmp/check.log 2>&1 || { cat /tmp/check.log; echo "REFUSED — not pushing"; exit 1; }
step check_catalog
python3 tools/fix_store_buttons.py --check > /tmp/storebtn.log 2>&1 || { cat /tmp/storebtn.log; echo "REFUSED — a static store page button sends a store id the registry does not have"; exit 1; }
step store_buttons
python3 tools/check_cards.py > /tmp/cards.log 2>&1 || { cat /tmp/cards.log; echo "REFUSED — live slots without a card in the card pages"; exit 1; }
step check_cards
tail -3 /tmp/check.log
# THE ROUND IS NOT DONE WHEN THIS SCRIPT EXITS, and this script never pushes. It stamps the tree
# it just built; tools/ship.sh refuses to run on any other tree, runs the gate on it, and only then
# pushes. Two commands, each well under the shell's 120 second cap, and no path to a push that
# skipped the gate.
git add -A >/dev/null 2>&1 || true
STAMP=$(git write-tree)
printf '%s\n%s\n' "$STAMP" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > .lq-stamp
# Main 16:10 19/12: the gate cannot run here — gate_fail compares the tree against the PIN, and
# the pin is created after this script. The whole round is tools/round.sh: publish, data commit,
# pin, stamp, gate5, gate_fail, ship, all under set -e. A red gate writes no marker and ship.sh
# refuses without one for this exact stamp.
echo "STAMP $STAMP — built and stamped. Finish the round with: sh tools/round.sh"

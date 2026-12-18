#!/bin/sh
# Commit the current data tree to the `data` branch and print the new pin.
# Main 20:22 18/12: aff.json rides along. It used to be committed to main only, so the pin's copy
# stayed frozen at 22 keys while the site served 143 - the pipeline read the dead one and believed
# 69 commission links were missing. One file, one copy.
set -e
cd "$(dirname "$0")/.."
MSG="${1:-data: refresh}"
git fetch -q origin '+refs/heads/data:refs/remotes/origin/data'
PARENT=$(git rev-parse origin/data)
export GIT_INDEX_FILE=/tmp/idxdata.$$
git read-tree "$PARENT"
# Main 20:23 18/12: every file the app fetches rides in this commit, not just the chunks.
# A pin that serves a stale copy of a file the app reads is a lie, and whoever reads the pin
# (the pipeline did) takes old data for current.
for f in apps/laqta/chunks apps/laqta/dsc apps/laqta/hist apps/laqta/catfirst \
         apps/laqta/aff.json apps/laqta/feed.json apps/laqta/feed-lite.json \
         apps/laqta/first40.json apps/laqta/policies.json apps/laqta/brands.json \
         apps/laqta/cheap.json apps/laqta/stores-top.json apps/laqta/deals.json \
         apps/laqta/dupes.json apps/laqta/flags.json apps/laqta/history.json; do
  [ -e "$f" ] && git add -f "$f" >/dev/null 2>&1 || true
done
TREE=$(git write-tree)
NEW=$(git commit-tree "$TREE" -p "$PARENT" -m "$MSG")
git push -q origin "$NEW":data
rm -f "$GIT_INDEX_FILE"
echo "$NEW"

#!/bin/sh
# Publish the catalogue data to its own repository, served through jsDelivr.
#
# The site repo carries the pages and the code; the catalogue is 388 MB of slices, cards and
# history and it grows by ~0.5 MB per 1,000 products. It lives here instead, and the app reads
# it from https://cdn.jsdelivr.net/gh/mostafaheshameg/laqta-data@main/chunks/
#
# usage: sh tools/ship_data.sh            (needs a token that can push to the data repo)
#        PAT_FILE=/path/to/token sh tools/ship_data.sh
set -e
cd "$(dirname "$0")/.."
WT=${LQ_DATA_WT:-/tmp/lq-data}
REMOTE_REPO=${LQ_DATA_REPO:-mostafaheshameg/laqta-data}
PAT=$(cat "${PAT_FILE:-/tmp/pat.txt}")
CH=apps/laqta/chunks
[ -d "$CH" ] || { echo "ABORT: no $CH"; exit 1; }
rm -rf "$WT"
mkdir -p "$WT"
# the build inputs never ship: the app fetches the slices, the row table, the card pages and the
# small JSON files, and nothing else
rsync -a \
  --exclude 'c-*.json.br' --exclude 'match-*.json' --exclude 'rows-*.json' \
  --exclude 'mp/slots.txt' --exclude '*.tmp' \
  "$CH"/ "$WT/chunks"/
SITE_MB=$(find "$WT" -type f -printf '%s\n' | awk '{s+=$1} END {printf "%.0f", s/1048576}')
echo "data tree: $SITE_MB MB · $(find "$WT" -type f | wc -l) files"
cd "$WT"
git init -q
git checkout -q -b main
git add -A
git -c user.name="Mostafa" -c user.email="mostafaheshameg@users.noreply.github.com" \
    commit -q -m "data $(date +%Y%m%d-%H%M)"
git push -q --force "https://x-access-token:$PAT@github.com/$REMOTE_REPO.git" HEAD:main
echo "PUSHED data $SITE_MB MB to $REMOTE_REPO"

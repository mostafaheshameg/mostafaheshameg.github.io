set -e
cd /home/sandbox/repo
# keep untracked helpers out of the tree
mkdir -p /tmp/v188
mv -f apps/laqta/_b87*.py apps/laqta/_b87diff.sh /tmp/v188/ 2>/dev/null || true

git add -A apps/laqta/app.9c811497.js apps/laqta/app.5bccea3d.js apps/laqta/index.html apps/laqta/sw.js
git commit -q -m "search: nearest-results fallback ladder (strip filler, then drop one word) + label, v188"
echo "COMMIT1 $(git rev-parse HEAD)"

cp /tmp/b87/tools/verify_prices.py tools/verify_prices.py
git add tools/verify_prices.py
git commit -q -m "pipeline: JSON-LD offer reader for 35 stores, read outcome kinds ok/blocked/failed/rejected/gone (batch87)"
echo "COMMIT2 $(git rev-parse HEAD)"

U="https://x-access-token:$(cat /tmp/pat.txt)@github.com/mostafaheshameg/mostafaheshameg.github.io.git"
git fetch -q "$U" main
git rebase -q FETCH_HEAD
git -c core.hooksPath=.githooks push "$U" HEAD:main
echo "PUSHED $(git rev-parse HEAD)"
md5sum tools/verify_prices.py apps/laqta/app.9c811497.js apps/laqta/index.html

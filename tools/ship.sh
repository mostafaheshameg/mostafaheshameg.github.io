#!/bin/sh
# The only path that pushes. It runs the gate on the tree publish.sh stamped and refuses to work
# on any other tree, so a push cannot happen without the six screens being rendered first.
set -e
cd "$(dirname "$0")/.."
[ -f .lq-stamp ] || { echo "ABORT: no stamp — run tools/publish.sh first"; exit 1; }
STAMP=$(head -1 .lq-stamp)
WHEN=$(sed -n 2p .lq-stamp)
git add -A >/dev/null 2>&1 || true
CUR=$(git write-tree)
if [ "$CUR" != "$STAMP" ]; then
  echo "ABORT: the tree changed after the stamp ($STAMP -> $CUR) — publish again"
  exit 1
fi
echo "ship: gate on the stamped tree $STAMP (built $WHEN)"
node tools/gate.mjs || { echo "ABORT: the gate failed — not pushing"; exit 1; }
TAG=$(grep -o '2026[0-9]\{6\}e[0-9]\{4\}' apps/laqta/index.html | head -1)
git -c user.name="Mostafa" -c user.email="mostafaheshameg@users.noreply.github.com" \
    commit -q -m "laqta publish $TAG: gated round"
PAT=$(cat /tmp/pat.txt)
git fetch -q origin
git rebase -q origin/main
git push -q "https://x-access-token:$PAT@github.com/mostafaheshameg/mostafaheshameg.github.io.git" HEAD:main
echo "PUSHED $(git rev-parse --short HEAD) tag $TAG"

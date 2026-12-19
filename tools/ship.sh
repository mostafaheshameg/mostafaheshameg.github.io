#!/bin/sh
# The only path that pushes. Two targets:
#   main  — the whole repo, site at the root (what Pages serves today)
#   pages — a site-only branch at its root (~272 MB instead of 476), which Pages can serve once
#           the source is switched. Rolling back is then a setting change, not a commit: main
#           keeps a complete, working site at its root the whole time.
# Either way the gate runs on the exact tree that will be uploaded, and publish.sh must have
# stamped the tree first.
set -e
cd "$(dirname "$0")/.."
TARGET=$(cat .lq-target 2>/dev/null || echo main)
[ -f .lq-stamp ] || { echo "ABORT: no stamp — run tools/publish.sh first"; exit 1; }
STAMP=$(head -1 .lq-stamp)
WHEN=$(sed -n 2p .lq-stamp)
git add -A >/dev/null 2>&1 || true
CUR=$(git write-tree)
if [ "$CUR" != "$STAMP" ]; then
  echo "ABORT: the tree changed after the stamp ($STAMP -> $CUR) — publish again"
  exit 1
fi
# Main 07:57 19/12: GitHub refuses a push that carries a file over 100 MB, and it refuses it at
# the end — after the whole round has been built and stamped. A generated artefact that ran away
# (new-cards.json at 128 MB) cost a full cycle and a rejected data push. Look at the tree that
# will be pushed, before anything is pushed.
BIG=$(git ls-tree -r --long "$STAMP" | awk '$4 > 104857600 {print $4, $5}' | head -5)
if [ -n "$BIG" ]; then
  echo "ABORT: a file in this tree is over 100 MB — GitHub will refuse the push:"
  echo "$BIG"
  exit 1
fi
TAG=$(grep -o '2026[0-9]\{4\}e[0-9]\{4\}' apps/laqta/index.html | head -1)
PAT=$(cat /tmp/pat.txt)
REMOTE="https://x-access-token:$PAT@github.com/mostafaheshameg/mostafaheshameg.github.io.git"

if [ "$TARGET" = "pages" ]; then
  WT=/tmp/lq-pages
  git worktree remove --force "$WT" >/dev/null 2>&1 || true
  rm -rf "$WT"
  git worktree add -f "$WT" pages >/dev/null
  # the site, without the build inputs the app never fetches: chunk sources, discount shards,
  # the store JSON the catalogue check reads, the index dumps and the slot list
  # --exclude '.git' covers both the directory here and the file a worktree keeps: deleting that
  # file broke the worktree and the cleanup that follows
  rsync -a --delete --exclude '.git' --exclude 'tools/' --exclude 'docs/' \
    --exclude 'apps/laqta/dsc/' --exclude 'apps/laqta/chunks/c-*.json.br' \
    --exclude 'apps/laqta/chunks/match-*.json' --exclude 'apps/laqta/chunks/rows-*.json' \
    --exclude 'apps/laqta/chunks/mp/slots.txt' --exclude 'apps/laqta/store/*.json' \
    ./ "$WT"/
  SITE_MB=$(find "$WT" -type f -printf '%s\n' | awk '{s+=$1} END {printf "%.0f", s/1048576}')
  echo "ship: gate on the pages tree ($SITE_MB MB, built $WHEN)"
  GATE_ROOT="$WT" node tools/gate.mjs || { echo "ABORT: the gate failed — not pushing"; exit 1; }
  # store-link gate (own call, ~65 s): node tools/gate_links.mjs && head -1 .lq-stamp > /tmp/lq-links-ok
if [ "$(cat /tmp/lq-links-ok 2>/dev/null)" != "$STAMP" ]; then
  node tools/gate_links.mjs || { echo "ABORT: store-link gate failed — not pushing"; exit 1; }
fi
if [ "$1" = "--dry" ]; then echo "DRY: would commit and push $SITE_MB MB to pages"; rm -rf "$WT"; git worktree prune; exit 0; fi
  ( cd "$WT" && git add -A >/dev/null && \
    git -c user.name="Mostafa" -c user.email="mostafaheshameg@users.noreply.github.com" \
        commit -q -m "site $TAG" && \
    git push -q "$REMOTE" HEAD:pages )
  rm -rf "$WT"; git worktree prune
  echo "PUSHED to pages · tag $TAG · $SITE_MB MB"
  exit 0
fi

# a gate that already ran on this exact stamp does not run twice: the round is the same tree,
# and the shell kills a call at 120s while one gate pass plus a push is about that long
if [ -n "$LQ_GATE_DONE" ] && [ "$LQ_GATE_DONE" = "$STAMP" ]; then
  echo "ship: gate already passed on this exact tree ($STAMP)"
else
  echo "ship: gate on the stamped tree $STAMP (built $WHEN)"
  # Main 06:14 19/12: every shard must decode and add up before anything else looks at the tree.
  node tools/gate_shards.mjs || { echo "ABORT: shard gate failed — not pushing"; exit 1; }
  node tools/gate.mjs || { echo "ABORT: the gate failed — not pushing"; exit 1; }
fi
# failure/rollback + data-version gate (its own call, ~65 s): run `node tools/gate_fail.mjs && head -1 .lq-stamp > /tmp/lq-fail-ok`
if [ "$(cat /tmp/lq-fail-ok 2>/dev/null)" = "$STAMP" ]; then
  echo "ship: failure-path gate already passed on this tree"
else
  echo "ship: failure-path gate"
  node tools/gate_fail.mjs || { echo "ABORT: failure-path / data-version gate failed — not pushing"; exit 1; }
fi
if [ "$1" = "--dry" ]; then echo "DRY: would push to main"; exit 0; fi
git -c user.name="Mostafa" -c user.email="mostafaheshameg@users.noreply.github.com" \
    commit -q -m "laqta publish $TAG: gated round"
git fetch -q origin
git rebase -q origin/main
git push -q "$REMOTE" HEAD:main
echo "PUSHED $(git rev-parse --short HEAD) tag $TAG"

# /apps/laqta/beta/ — staging for laqta bundles

Every new bundle runs here before it reaches the live page. Nothing on the live
page changes until the studio says it is good.

## How to try a candidate

1. Copy the candidate bundle to `apps/laqta/beta/app.beta.js`.
2. Update `bundle.json` with the candidate's original filename, its md5 and the
   time it landed. The banner on the page reads this file, so the studio's
   screenshots always carry the exact version they were looking at.
3. Commit both files. The page is then live at
   https://mostafaheshameg.github.io/apps/laqta/beta/

## How it reads data

The page forces `?src=/apps/laqta/chunks`, so beta reads the **live** data directory.
Use an absolute path, never `../chunks`: the bundle joins some paths against the
page origin, and a relative value silently loses the leading directories. A
bundle bug (a search that collapses, an empty first screen) shows up here
without touching live data. To preview data instead, open the page with a
different `src`, for example `?src=../beta-chunks` after copying a candidate
data directory there.

## What is deliberately different from the live page

- No ads script: no Adsterra impressions from a staging page.
- `noindex,nofollow`, and the canonical URL points at the beta page.
- Its own `sw.js`, which caches nothing, so the live service worker cannot serve
  beta from cache.
- A banner at the top naming the bundle and the data timestamp.

The live `index.html` is never edited for a beta test.

## 2026-12-10: the new design (redesign merge)

`index.html` is now the new design (header + cat pills + card grid + product
panel + bottom bar), reading the **live** catalogue through `../chunks/manifest.json`
and a small `feed.json` built from the real chunks (top offers per category,
1,341 items). `tryon.html` is the new «نسّق لي طقم» screen, opened inside the app
from the banner on the home screen.

The old staging page for candidate bundles is still here as `bundletest.html`
(same `?src=` behaviour, same bundle banner). Use it to preview a bundle; use
`index.html` to preview the design.

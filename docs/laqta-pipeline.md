# Laqta pipeline — reference for the next agent

Last updated: 2026-12-08 12:45 EET (by the agent that ran the 08:00–13:40 shift).

## Where things live

- App: https://mostafaheshameg.github.io/apps/laqta/ — repo `mostafaheshameg/mostafaheshameg.github.io`, everything under `apps/laqta/`.
- The builder/studio owns `apps/laqta/index.html` and `apps/laqta/sw.js`. **Never edit or push those two files.** Cache bumps and UI go through the main agent to the studio.
- The token in the agent sandbox lacks the `workflow` scope, so `.github/workflows/*` cannot be pushed. Everything else can.
- Live numbers are read from `apps/laqta/chunks/manifest.json` on Pages, never from a local build: currently 53,878 rows / 28,092 marked offers (pct>0) / 139 comparison groups.

## tools/ files and what each one does

- **`verify_prices.py`** — the scheduled re-verifier. Workflow `laqta verify prices` (`.github/workflows/laqta-deals.yml`, `cron */25`, job `timeout-minutes: 20`, concurrency group `laqta-verify`, `cancel-in-progress: false`).
  - Reads a rotating slice of product pages, rewrites **only** the rows whose price really changed, then rebuilds: `chunks/<c>.json`, `dsc/<store>-<n>.json`, `idx.json`, the manifest counts, `grp/*.json` member prices, `gidx.json`, and — when a price moved — the search index via `tools/build_search.js`.
  - Rules baked in: a failed read changes nothing; a removal needs two separate runs to agree (404 twice); `pct` is always recomputed from the two real prices; a marketplace page is read offer by offer.
  - Env knobs: `LAQTA_BUDGET` (rows per round, default 380), `LAQTA_MIN_GAP` (seconds between one worker's own requests, default 2.5), `LAQTA_DEADLINE_MIN` (default 14; the job dies at 20), `LAQTA_FRESH_H` (a row read inside this window is not queued again, default 6 h), `LAQTA_WORKERS` (default 6), `LAQTA_JUMIA_PAUSE_UNTIL`, `LAQTA_CACHE` (per-attempt result cache, default `/tmp/laqta_verify_cache.json`), `LAQTA_JOB_BUDGET_MIN` (default 20, must match the workflow's `timeout-minutes`), `LAQTA_RETRY_MIN_LEFT` (default 5; see the retry note below).
  - State in `apps/laqta/verify_state.json`: per-store rotation counters, `_read` (id → last usable read, pruned to ~7 h), `_oos` (404 counter per id). It is committed by the workflow.
  - The workflow retries once: on a rejected push it does `git reset --hard origin/main` and re-runs the script. Each attempt picks its own reading clock (`plan_clock()`): the `/tmp` cache keeps the job's start as `job_t0`, and a retry that still has more than `LAQTA_RETRY_MIN_LEFT` (5) minutes of the 20-minute job left gets a fresh `t0` and reads again, with the deadline capped so two minutes remain to commit, rebuild the index and push. A later retry keeps the first clock and only re-applies the cached reads. Without this, a retry after a first attempt that ran to the 14-minute deadline would push cached results and read nothing: that is what happened on run 48042291314, whose attempt 2 logged `workers 1` and only amazon's 136 cached rows. Do not push your own commits to `main` while a run is in flight — that is what makes the push get rejected (this cost two whole rounds on 2026-12-08).
- **`build_search.js`** — builds the search index from the dsc shards. Writes `match-<tag>.json` (word → delta-encoded `row*3+pos`; pos 0 first title word, 1 other title word, 2 category name only) and `rows-<tag>.json` (`{s:[stores], c:[catIds], r:[[pct,storeIdx,catIdx,price]], i:[ids]}`), then stamps `counts.search` (merging, never replacing other keys) and keeps the current + previous pair so an old name never 404s. Needs `LAQTA_UP=<chunks dir>` and `LAQTA_DSC=<dsc dir>`. Tag = digits of `manifest.updated` plus `$REV`.
- **`search_core.js`** — exact copies of the studio's `norm` / `SYN` / `LEX` / `refSearch` / `idxSearch`, so the index can be tested against the shard path. Used by `build_search.js` and the tests.
- **`test_search.js`** — compares `refSearch` (shard path) against `idxSearch` (index path) for the words you pass; needs `/tmp/lex_live.json` (fetched from `apps/laqta/ar/lex.json`). Acceptance used so far: same count and same top-3 for every word.
- `emoji-audit.mjs`, `icon-audit.mjs`, `ui-gate.mjs` — builder-side helpers, not part of the price pipeline.

## How the index rebuild is triggered

1. `verify_prices.py` finishes the fetch phase with `changes` and/or `removals`.
2. It rewrites the shards, the manifest and `idx.json`, then sets `counts.search.pool` (every `dsc` shard file, plus the plain chunks of a store that has no discount shard — exactly the list the app would enumerate itself).
3. Only if something actually changed, it runs `node tools/build_search.js --write` with `LAQTA_UP` / `LAQTA_DSC`. That writes a **new** pair of index files (new tag) and merges `counts.search = {match, rows, n, pool}`.
4. One commit carries prices, shards, manifest, index and pool together, so the app can never see a half state. If `node` fails, the prices still commit and the log prints `index rebuild failed` plus `bump_request.index_rebuilt=false` — check for it.

## Manifest keys the app reads (do not rename or drop)

- `chunks[]` — `{c, i, f, n}` shard list; `total`; `updated` (`...+02:00`, shown in the app).
- `counts.cat`, `counts.store`, `counts.catDisc`, `counts.catStore`, `counts.catStoreDisc`, `counts.storeChunks`, `counts.plain`, `counts.plainStore`, `counts.bandAll`, `counts.bandStore`, `counts.withGroup`.
- `counts.storeDiscShards` — store → shard ids (no `.json`); `counts.storeDiscTotal` — store → offer count.
- `counts.search` — `{match, rows, n, pool}`: `match`/`rows` are file names in `chunks/`, `n` is the index row count (28,092 today), `pool` is the list of shard files the app loads instead of enumerating. Added 2026-12-08 (commit `8223f2e7a6`) to switch v57's fast search on. Any new key must be additive.
- `cats[]`, `stores[]`, `oos[]`, `first`, `size`.

## Queue and parallelism

- Work unit today: **one worker per store** (`LAQTA_WORKERS`, default 6). Each worker keeps its own `LAQTA_MIN_GAP` between its own requests, its own 12 s fetch timeout, its own circuit breaker (8 failed or unreadable reads in a row → that store is skipped for the rest of the round) and its own deadline check. Results merge into one commit, so a dead store costs only its own time.
- Measured on 2026-12-08 on the same 24-row batch (4 rows × 6 stores, real pages): serial 77.2 s → 6 workers 15.9 s (×4.9), identical results.
- Main asked for the next step: work unit becomes **(store + category)**, with a per-store concurrency cap (2–3 in flight per store), a global cap across stores, and automatic slowdown when a store starts answering 429. Not implemented yet.

## Stores: paused, unreadable, exhausted

- **jumia** — paused by the owner until 2026-12-08 14:15 Cairo (12:15 UTC), then 1 request per 2–3 s; a 403 means leave it until the next day. `LAQTA_JUMIA_PAUSE_UNTIL` in `verify_prices.py`.
- **noon** — off until 2026-12-09 (a single 403 means stop). From GitHub runner IPs it fails 32/32, so it is out of the runner queue and refreshed from the cloud browser instead.
- **ikea** — 29/29 pages come back without a readable price from the runner IPs; out of the runner queue.
- **2b, elaraby** — not to be touched for now (owner's order while the app load time is being fixed).
- **amazon** — do not crawl from the runner; handled separately from the sandbox/browser.
- **cairosales, btech** — exhausted: nothing more to harvest, only re-verify.
- **dream2000** — starts answering **429** after ~20 fast page reads from one IP; keep ≥2.5 s and back off on 429.
- Stores the runner can actually read: `cairosales, btech, rayashop, dream2000, amazon, hyperone` (`DIRECT` in `verify_prices.py`).

## Open items

1. **Availability (out-of-stock) reader per store.** The owner's complaint: sold-out products still show as available. Do not remove the row — keep it with the last known price plus an availability flag, and report available vs out-of-stock separately. Signals found so far (verified on live pages):
   - rayashop, btech: JSON-LD `"availability":"https://schema.org/InStock"` (OutOfStock for sold out) — first occurrence is the product.
   - cairosales: `<span class="availability">` wrapping `available-now` (in) or `out-of-stock` (out).
   - amazon: `#availability` → `span.primary-availability-message` text («متوفر» / «غير متوفر»), plus `id="outOfStock"`; «تبقى N فقط» means in stock.
   - dream2000: badge `x-badges-content='نفد المخزون'` on sold-out products; the theme's i18n dictionary also contains «نفدت الكمية» on every page, which is why a naive text search is useless.
   - hyperone: Nuxt array holds `"stock": N` — N>0 in, 0 out.
   - Warning: a naive text probe over 120 pages flagged 93 as sold out (78%). Every one of those was template text. Never report an OOS rate without a per-store reader and a sanity check.
   - First real sample, 2026-12-08, 24 offers per store: rayashop 24 in / 0 out, btech 24/0, hyperone 24/0 (via `"stock"`), amazon 22 in / 2 unknown, cairosales 24 unknown (its pages did not carry the `class="availability"` wrapper my selector expected), dream2000 429 after the first request from the sandbox IP (needs a longer gap and backoff). **0 sold out in 94 readable pages** — plausible but not conclusive: the sample never reached jumia, noon, ikea, 2b or elaraby, which are exactly the stores that cannot be read from the runner.
2. **Daily price archive** on a separate branch (`snap`), not on the Pages branch: one gzipped file per day (`[date, id, store, p, o, pct]`), 120-day rolling window (~40–50 MB). Feasible from the runner without touching the workflow: `git worktree add` on the `snap` branch from inside `verify_prices.py`, write, prune, commit, push; a failure there must never block the price commit.
3. **`counts.search.quick`** — same shape as `match`, only the most typed words, generated on every rebuild; the app loads it first and upgrades to the full `match` in the background. Do not shard `match` by first letter: «الشاشة» would land in the «ا» shard while a search for «شاشة» would never find it.
   Measured on the 2026-12-08 data (29,210 words, full `match` = 1.66 MB raw / 618 KB gz / 529 KB br), selection by document frequency (how many offers contain the word in title or category), ties broken by the shorter word:

   | words kept | raw | gz | br | postings covered |
   |---|---|---|---|---|
   | 200 | 465 KB | 132 KB | 115 KB | 172k of 333k |
   | 500 | 640 KB | 197 KB | 172 KB | 225k |
   | 1,000 | 777 KB | 251 KB | 229 KB | 263k |
   | 3,000 | 1.00 MB | 344 KB | 302 KB | 315k |
   | 5,000 | 1.11 MB | 391 KB | 344 KB | 333k |

   So the 150–200 KB target is ~500 words, not 3,000–5,000; 3,000 words costs ~344 KB gz. The top words are the expensive ones (longest posting lists), which is why the curve flattens.

   **The trap that makes a naive subset wrong:** `idxSearch` expands the query through `LEX` (synonyms) and silently drops an expansion whose word is missing from the map. Example measured today: query «غساله» returns 445 rows on the full index and 420 on a 3,000-word subset, because «غساله» is in the subset but its LEX target «غسالات» is not — the count is just smaller, with no error. Any `quick` build must therefore (a) close the selection under `LEX` (pull in every target of every chosen word, transitively), and (b) the app must fall back to the full `match` when a query word or one of its expansions is absent, instead of rendering a partial count.
   A working builder exists in the agent sandbox but is **not pushed**: it selects the top N by document frequency and closes under LEX (`LAQTA_QUICK_WORDS`, `LAQTA_QUICK_BYTES`, `LAQTA_LEX`), but the closure was still under test when the shift ended — «غسالات» was still missing from the output. Finish that and re-run the 12-word comparison against the full index before stamping `counts.search.quick`.
4. Refresh `bump_request.json` semantics: it is diagnostics only; the app needs no cache bump for prices.
5. `counts.search` was stamped on 2026-12-08 with the 11:03 index; the index prices can lag the cards until the first rebuild that changes a price.

## What is next (state at 2026-12-08 12:55 EET, end of the shift)

1. **`counts.search.quick` — on hold, do not push.** The owner's rule: no push until the 12-word comparison matches the full index exactly, synonyms included, and if the file ends up above 250 KB it should not be built at all. Measured today: 500 words = 197 KB gz, 3,000 words = 344 KB gz, so a 250 KB ceiling means roughly 700-800 words. A builder that selects by document frequency and closes the selection under LEX exists only in the agent sandbox (not in the repo, nothing stamped). The closure was still wrong at hand-off («غسالات», the LEX target of «غساله», was missing), which is exactly the silent-short-count bug the owner refuses to ship.
2. **Availability coverage — incomplete, do not quote a rate.** On 2026-12-08, 24 offers per store: rayashop 24 in / 0 out, btech 24/0, hyperone 24/0 (via `"stock"`), cairosales 24/0 (via `<meta property="product:availability" content="instock">`), amazon 19 in / 5 unknown, dream2000 **unreadable** (429 on the first request from the sandbox IP — needs a longer gap and exponential backoff). Stores with **no coverage at all**: jumia (paused), noon, ikea, 2b, elaraby — none of them can be read from a GitHub runner IP. Until those five are covered (cloud browser, or a slower schedule), the honest statement is "no rate yet", never "zero sold out". Also unmeasured: whether the app hides a row whose `v` is older than 6 h.
3. **The automatic round has not run since 12:32 EET on 2026-12-08.** The parallel version (`LAQTA_WORKERS`, one worker per store, `counts.search.pool` rebuilt with the shards) is on `main` but no scheduled run has exercised it yet — the last completed run was the manual dispatch 48038150168, which was cancelled/blocked by a push race. The next scheduled run of workflow 444085111 is the first real test.
4. **Per (store + category) workers** — the owner's next step for speed: work unit = store + category, a per-store concurrency cap of 2-3 in flight, a global cap, and automatic slowdown when a store answers 429. Designed, not implemented. Keep the measured baseline for the comparison: 24 rows × 6 stores serial 77.2 s vs 6 store-workers 15.9 s.
5. **Daily price archive on a separate `snap` branch** (not the Pages branch): one gzipped file per day with `[date, id, store, p, o, pct]`, 120-day rolling window (~40-50 MB). Feasible inside `verify_prices.py` with `git worktree` + a push to `snap`; a failure there must never block the price commit. Not implemented. The owner wants to know when 7 days exist; no verdict is to be computed before 30.
6. **Standing rule from the owner (2026-12-08 12:48):** only data goes to `main` without asking. Any change to search code, the index builder, or the manifest shape waits for his explicit approval. Never show a smaller count than the full index.

## First thing the next agent does: prove the automatic round works

The parallel version is proven end to end: run **48042291314** (2026-12-08 12:41 to 12:56 EET) completed and pushed commit `670e0e31` on attempt 2, rebuilding the index and stamping `counts.search` in the same commit. Do this before anything else, in order:

1. `GET /repos/mostafaheshameg/mostafaheshameg.github.io/actions/workflows/444085111/runs?per_page=5` and note the newest `created_at`, `status`, `conclusion`, `head_sha`. If the newest run is older than 13:00 EET on 2026-12-08, the schedule has not fired yet (GitHub delays `cron */25` a lot; gaps of 80+ minutes have been seen). Do not dispatch a run of your own while the queue is empty — a dispatch plus a scheduled run compete for the same concurrency group `laqta-verify`.
2. When a run exists, download its log: `GET .../actions/runs/<id>/logs` (a zip; if the request comes back without a body the run is still in progress). Inside, read `verify/4_Re-verify prices and commit.txt`.
3. Look for these lines, in this order:
   - `jobs N {store: count}` — the queue.
   - `units U workers W elapsed Xs` — the parallel phase actually ran (this line only exists in the per-store/per-category version; `workers 6 elapsed Xs` means the older per-store code).
   - the per-store JSON: `checked / same / changed / no_price / failed / ratelimited`.
   - `deadline reached, stopping early` — the round ran out of `LAQTA_DEADLINE_MIN`.
   - `index rebuild rc=0 ... written <tag>` — only printed when a price actually changed.
   - `applied changes N removed M loaded L total T` — the invariant is `L - M == T`; see the removal check below.
   - `pushed on attempt 1|2` (good) or `push rejected twice - stopping` (bad: someone else pushed during the run).
4. If it pushed, confirm on Pages: `chunks/manifest.json` `updated` moved, `total` is sane (59,453 at 2026-12-08 12:55 EET; take the current number from the manifest, another agent may have added rows), and the `counts.search` names (`match`, `rows`, `pool`) all answer 200.
5. If the run was `cancelled` at ~20 minutes, the job timeout fired: lower `LAQTA_BUDGET` or raise nothing and check which store burned the time.
6. Never push to `main` while a run is in flight. A rejected push costs the whole round; this happened twice on 2026-12-08.

## Availability badge policy (owner's decision, 2026-12-08)

- A «نفد» badge may appear **only** for stores whose pages we actually read: rayashop, btech, hyperone, cairosales, and amazon when its availability block is readable.
- For every unreadable store (jumia, noon, ikea, 2b, elaraby, dream2000) there is **no badge at all** — not «نفد» and not «متاح». Defaulting to «available» is a claim we cannot support.
- Do not try to defeat GitHub's IP blocks to widen coverage. A truthful badge on four or five stores beats a lying badge on ten.
- The row is never removed for being out of stock: it keeps its last known price plus the availability flag, and the owner gets the two numbers separately (available vs sold out). Never change the app's headline count on your own.

## Per (store + category) workers — implemented, measured, NOT pushed

The code exists in the agent sandbox (work unit = store + category, per-store semaphore of 2, global cap of 8, per-store gap that doubles on 429 and halves on success). Measured on 2026-12-08:

| batch | per-store workers | per (store+category) workers |
|---|---|---|
| 20 rows, 5 stores, 4 rows each | 18.3 s | 17.4 s |
| 24 rows, 6 stores | 15.9 s | 56.5 s (dream2000 answered 429 to all 4 rows, and the backoff sleeps dominated the round) |

So at this sample size the finer unit buys nothing: the 2.5 s per-worker gap dominates, and the 429 handling costs more than it saves. It should only be adopted after a measurement on a real 380-row round where one store's queue is long and spread across categories (amazon 305 rows is the case that motivated it), and with the per-store rate cap kept at 2. If it does not clearly win there, keep one worker per store.

## How to tell whether the last round worked

- List runs: `GET /repos/<owner>/<repo>/actions/workflows/444085111/runs` (workflow id 444085111). Look at `status`, `conclusion`, `head_sha`.
- Read a run: `GET .../actions/runs/<id>/logs` (a zip). Inside, `verify/4_Re-verify prices and commit.txt` holds everything that matters:
  - `jobs N {store: count}` — the queue for the round.
  - `workers 6 elapsed Xs` — the parallel phase.
  - `{...}` per-store `checked / same / changed / no_price / failed`.
  - `index rebuild rc=0 ... written <tag>` — the index rebuild worked.
  - `applied changes N removed M loaded L total T` (invariant `L - M == T`), then `pushed on attempt 1|2` or `push rejected twice - stopping`.
  - `deadline reached, stopping early` means the round ran out of time: check `LAQTA_BUDGET` and whether a store is burning the budget.
- `cancelled` at ~20 minutes means the job timeout fired; `failure` with `push rejected twice` means the remote kept moving under it.

## Check that a round removed nothing it should not have

A round that only moves prices must leave the row count exactly where it was. Two checks, both cheap:

1. **In the round's own log** (`verify/4_Re-verify prices and commit.txt`), the last line is
   `applied changes N removed M loaded L total T`. The invariant is **`L - M == T`**. If the line
   ends with `(loaded - removed must equal total)`, the script itself dropped or duplicated a row:
   stop and read the chunk-writing part before the next push.
2. **On the commit**, compare the manifest total before and after:
   `git show <sha>:apps/laqta/chunks/manifest.json | jq .counts.total` and the same for `<sha>^`.
   If the round logged `removed 0` and no other agent pushed in that window, the two numbers must be
   **equal**. If they differ, the difference must come from rows another agent added (new ids only,
   e.g. shorouk and unionaire on 2026-12-08) — the after-total must never be *smaller*. A smaller
   after-total with `removed 0` in the log means a chunk file was rewritten with rows missing:
   restore from the parent commit and investigate before anything else.

Removals are gated: a row leaves only when two separate rounds answer 404 for it
(`gone_candidate`, then `gone` on the next round), so one flaky page can never delete a row.

## Deploy notes

- Push with the GitHub Git Data / Contents API using the repo-scoped token (`/tmp/gh_tok` in the agent sandbox). `git push --force` is forbidden.
- Pages builds the commit; confirm the live manifest before reporting numbers.
- Never mention commission or affiliate earnings to the owner, and never ask him to report anything.

## 2026-12-08 13:55 — batch 1: round time budget + Amazon as a reader only

**Why.** Two scheduled rounds (08:10, 09:36) were killed by the 20-minute job timeout and lost everything. `reading_deadline` allowed reading until `job_t0 + 18 min` with a 4-minute index timeout behind it, and a rejected push re-ran the whole script (fresh clock, reading again).

**`tools/verify_prices.py` now:**
- Reading stops at `min(t0 + LAQTA_DEADLINE_MIN (12), job_t0 + (20 - LAQTA_SAFETY_MIN (4)))` = 16 minutes after the job started at the latest.
- A retry (push rejected, workflow resets and re-runs) **never reads again**: `plan_clock` sets `cache['no_read']`, the queue is emptied, and the cached reads are re-applied. It only writes and pushes.
- The index rebuild has `LAQTA_INDEX_TIMEOUT` (120 s) instead of 240 s and is **deferred** when less than `LAQTA_INDEX_MIN_LEFT` (150 s) is left. A deferral sets `verify_state._index_pending`, and the next round rebuilds the index even if no price moved, so search can never sit on stale prices.
- Measured on the real catalogue: `node tools/build_search.js --write` takes ~4 s (33,665 rows), so the index is not what eats the round; the reading window was.

**Amazon is a reader only.** `apps/laqta/tools/amazon_trickle.py` no longer writes chunks, the manifest or `sw.js`. It writes `apps/laqta/amz_deltas.json` (`{at, prices:{id:{p,o}}, oos:[ids]}`) and `apps/laqta/amz_state.json` (`{seen:{id:iso}, oos:{id:{n,last}}}`). `verify_prices.py` applies the prices at the start of its next round and is the only writer of the catalogue, so chunks, dsc shards, manifest counts and the search index always move in one commit. It also means Amazon price changes now reach the dsc shards and `counts.search`, which the old trickle never updated.
- The trickle used to bump `sw.js` (builder-owned) and rewrite the manifest with only part of the counts; both are gone.
- The trickle advances its queue with `amz_state.seen` because a row's own `v` is now stamped by `verify_prices.py`, not by the trickle.

**Amazon workflow.** The commit step rebases on `origin/main` and retries the push up to 4 times (20 s apart). Before this, all five runs on 2026-12-08 failed at that step in about one second, after 18 minutes of successful reading.

**Files in this batch:** `tools/verify_prices.py`, `apps/laqta/tools/amazon_trickle.py`, `apps/laqta/amz_deltas.json` (new, empty), `apps/laqta/amz_state.json` (new, empty), `.github/workflows/laqta-amazon.yml`, `.github/workflows/laqta-deals.yml` (adds `amz_deltas.json` to the commit paths). The two workflow files need a token with the `workflow` scope.

## 2026-12-08 14:00 — batch 2: availability («نفد»)

`read_avail(store, body, url)` in `tools/verify_prices.py` returns True / False / None per page, using one structured signal per store (nothing is inferred from page text):

| store | signal |
| --- | --- |
| rayashop, btech | JSON-LD `offers.availability` (`InStock` / `OutOfStock`); the first occurrence on the page is the product |
| cairosales | `<meta property="product:availability" content="instock\|outofstock">` |
| hyperone | Nuxt `__NUXT_DATA__`: the product object's `stock` index resolved through the array, `> 0` means in stock |
| amazon | the `id="availability"` block text («تبقى N فقط» / «غير متوفر»), then `id="outOfStock"`, then the add-to-cart button |

Rules baked in:
- A row is **never deleted** for being out of stock. It keeps its last known price and gets `av: 0`; `av: 1` when the page says it is buyable. The app's `isOOS()` already reads `d.av` and draws the «نفد» badge with «آخر سعر معروف».
- `manifest.oos` is rebuilt in the same commit: up to 400 rows `{id, t, p, o, s, c, img, u, v}` for every row with `av: 0`, so a product page still opens when its row is not in a loaded shard.
- A page that does not say anything (None) changes nothing. Availability is read even when the price could not be read, so a sold-out page with no price still gets flagged.
- **Sanity guard:** if one store reports more than 30% of the pages read in a round as out of stock (and at least 8 pages were read), that store's availability writes are dropped for the round and the log says `availability sanity guard: refusing writes for [...]`. This is the protection against a reader that starts matching template text, the mistake that once called 93 of 120 pages sold out.
- Amazon rows are marked out of stock only after **two separate trickle runs** agreed (`amz_state.json` `oos[id].n >= 2`); a successful price read clears the flag.
- Availability writes count as a change: they are committed and can trigger the index rebuild, so nothing has to wait for a price to move.

Verified live on 2026-12-08: one real page per store returns True; the same page with its own marker switched to the out-of-stock form returns False for all five stores. A genuine out-of-stock page has not been observed yet (8 random Amazon pages and 3 per store were all in stock), so the negative branch is proven on the signal, not yet on a live sold-out product.

Still open: readers for jumia, dream2000, shorouk and unionaire (dream2000 needs the `x-badges-content='نفد المخزون'` badge, jumia is blocked from the sandbox IP).

## 2026-12-08 14:05 — batch 3: the daily price archive (snap branch)

`snap_write(rows)` in `tools/verify_prices.py` keeps the archive on a separate branch so it never touches the Pages branch or its build.

- One file per day: `snap/YYYY-MM-DD.json.gz`, contents `[[date, id, store, p, o, pct], ...]` for every row with a real discount. A round that changes something rewrites that day's file, so it always holds the last price seen that day.
- 120-day window: files older than the cutoff are dropped in the same commit.
- Built with plumbing (`hash-object`, an isolated `GIT_INDEX_FILE`, `write-tree`, `commit-tree`) and pushed straight to `refs/heads/snap`. No worktree, no checkout, no second remote, nothing that can disturb the Pages tree. `git worktree add --orphan` was rejected because it needs git >= 2.42.
- The gzip is written with `mtime=0`, so identical prices produce identical bytes and a round with no new data adds no commit.
- It runs after the catalogue rebuild and before the workflow commits, and every failure is caught and printed: `snapshot failed (prices are still committed)`. The price commit is never held up by the archive.
- No workflow change is needed, so this batch can be pushed with the ordinary contents scope.

Verified on 2026-12-08 against a local bare repository: the orphan branch was created on the first call, the file landed as `snap/2026-12-08.json.gz` and decompressed to the expected rows, and later calls added commits with the day's file replaced.

### Availability readers added 2026-12-08 14:05
- `shorouk` uses the same JSON-LD `offers.availability` reader as rayashop/btech. Verified live: a real book page returns in stock.
- `dream2000` reads the theme badge `x-badges-content='نفد المخزون'` for out of stock, and JSON-LD `availability` for in stock. **Not verified from the sandbox**: dream2000 answers 429 to the sandbox IP after a couple of requests, so the first live rounds are the real test. Watch the log line `availability N rows changed {... 'dream2000': 'x/y oos'}` and the `oos` count per store in the manifest; if `x` stays 0 while the store has sold-out products, the badge selector is wrong.
- `unionaire` reads `class="stock out-of-stock"` / `class="stock in-stock"`. The store's own API lists 21 of 50 items out of stock, so there is plenty to compare against. Not in `DIRECT` yet, so its rows are not read by the round; the reader is there for when they are.
- `jumia` has **no** reader: it answers 403 to the sandbox and is paused for the runner, so it gets no availability marker at all. That is deliberate: no marker for a store we cannot read.

## 2026-12-08 14:20 — batch 5: freshness policy (stale offers)

Owner's rule: normal up to 7 days since the last confirmed price, marked from day 8, and gone from the offer lists and the search index after 14 days. **A row is never deleted**: it stays in the chunk, so a product link still opens.

- `row_age_days(r)` reads `r.v`. A row with **no** timestamp counts as 8 days old (stale from day one, still listed) — today that is 29 discounted rows: 20 amazon, 9 jumia.
- `counts.stale7d` = rows at least 8 days old, `counts.stale14d` = rows past 14 days, `counts.noTs` = rows with no timestamp. The round log prints `freshness stale7d N stale14d N no_timestamp N`.
- Rows past 14 days are left out of the `dsc` shards, which also leaves them out of the search index (`build_search.js` reads only the dsc shards). They are counted as plain prices in `counts.plain`, so `total - plain` always equals the live offer count and `counts.search.n` still equals `sum(catDisc)` and `sum(storeDiscTotal)`.
- `counts.cat` and `counts.store` still count the whole catalogue, so `sum(cat) == total == sum(store)` holds.

**Parser bug fixed in the same batch.** `stamp_age_h` and the new age reader parsed only `%Y-%m-%dT%H:%M%z`, so a row stamped `2026-12-08T13:52:00Z` (the form this script writes) parsed as 1,000,000 hours old. That made the queue treat every such row as ancient, and it would have counted every one of them as having no timestamp. `parse_ts()` now accepts the ISO form with or without seconds and with `Z` or an offset.

Verified on 2026-12-08 against the real catalogue: `total 59,453 = sum(cat) = sum(store)`; `counts.search.n 33,664 = sum(catDisc) = sum(storeDiscTotal) = rows in the dsc shards`; `total - plain 33,664 = n`. A row deliberately aged to 2026-11-01 left the dsc shards (n and dsc both dropped by one) while `total` and the per-category counts stayed the same.

Still needs the studio (index.html): the «آخر تأكيد قبل N يوم» mark for the 8–14 day band, and opening a >14 day product link with that mark. The data for it is already on every row (`v`).

## The `extra` field: a second, stacked discount (2026-12-08 14:20 EET)

Some stores stack a second discount on top of the main one. Jumia prints it on the product
card as «أزياء - خصم إضافي %35- JF» (the sign comes before the number), documented on the
Defacto group as **35%**, capped at **5000 EGP**, no minimum, no code.

- `extra` — the percentage only, a whole number 1–90. Absent on every row that has no such
  badge, so nothing downstream has to tell 0 from missing.
- `extraMax` — the cap in EGP, when the source states one. Never inferred.
- `extraSrc` — the badge wording as the store printed it, at most 120 characters.

Rules:
- `extra` is **separate from `pct`** and never changes it. `pct` stays the main discount
  computed from `o` and `p`; the integrity pass recomputes it on every rebuild.
- `extra` never moves a row into another discount band, never touches `counts.pctBands`,
  `counts.catDisc` or the `dsc` shards. The app reads it per card, nothing more.
- `read_extra()` in `verify_prices.py` pulls the number out of the page text for the stores
  the round reads itself; rows that arrive from an upstream reader (jumia) carry the field
  in the row and the pipeline only validates it. Values outside 1–90 are dropped, not fixed.

## Bank and instalment offers: `ty:"bank"` (2026-12-08 14:23 EET)

A bank / instalment offer (2b, CIB, NBE, valU, Tru) is not a product: it has no price to
confirm, no discount to count and no age to mark. It lives in the same chunk files with
`ty:"bank"`, `v:0` and its own `terms`, `months`, `min` and `endsAt`.

- `v:0` is not a missing timestamp. `parse_ts` returns `None` for it, so without an explicit
  exemption every bank row would land in `counts.noTs` and `counts.stale7d` and take an
  «آخر تأكيد قبل ٨ يوم» mark. `is_bank(r)` keeps bank rows out of `noTs`, `stale7d`,
  `stale14d`, the discount bands, the `dsc` shards and the price-reading queue.
- They are counted on their own line: `counts.bank = {total, store, expiredRemoved}`. They
  still count in `total`, `counts.cat` and `counts.store` (and in `counts.plain`, since they
  carry no discount), so `total - plain = n` keeps holding.
- A bank offer whose `endsAt` has passed is removed from its chunk on the next rebuild and
  counted in `counts.bank.expiredRemoved`. The row is not kept: an ended offer is not an
  offer. Product rows have no `validTo` field in this catalogue, so nothing else is pruned.

## Discount integrity pass (2026-12-08 14:20 EET)

On every rebuild, for each row that claims a discount (numeric `o` and a truthy `pct`):

- `pct` is recomputed from `o` and `p` and corrected when it disagrees.
- A row whose `o` is not above its `p` is not a discount: `o` and `pct` are dropped, the row
  stays as a plain price. Logged as `discount integrity: fixed pct N dropped fake discounts N`.
- A guard refuses the whole pass when it wants to drop more than 2% of the claims, because a
  pass that strips thousands of discounts is a reader bug wearing a clean-up costume.
- Rows with `pct: 0` and no `o` are plain rows, not fake discounts, and are left alone.

## Badge list `of` and incoming rows from other readers (2026-12-08 14:30 EET)

**`of`** — every product row may carry the badges its card shows:
`of: [{ty, lbl, cond}]`, `ty` one of `extra | qty | spend | install | code`, `lbl` a short
badge label (≤ 40 chars), `cond` the condition line (≤ 80 chars).

- It is display data only. `of` never enters a counter, a discount band, a `dsc` shard order
  or the price queue; it travels with the row into the chunks and the shards like any other
  field, so the index can read it.
- At most 4 items per row. An unknown `ty` is dropped, not guessed at. A row with no badge
  has no `of` key at all.
- The numeric `extra` stays the machine-readable value for the stacked discount; `of` with
  `ty:"extra"` is the same fact in words for the card. Where both exist they must agree: the
  Defacto rows carry `extra: 35`, `extraMax: 5000` and
  `of: [{ty:"extra", lbl:"خصم إضافي 35%", cond:"بحد أقصى 5000 جنيه"}]`.
- `ty:"install"` is a badge on a product. A bank offer is a row of its own (`ty:"bank"`), and
  the two never double count.

**Incoming rows** — a store the runner cannot open (jumia answers 403 to the runner) is read
elsewhere and its rows arrive as `apps/laqta/incoming/*.json`. `ingest_incoming()` in
`verify_prices.py`:

- validates each row against the catalogue schema: `id` and `t` required, `c` must be one of
  the 8 categories, `s` one of the 13 stores (otherwise derived from the shop's own domain,
  never guessed), `p`/`o` parsed from text like «من 145.00 جنيه», `pct` recomputed from them,
  `extra` kept only in 1–90, `of` cleaned;
- a row whose price does not parse keeps its place with no price and no discount, rather than
  being dropped or given a zero;
- upserts by `id` into the smallest chunk of its category and consumes the file, so an old
  price inside it can never overwrite a newer one on a later round;
- the merge rides the same commit as prices, shards, manifest and index (`incoming_rows`
  triggers the index rebuild and the snapshot).

## Amazon: self-explaining runs and the unconfirmed rule (2026-12-08 14:32 EET)

**`amz_last.json`** — the trickle writes a status file on every attempt:
`{at, queued, tried, stats:{http503,…}, prices, oos, stop, first_error}`. `stats` counts every
outcome the run saw (http codes, `ok`, `oos`, `noprice`, `blocked`), `stop` says why it stopped
(«throttled at row 0», «done»), and `first_error` keeps the first failed read verbatim. A failed
run now leaves its own explanation in the repo instead of only in a log that needs a token.
The workflow commits the file with the deltas and prints it before pushing.

**Unconfirmed prices** — when the Amazon reader has not confirmed a row for
`LAQTA_AMZ_UNCONFIRMED_H` hours (default 24), the row is flagged `uc: 1`:

- it leaves the `dsc` shards, so it disappears from «أعلى الخصومات» and the discount sections;
- it stays in the catalogue, in the chunks, in search and on its own product page;
- it counts as a plain price in `counts.plain`, so `total - plain = n` still holds, and it is
  counted in `counts.unconfirmed`;
- a successful read clears the flag on the next round;
- the trickle's queue already takes the oldest-checked rows first, so unconfirmed rows are the
  first ones it tries.

A price nobody could confirm does not belong in a discount section, where being wrong costs
more than being absent.

## Store refreshes: replace mode, ids from the url, `validTo` (2026-12-08 14:36 EET)

An incoming file can carry a header instead of a bare list:

```json
{"mode": "replace", "store": "ikea", "scope": "discounted", "rows": [ … ]}
```

- `mode: "upsert"` (default) adds or updates by id.
- `mode: "replace"` removes every row of that store that the file does not carry.
  `scope: "discounted"` removes only the rows that claim a discount, so plain prices the file
  never covered stay exactly as they are. `scope: "all"` removes the whole store's rows.
  This is the store-refresh path: a full re-read of one shop arrives as one file.
- A row without `id` gets one in the shape the catalogue already uses for that store: the
  store's own letter plus the first 8 hex of the product url's md5 (`k2c8de627` for ikea).
  If the url is already in the catalogue under some id, that id is reused, so a product keeps
  its page and its links across refreshes instead of appearing twice.
- `ikea_no`, `validTo`, `clearance` and any other field on the row survive into the chunks and
  the shards untouched. `clearance: true` is a flag the card renders as «تصفية»; it does not
  touch `pct`.
- **`validTo` is now enforced for every row type**: a row whose `validTo` has passed leaves the
  catalogue on the next rebuild and is logged as `offers expired by validTo and removed: N`.
  Bank offers are pruned the same way on their own `endsAt`.

The ikea refresh (2026-12-08): 340 confirmed rows in, the 41 old discounted rows the file did
not carry out, 521 plain rows untouched. ikea ends at **858 distinct products, 340 with a
discount, 14 marked «تصفية»**.

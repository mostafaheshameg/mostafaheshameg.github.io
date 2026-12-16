# Where a price is allowed to come from

Set by Mostafa through Main, 16/12/2026.

## 2b (2B) — the page shows two prices

A 2b product page prints two numbers: the struck-through old price and the current price after the
discount. The current price is the one the reader pays and the one the catalogue stores as `p`;
the struck price is `o`.

- Row 2bc2593dc9: page shows **35,899 struck** and **25,499 current (−29%)**. The agent's 25,499
  was right. It read the struck price first on an earlier round, which is the mistake to watch
  for: a 2b row whose price equals the struck number is wrong, and the two can be told apart by
  reading the page's two figures, not by the JSON-LD block.
- A 2b row that carries only `p` gets `o = p` in `apply_refresh.py`, so the discount badge stays
  off. When a round reads both numbers, send both: `p` = current, `o` = struck.
- No provenance gate and no revert for 2b rows: 20 of 20 spot-checked against the live page
  matched (Main, 16/12 02:20).

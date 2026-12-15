# FUNNEL — Fastest Nested JSON Flattener to Dotted CSV

Bismillah. Builder funnel, 2026-12-15. Antigravity quota exhausted (429,
reset ~22 Dec): no Antigravity verdict — judged by benchmark against a
reference-style control, recorded honestly. Dimension where this beats the
reference-style control: speed (net CPU), with byte-exact output.

## Setup

- Control = reference style from RULES: JSON.parse, recursive walk into a
  Map per row, JSON.stringify arrays, regex quoting.
- Simulated hidden-like cases generated in `../bench/gen.mjs` for the 10
  hidden kinds in RULES (log 5k rows, wide sparse ~300 cols, arrays, deep
  nesting depth 32 indented CRLF, key-order, long values, mixed shapes,
  numbers, API users, text with escapes), plus the real practice example
  (812KB, 1008 rows, ~900 cols, ~11 leaves/row, escape-heavy).
- Two measurement regimes: warm in-process (interleaved, min of rounds)
  and cold subprocess per case (taskset 1 CPU, min wall of 12, net of a
  do-nothing null entry) — the grader runs each case once, cold, so the
  cold numbers decided.

## Variants tried

1. Control (Map per row): warm total 242ms, cold net 600ms (wrapper).
2. Dotted-string column map + pairs + dense join: warm 282 (median round).
3. Path-trie + pairs + dense hole-array join: warm 256.
4. Path-trie + pairs + comma-run emit always: best on practice (sparse
   900 cols), much worse on dense cases (log/numbers sort+pieces cost).
5. Path-trie two-pass (register, then emit direct): wins arrays/long cold,
   loses wide/deep/mixed; net cold 463 vs 436 one-pass.
6. Raw-text scanner, no JSON.parse (numbers/arrays copied verbatim,
   raw-key trie cache, backslash-position cache, comma-only quoting for
   escape-free strings, decode-with-jumps): wins warm on numbers/wide,
   but loses cold almost everywhere (JIT warmup on a large JS scanner;
   text/deep/api much worse). Cold net 639 standalone. Rejected.
7. Adaptive scanner-vs-parse by sampled newline/backslash density:
   cold net 554. Rejected — scanner cold penalty too broad.
8. Micro-variants of the winner (for-in vs Object.keys, regex vs indexOf
   quoting, rope vs lines join, single pairs array, inline quoting,
   preallocated index-assign, comma-repeat vs precomputed comma strings):
   all within ±1% noise cold; kept the simplest forms.

## Winner (main.ts)

One JSON.parse, one recursive walk through a path trie (each distinct key
path interned once with its dotted name + column id; dotted-key/nested
collisions merge through a null-prototype name map, so `__proto__` and
`constructor` are safe). Cells stored as flat (column id, formatted cell)
pairs; null/empty-string cells name their column but store nothing.
Columns sorted with JS default sort (UTF-16). Emit: dense hole-array
`join(',')` per row normally; comma-run emit (insertion-sorted cell codes
+ precomputed comma strings) only when very sparse
(`nCols > 128 && nCols > 25 * avgCells`), which is where it wins
(practice/wide). Quoting: indexOf checks; array text only checked for
comma/quote (LF/CR cannot appear literally in JSON.stringify output).

Cold subprocess, min wall ms (null ≈ 70ms), 11 cases (10 simulated +
practice): winner total 1203–1213, net ≈ 430–436; control net 600
(wrapper; standalone control not measured), two-pass 463, scanner 639.
Practice: winner 160–165ms wall, net ≈ 92ms. Profile (practice):
read 4.5 / parse 28 / walk 41 / emit 16 / write 3 ms.

Dev leaderboard context at build time: rank1 140ms, rank2 156ms,
rank3 210ms net over 5 dev cases (trie + sparse comma-run titles),
consistent with this design.

## Verification

- All variants byte-identical to control on 10 simulated + 5 examples
  (incl. practice reference) + 16 crafted edges: empty array, no-column
  rows, `__proto__`/`constructor` leaf and nested, dotted-key collision,
  emoji/U+E000/ｚ sort, keys with comma/quote/LF/CR, all escapes incl.
  surrogate pairs, exponent numbers, nested arrays/objects in arrays,
  null naming a column, mixed-type same key, irregular whitespace/CRLF,
  depth-32 nesting.
- Final main.ts: 5 examples byte-identical to reference, twice each;
  fuzz 300 random cases (random whitespace/indent/escape styles) vs
  control, all identical.
- Env: honors MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR, falls back to
  /input and /output; writes `<id>.out` for the sole `<id>.in`.

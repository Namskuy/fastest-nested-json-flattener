# Fastest Nested JSON Flattener to Dotted CSV

![make.fun](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)
![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/Namskuy/fastest-nested-json-flattener/rank.svg)
![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/Namskuy/fastest-nested-json-flattener/reward.svg)

Entry for the make.fun bounty
[Fastest Nested JSON Flattener to Dotted CSV](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce).

`main.ts` (plain JavaScript, run by Node.js 22 as `node main.ts`) reads the
sole `/input/<id>.in` file — a JSON array of objects — and writes
`/output/<id>.out`: a CSV table whose columns are every dotted field name
(nested plain objects flattened with `.`), sorted in JavaScript's default
UTF-16 string order. Arrays stay as compact JSON text, null/missing fields
are empty cells, fields are quoted only when they contain a comma, quote,
LF or CR, and every line ends with LF. `MAKEFUN_INPUT_DIR` and
`MAKEFUN_OUTPUT_DIR` override the input/output directories when set.

## Approach

One `JSON.parse`, one recursive walk through a path trie: each distinct
key path is interned once as a trie node holding its dotted column name
and column id, so no dotted string is built twice and a dotted key merges
with the same nested path into one column. Cells are stored as flat
(column id, formatted cell) pairs during the walk; after sorting the
column names, rows are emitted as dense hole-array joins, or as comma
runs between cells when the table is very sparse. See `FUNNEL.md` for the
benchmark funnel behind these choices.

## License

MIT — see `LICENSE`.

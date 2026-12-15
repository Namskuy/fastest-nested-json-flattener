// Fastest Nested JSON Flattener to Dotted CSV
// One JSON.parse, one walk. Nested plain objects are flattened through a
// path trie: each distinct key path is interned once as a trie node holding
// its dotted column name and column id, so no dotted string is ever built
// twice and per-row work is a dictionary lookup per key. Cells are stored
// as (column id, formatted cell) pairs in flat arrays; after the walk the
// column names are sorted (JavaScript default UTF-16 order) and each row
// is emitted either as a dense hole-array join or, when the table is very
// sparse, as comma runs between its few cells.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
let file = '';
for (const f of readdirSync(inDir)) if (f.endsWith('.in')) { file = f; break; }
const rows = JSON.parse(readFileSync(inDir + '/' + file, 'utf8'));

// Quote a decoded string (or header name) iff it holds , " LF or CR.
function quote(s) {
  if (s.indexOf(',') < 0 && s.indexOf('"') < 0 && s.indexOf('\n') < 0 && s.indexOf('\r') < 0) return s;
  return s.indexOf('"') < 0 ? '"' + s + '"' : '"' + s.replaceAll('"', '""') + '"';
}
// JSON.stringify array text can only need quoting for comma or quote.
function quoteArray(s) {
  if (s.indexOf('"') >= 0) return '"' + s.replaceAll('"', '""') + '"';
  return s.indexOf(',') >= 0 ? '"' + s + '"' : s;
}

const root = { k: Object.create(null), c: -1, n: '' };
const colMap = Object.create(null); // dotted name -> column id
const names = [];
const ids = [];
const cells = [];
const starts = [0];

function walk(obj, node) {
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const value = obj[key];
    let child = node.k[key];
    if (child === undefined) {
      child = { k: Object.create(null), c: -1, n: node.n ? node.n + '.' + key : key };
      node.k[key] = child;
    }
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      walk(value, child);
      continue;
    }
    if (child.c < 0) {
      // First leaf at this path. A dotted key elsewhere may already own
      // this column name; colMap merges the two paths into one column.
      let id = colMap[child.n];
      if (id === undefined) {
        id = names.length;
        colMap[child.n] = id;
        names.push(child.n);
      }
      child.c = id;
    }
    if (value === null || value === '') continue; // empty cell, column named
    ids.push(child.c);
    const t = typeof value;
    cells.push(
      t === 'string' ? quote(value)
      : t === 'number' ? '' + value
      : t === 'boolean' ? (value ? 'true' : 'false')
      : quoteArray(JSON.stringify(value))
    );
  }
}
for (let r = 0; r < rows.length; r++) {
  walk(rows[r], root);
  starts.push(ids.length);
}

const sorted = names.sort(); // in place; names is not needed unsorted
const pos = new Array(names.length);
for (let i = 0; i < sorted.length; i++) pos[colMap[sorted[i]]] = i;
const nCols = names.length;
const header = sorted.map(quote).join(',');
const avgCells = rows.length ? cells.length / rows.length : 0;

let out;
if (nCols > 128 && nCols > 25 * avgCells) {
  // Very sparse: comma runs between sorted cells beat scanning every column.
  const commas = [''];
  for (let i = 1; i <= 2048; i++) commas.push(commas[i - 1] + ',');
  const pieces = [header, '\n'];
  const codes = [];
  let buf = new Float64Array(256);
  for (let r = 0; r < rows.length; r++) {
    const a = starts[r];
    const m = starts[r + 1] - a;
    let sc;
    if (m < 48) {
      codes.length = m;
      for (let j = 0; j < m; j++) codes[j] = pos[ids[a + j]] * 4294967296 + j;
      for (let j = 1; j < m; j++) {
        const x = codes[j];
        let k = j - 1;
        while (k >= 0 && codes[k] > x) { codes[k + 1] = codes[k]; k--; }
        codes[k + 1] = x;
      }
      sc = codes;
    } else {
      if (m > buf.length) buf = new Float64Array(m * 2);
      for (let j = 0; j < m; j++) buf[j] = pos[ids[a + j]] * 4294967296 + j;
      sc = buf.subarray(0, m).sort();
    }
    let prev = -1;
    for (let j = 0; j < m; j++) {
      const code = sc[j];
      const p = Math.floor(code / 4294967296);
      const gap = prev < 0 ? p : p - prev;
      pieces.push(gap <= 2048 ? commas[gap] : ','.repeat(gap), cells[a + (code - p * 4294967296)]);
      prev = p;
    }
    const tail = m === 0 ? Math.max(0, nCols - 1) : nCols - 1 - prev;
    pieces.push(tail <= 2048 ? commas[tail] : ','.repeat(tail), '\n');
  }
  out = pieces.join('');
} else {
  const lines = new Array(rows.length + 1);
  lines[0] = header;
  for (let r = 0; r < rows.length; r++) {
    const arr = new Array(nCols);
    for (let j = starts[r]; j < starts[r + 1]; j++) arr[pos[ids[j]]] = cells[j];
    lines[r + 1] = arr.join(',');
  }
  out = lines.join('\n') + '\n';
}
writeFileSync(outDir + '/' + file.slice(0, -3) + '.out', out);

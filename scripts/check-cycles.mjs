import fs from 'node:fs';
import path from 'node:path';

const SRC_ROOT = path.resolve('src');
const EXTS = ['.ts', '.tsx', '.js', '.jsx'];
const IMPORT_RE = /(?:import|export)\s+(?:type\s+)?(?:[^'"`]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;

const files = [];
function collect(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(full);
    else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      files.push(full);
    }
  }
}
collect(SRC_ROOT);

const fileSet = new Set(files);

function resolveImport(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  if (fileSet.has(base)) return base;
  for (const ext of EXTS) {
    if (fileSet.has(base + ext)) return base + ext;
  }
  for (const ext of EXTS) {
    const idx = path.join(base, `index${ext}`);
    if (fileSet.has(idx)) return idx;
  }
  return null;
}

const graph = new Map();
for (const file of files) {
  const code = fs.readFileSync(file, 'utf8');
  const deps = [];
  for (const m of code.matchAll(IMPORT_RE)) {
    const resolved = resolveImport(file, m[1]);
    if (resolved) deps.push(resolved);
  }
  graph.set(file, deps);
}

const WHITE = 0;
const GRAY = 1;
const BLACK = 2;
const color = new Map();
const stack = [];
const cycles = [];

function dfs(node) {
  color.set(node, GRAY);
  stack.push(node);
  for (const nxt of graph.get(node) ?? []) {
    const state = color.get(nxt) ?? WHITE;
    if (state === GRAY) {
      const start = stack.indexOf(nxt);
      const cyc = [...stack.slice(start), nxt].map((p) => path.relative(process.cwd(), p));
      cycles.push(cyc.join(' -> '));
    } else if (state === WHITE) {
      dfs(nxt);
    }
  }
  stack.pop();
  color.set(node, BLACK);
}

for (const file of files) {
  if ((color.get(file) ?? WHITE) === WHITE) dfs(file);
}

if (cycles.length > 0) {
  console.error(`Found ${cycles.length} circular import(s):\n${cycles.join('\n')}`);
  process.exit(1);
}
console.log(`Cycle check OK (${files.length} TS/TSX modules scanned, 0 cycles).`);

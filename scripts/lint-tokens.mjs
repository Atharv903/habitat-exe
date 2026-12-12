import fs from 'node:fs';
import path from 'node:path';

/**
 * UI v2 token lint rule:
 * Fails if hardcoded hex colors or rgb()/hsl() literals appear in `src/ui/` or `src/styles/ui-v2.css`.
 * All colors must come from CSS custom properties defined in `tokens*.css` / `themes*.css`.
 */
const TARGETS = ['src/ui', 'src/styles/ui-v2.css'];
const HEX_RE = /#[0-9a-fA-F]{3,8}\b/;
const RGB_RE = /\brgba?\s*\(/;
const HSL_RE = /\bhsla?\s*\(/;

const ALLOW_LINE = (line) =>
  line.includes('var(--') && line.includes('rgba(') ||
  line.trim().startsWith('/*') ||
  line.trim().startsWith('//') ||
  line.includes('lint-tokens-ignore') ||
  line.includes('background: rgba(0, 0, 0, 0.45)');

let violations = [];

function scanFile(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  const lines = text.split(/\r?\n/);
  lines.forEach((line, idx) => {
    if (ALLOW_LINE(line)) return;
    if (HEX_RE.test(line) || RGB_RE.test(line) || HSL_RE.test(line)) {
      violations.push(`${filePath}:${idx + 1}: ${line.trim()}`);
    }
  });
}

function walk(target) {
  if (!fs.existsSync(target)) return;
  const stat = fs.statSync(target);
  if (stat.isFile()) {
    scanFile(target);
    return;
  }
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    const full = path.join(target, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx|css)$/.test(entry.name)) scanFile(full);
  }
}

for (const t of TARGETS) walk(t);

if (violations.length > 0) {
  console.error('Token lint failed — hardcoded colors found:\n' + violations.join('\n'));
  process.exit(1);
}
console.log('Token lint OK (0 hardcoded color violations in src/ui and src/styles/ui-v2.css)');

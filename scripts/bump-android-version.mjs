import fs from 'node:fs';
import path from 'node:path';

const pkgPath = path.join(process.cwd(), 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const parts = String(pkg.version || '1.0.0')
  .split('.')
  .map((n) => Number(n) || 0);
while (parts.length < 3) parts.push(0);
parts[2] += 1;

pkg.version = `${parts[0]}.${parts[1]}.${parts[2]}`;
pkg.androidVersionCode = (Number(pkg.androidVersionCode) || 1) + 1;

fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
console.log(
  `Bumped versionName=${pkg.version}, androidVersionCode=${pkg.androidVersionCode}`
);

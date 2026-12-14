import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ASSETS_DIR = path.resolve('dist/assets');
if (!fs.existsSync(ASSETS_DIR)) {
  console.error('dist/assets not found. Run npm run build first.');
  process.exit(1);
}

const BUDGETS = {
  indexJsMaxKb: 75,
  indexCssMaxKb: 40,
  totalAppJsMaxKb: 140,
  motionVendorMaxKb: 45,
  gestureVendorMaxKb: 16,
};

const entries = fs.readdirSync(ASSETS_DIR).filter((f) => /\.(js|css)$/.test(f));
let indexJsGz = 0;
let indexCssGz = 0;
let nonVendorAppJsGz = 0;
let motionVendorGz = 0;
let gestureVendorGz = 0;
let vendorJsGz = 0;

const rows = [];
for (const file of entries) {
  const buf = fs.readFileSync(path.join(ASSETS_DIR, file));
  const gzBytes = zlib.gzipSync(buf, { level: 9 }).length;
  const gzKb = gzBytes / 1024;
  rows.push({ file, rawKb: buf.length / 1024, gzKb });

  if (/^index-.*\.js$/.test(file)) indexJsGz += gzKb;
  if (/^index-.*\.css$/.test(file)) indexCssGz += gzKb;
  if (file.endsWith('.js')) {
    if (/^(firebase|react-vendor|zod-vendor)-/.test(file)) vendorJsGz += gzKb;
    else if (/^motion-vendor-/.test(file)) motionVendorGz += gzKb;
    else if (/^gesture-vendor-/.test(file)) gestureVendorGz += gzKb;
    else nonVendorAppJsGz += gzKb;
  }
}

rows.sort((a, b) => b.gzKb - a.gzKb);
console.log('Bundle Gzip Report (top 12 chunks):');
console.log('| Chunk | Raw KB | Gzip KB |');
console.log('| --- | ---: | ---: |');
for (const r of rows.slice(0, 12)) {
  console.log(`| ${r.file} | ${r.rawKb.toFixed(2)} | ${r.gzKb.toFixed(2)} |`);
}
console.log('');
console.log(
  `Summary -> index.js: ${indexJsGz.toFixed(2)} KB (cap ${BUDGETS.indexJsMaxKb} KB), ` +
    `index.css: ${indexCssGz.toFixed(2)} KB (cap ${BUDGETS.indexCssMaxKb} KB), ` +
    `app JS total (excl. vendors): ${nonVendorAppJsGz.toFixed(2)} KB (cap ${BUDGETS.totalAppJsMaxKb} KB), ` +
    `motion vendor: ${motionVendorGz.toFixed(2)} KB (cap ${BUDGETS.motionVendorMaxKb} KB), ` +
    `gesture vendor: ${gestureVendorGz.toFixed(2)} KB (cap ${BUDGETS.gestureVendorMaxKb} KB), ` +
    `core vendor JS: ${vendorJsGz.toFixed(2)} KB`
);

const failures = [];
if (indexJsGz > BUDGETS.indexJsMaxKb) {
  failures.push(`index.js (${indexJsGz.toFixed(2)} KB) exceeds ${BUDGETS.indexJsMaxKb} KB`);
}
if (indexCssGz > BUDGETS.indexCssMaxKb) {
  failures.push(`index.css (${indexCssGz.toFixed(2)} KB) exceeds ${BUDGETS.indexCssMaxKb} KB`);
}
if (nonVendorAppJsGz > BUDGETS.totalAppJsMaxKb) {
  failures.push(
    `non-vendor app JS (${nonVendorAppJsGz.toFixed(2)} KB) exceeds ${BUDGETS.totalAppJsMaxKb} KB`
  );
}
if (motionVendorGz > BUDGETS.motionVendorMaxKb) {
  failures.push(
    `motion-vendor JS (${motionVendorGz.toFixed(2)} KB) exceeds ${BUDGETS.motionVendorMaxKb} KB`
  );
}
if (gestureVendorGz > BUDGETS.gestureVendorMaxKb) {
  failures.push(
    `gesture-vendor JS (${gestureVendorGz.toFixed(2)} KB) exceeds ${BUDGETS.gestureVendorMaxKb} KB`
  );
}

if (failures.length > 0) {
  console.error('Bundle budget FAILED:\n- ' + failures.join('\n- '));
  process.exit(1);
}
console.log('Bundle gate OK.');

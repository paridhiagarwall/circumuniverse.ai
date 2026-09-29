// Fails the build if the production bundle grows past a real, measured
// budget — issue #142 ("nothing currently measures page-load regressions
// over time"). Run after `vite build` (needs dist/ to exist).
//
// Numbers are set from the actual bundle right after route-based
// code-splitting landed (issue #123), with real headroom, the same
// floor-not-target approach as vitest.config.js's coverage thresholds:
//   main entry chunk    628.6 kB  -> budget 900 kB
//   largest route chunk 309.2 kB  -> budget (shares the per-chunk budget)
//   total JS (excl. city-*.js)   1083.9 kB  -> budget 1600 kB
//   CSS                    96.3 kB  -> budget 200 kB
//
// country-state-city's bundled city data (city-*.js, ~8.6MB) is excluded
// from these budgets by design, not oversight: it's a legitimate
// third-party cost, only fetched when Checkout/Account Settings are
// actually visited (see App.jsx and PR #123's testing notes), and no
// realistic budget number could both permit it and catch a real
// regression elsewhere. A *second* huge chunk appearing under some other
// name would still very likely trip the total-JS budget below.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist', 'assets');
const PER_CHUNK_BUDGET_BYTES = 900 * 1024;
const TOTAL_JS_BUDGET_BYTES = 1600 * 1024;
const CSS_BUDGET_BYTES = 200 * 1024;
const EXCLUDE_PREFIXES = ['city-'];

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} kB`;

if (!fs.existsSync(DIST_DIR)) {
  console.error(`Bundle budget check: ${DIST_DIR} not found — run \`npm run build\` first.`);
  process.exit(1);
}

const files = fs.readdirSync(DIST_DIR);
const failures = [];
let totalJs = 0;
let totalCss = 0;

for (const file of files) {
  const size = fs.statSync(path.join(DIST_DIR, file)).size;
  const excluded = EXCLUDE_PREFIXES.some((p) => file.startsWith(p));

  if (file.endsWith('.js')) {
    if (!excluded) totalJs += size;
    if (!excluded && size > PER_CHUNK_BUDGET_BYTES) {
      failures.push(`${file}: ${kb(size)} exceeds the per-chunk budget of ${kb(PER_CHUNK_BUDGET_BYTES)}`);
    }
  } else if (file.endsWith('.css')) {
    totalCss += size;
  }
}

if (totalJs > TOTAL_JS_BUDGET_BYTES) {
  failures.push(`total JS (excl. ${EXCLUDE_PREFIXES.join(', ')}): ${kb(totalJs)} exceeds the budget of ${kb(TOTAL_JS_BUDGET_BYTES)}`);
}
if (totalCss > CSS_BUDGET_BYTES) {
  failures.push(`total CSS: ${kb(totalCss)} exceeds the budget of ${kb(CSS_BUDGET_BYTES)}`);
}

console.log(`Bundle budget check: total JS ${kb(totalJs)} (budget ${kb(TOTAL_JS_BUDGET_BYTES)}), total CSS ${kb(totalCss)} (budget ${kb(CSS_BUDGET_BYTES)})`);

if (failures.length) {
  console.error('\nBundle budget exceeded:');
  failures.forEach((f) => console.error(`  - ${f}`));
  console.error('\nIf this growth is real and expected, raise the relevant budget in scripts/check-bundle-budget.mjs with a comment saying why.');
  process.exit(1);
}

console.log('Within budget.');

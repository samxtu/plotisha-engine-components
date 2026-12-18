// Size budget for the CDN bundle (minified + gzip). Fails above the budget.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const BUDGET_KB = 90;
for (const f of ["packages/elements/dist/cdn/plotisha-engine.js", "packages/elements/dist/cdn/plotisha-engine-google.js"]) {
  const raw = readFileSync(f);
  const gz = gzipSync(raw).length / 1024;
  console.log(`${f}: ${(raw.length / 1024).toFixed(1)} kB, ${gz.toFixed(1)} kB gzip`);
  if (gz > BUDGET_KB) {
    console.error(`over the ${BUDGET_KB} kB gzip budget`);
    process.exit(1);
  }
}

// Copies each package's version from package.json into its exported VERSION constant.
// Runs after `changeset version` (npm run version-packages), so VERSION never goes stale.
import { readFileSync, writeFileSync } from "node:fs";

const sources = {
  "packages/core": "packages/core/src/index.ts",
  "packages/elements": "packages/elements/src/index.ts",
  "packages/react": "packages/react/src/index.tsx",
};

let changed = 0;
for (const [dir, file] of Object.entries(sources)) {
  const { version } = JSON.parse(readFileSync(`${dir}/package.json`, "utf8"));
  const source = readFileSync(file, "utf8");
  const next = source.replace(/export const VERSION = "[^"]*";/, `export const VERSION = "${version}";`);
  if (!next.includes(`export const VERSION = "${version}";`)) throw new Error(`No VERSION constant in ${file}`);
  if (next !== source) {
    writeFileSync(file, next);
    changed += 1;
  }
  console.log(`${file}: ${version}`);
}
console.log(changed ? `Updated ${changed} file(s).` : "Already in sync.");

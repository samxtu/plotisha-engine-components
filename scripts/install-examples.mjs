// Installs every example against the locally packed tarballs (.tarballs/), then builds it.
// The examples' own package.json files keep the published versions.
//   node scripts/install-examples.mjs [vanilla react vue svelte angular]
import { execSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const TEST_KEY = process.env.PLOTISHA_E2E_KEY ?? "pk_test_e2eDummyKeyForMockedApi0000000000000000000";
const PROJECT = process.env.PLOTISHA_E2E_PROJECT ?? "demo-estate";
const tarball = (name) => `file:${resolve(".tarballs", `plotisha-engine-${name}-0.1.0.tgz`).replace(/\\/g, "/")}`;
const LOCAL = {
  "@plotisha/engine-core": tarball("core"),
  "@plotisha/engine-elements": tarball("elements"),
  "@plotisha/engine-react": tarball("react"),
};

if (!existsSync(".tarballs")) throw new Error("Run `npm run build && npm run pack:all` first.");
const names = process.argv.slice(2).length ? process.argv.slice(2) : ["vanilla", "react", "vue", "svelte", "angular"];
const run = (cmd, cwd, env = {}) => execSync(cmd, { cwd, stdio: "inherit", env: { ...process.env, ...env } });

for (const name of names) {
  const dir = `examples/${name}`;
  const file = `${dir}/package.json`;
  const original = readFileSync(file, "utf8");
  const pkg = JSON.parse(original);
  for (const dep of Object.keys(pkg.dependencies ?? {})) if (LOCAL[dep]) pkg.dependencies[dep] = LOCAL[dep];
  pkg.overrides = { ...LOCAL };
  // Same version numbers as the last pack: force npm to re-extract the fresh tarballs.
  rmSync(`${dir}/node_modules/@plotisha`, { recursive: true, force: true });
  try {
    writeFileSync(file, JSON.stringify(pkg, null, 2));
    console.log(`\n▶ ${name}: install`);
    run("npm install --no-audit --no-fund --no-package-lock --loglevel=error", dir);
  } finally {
    writeFileSync(file, original);
  }
  console.log(`▶ ${name}: build`);
  if (name === "angular") {
    // npm sometimes skips this optional native binding on Windows.
    if (process.platform === "win32" && !existsSync(`${dir}/node_modules/@oxc-parser/binding-win32-x64-msvc`)) {
      const v = JSON.parse(readFileSync(`${dir}/node_modules/oxc-parser/package.json`, "utf8")).version;
      run(`npm install --no-save --no-package-lock --no-audit --no-fund @oxc-parser/binding-win32-x64-msvc@${v}`, dir);
    }
    // The Angular 22 CLI needs Node 22.22.3+ / 24.15+; borrow Node 24 when this one is older.
    const [major, minor] = process.versions.node.split(".").map(Number);
    const node = major > 22 || (major === 22 && minor >= 22) ? "node" : "npx -y -p node@24 node";
    const defines = `--define PLOTISHA_KEY=${JSON.stringify(JSON.stringify(TEST_KEY))} --define PLOTISHA_PROJECT=${JSON.stringify(JSON.stringify(PROJECT))}`;
    run(`${node} node_modules/@angular/cli/bin/ng.js build ${defines}`, dir);
  } else {
    run("npm run build", dir, { VITE_PLOTISHA_KEY: TEST_KEY, VITE_PLOTISHA_PROJECT: PROJECT });
  }
}

// Packs every package into .tarballs/ (what npm would publish), for the examples and e2e tests.
import { execSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync } from "node:fs";

const out = ".tarballs";
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const pkg of ["core", "elements", "react"]) {
  execSync(`npm pack --pack-destination ../../${out}`, { cwd: `packages/${pkg}`, stdio: "inherit" });
}
console.log(readdirSync(out).join("\n"));

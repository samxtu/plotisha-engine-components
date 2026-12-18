// Checks that every field the components query exists in the Engine schema
// (schema/engine-schema.gql), and optionally that the copy matches the API's.
//   node scripts/check-schema.mjs [path/to/afrostate-api/engine-schema.gql]
import { readFileSync } from "node:fs";

const schema = readFileSync("schema/engine-schema.gql", "utf8");
const upstream = process.argv[2];
if (upstream) {
  const norm = (s) => s.replace(/\r\n/g, "\n").trim();
  if (norm(readFileSync(upstream, "utf8")) !== norm(schema)) {
    console.error(`schema/engine-schema.gql differs from ${upstream}. Copy the API's schema here.`);
    process.exit(1);
  }
}

// type → fields
const types = new Map();
for (const m of schema.matchAll(/^(?:type|input)\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
  const fields = new Set([...m[2].matchAll(/^\s+(\w+)\s*[(:]/gm)].map((f) => f[1]));
  types.set(m[1], fields);
}
const field = (type, name) => types.get(type)?.has(name);
const ops = readFileSync("packages/core/src/operations.ts", "utf8");
const roots = [...ops.matchAll(/(engine\w+)\s*\(/g)].map((m) => m[1]);
const missing = roots.filter((r) => !field("Query", r) && !field("Mutation", r));

// Leaf fields used in selections must exist somewhere in the schema.
const allFields = new Set([...types.values()].flatMap((s) => [...s]));
const selections = [...ops.matchAll(/\{([^{}]*)\}/g)].flatMap((m) => m[1].split(/\s+/).filter((w) => /^[a-z]\w*$/.test(w)));
const unknown = [...new Set(selections)].filter((f) => !allFields.has(f));

if (missing.length || unknown.length) {
  console.error("Unknown root operations:", missing, "\nUnknown fields:", unknown);
  process.exit(1);
}
console.log(`schema ok: ${roots.length} root operations, ${new Set(selections).size} fields`);

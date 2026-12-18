import { defineConfig } from "tsup";

const shared = {
  sourcemap: true,
  target: "es2020",
  loader: { ".css": "text" } as const,
};

export default defineConfig([
  // npm: ESM with lit, leaflet and core as dependencies.
  {
    ...shared,
    entry: { index: "src/index.ts", google: "src/google.ts" },
    format: ["esm"],
    dts: { entry: { index: "src/index.ts", google: "src/google.ts" } },
    clean: true,
    splitting: true,
    treeshake: true,
    external: ["lit", /^leaflet$/, "@plotisha/engine-core"],
    // Leaflet's stylesheet is inlined as text (it lives inside the Shadow DOM).
    noExternal: ["leaflet/dist/leaflet.css"],
  },
  // CDN: one self-contained file per variant.
  {
    ...shared,
    entry: { "plotisha-engine": "src/cdn.ts", "plotisha-engine-google": "src/cdn-google.ts" },
    outDir: "dist/cdn",
    sourcemap: false,
    format: ["esm"],
    dts: false,
    clean: false,
    splitting: false,
    minify: true,
    noExternal: [/.*/],
  },
]);

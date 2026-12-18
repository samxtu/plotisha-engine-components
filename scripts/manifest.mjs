// Writes manifest.json: every public name (elements, attributes, properties,
// events, CSS properties and parts, config keys, Engine operations). The Agent
// Skill checks its documentation against this file.
import { readFileSync, writeFileSync } from "node:fs";

const cem = JSON.parse(readFileSync("packages/elements/custom-elements.json", "utf8"));
const INTERNAL = new Set(["attachDetails", "attachLegend", "activateCta", "submitInquiryForCta", "focusTitle", "reset", "focus"]);
const elements = {};
for (const mod of cem.modules) {
  for (const d of mod.declarations ?? []) {
    if (!d.customElement && !d.tagName) continue;
    const tag = { PlotishaMap: "plotisha-map", PlotishaPlotDetails: "plotisha-plot-details", PlotishaInquiryForm: "plotisha-inquiry-form", PlotishaLegend: "plotisha-legend" }[d.name] ?? d.tagName;
    if (!tag) continue;
    elements[tag] = {
      attributes: (d.attributes ?? []).map((a) => a.name).filter((n) => !n.startsWith("_")),
      properties: (d.members ?? []).filter((m) => m.kind === "field" && m.privacy !== "private" && !m.static && !m.name.startsWith("_")).map((m) => m.name),
      methods: (d.members ?? [])
        .filter((m) => m.kind === "method" && m.privacy !== "private" && !m.static && !m.name.startsWith("_"))
        .filter((m) => !INTERNAL.has(m.name) && !/@internal/.test(m.description ?? ""))
        .map((m) => m.name),
      events: (d.events ?? []).map((e) => e.name),
      cssProperties: (d.cssProperties ?? []).map((c) => c.name),
      cssParts: (d.cssParts ?? []).map((c) => c.name),
    };
  }
}
const configSrc = readFileSync("packages/elements/src/config.ts", "utf8");
const block = (name) => configSrc.match(new RegExp(`export interface ${name} \\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
const keys = (name) => [...block(name).matchAll(/^\s+(\w+)\??:/gm)].map((m) => m[1]);
const ctaSrc = readFileSync("packages/core/src/cta.ts", "utf8");
const schema = readFileSync("schema/engine-schema.gql", "utf8");
const rootFields = (type) => [...(schema.match(new RegExp(`type ${type} \\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "").matchAll(/^\s+(\w+)\s*[(:]/gm)].map((m) => m[1]);
const pkgVersion = JSON.parse(readFileSync("packages/elements/package.json", "utf8")).version;

const manifest = {
  version: pkgVersion,
  packages: ["@plotisha/engine-core", "@plotisha/engine-elements", "@plotisha/engine-react"],
  endpoint: "https://api.plotisha.tech/engine/graphql",
  keyHeader: "X-Plotisha-Engine-Key",
  keyPrefixes: ["pk_test_", "pk_live_", "pe_test_", "pe_live_"],
  publishableOperations: ["engineCompany", "engineProjects", "engineProject", "enginePlots", "enginePlot", "engineProjectMap", "engineSubmitInquiry"],
  queries: rootFields("Query"),
  mutations: rootFields("Mutation"),
  plotStatuses: ["AVAILABLE", "RESERVED", "SOLD"],
  inquiryTypes: ["GENERAL", "PLOT_PURCHASE", "SITE_VISIT"],
  elements,
  config: {
    PlotishaMapConfig: keys("PlotishaMapConfig"),
    ViewConfig: keys("ViewConfig"),
    DetailsConfig: keys("DetailsConfig"),
    TileConfig: keys("TileConfig"),
    GoogleConfig: keys("GoogleConfig"),
    CtaConfig: [...(ctaSrc.match(/export interface CtaConfig \{([\s\S]*?)\n\}/)?.[1] ?? "").matchAll(/^\s+(\w+)\??:/gm)].map((m) => m[1]),
    ctaActionTypes: ["inquiry", "event", "link"],
    ctaVariants: ["primary", "secondary", "outline", "ghost"],
    inquiryFields: ["email", "message", "preferredVisitDate"],
    detailFields: [...configSrc.matchAll(/^\s+"(\w+)",?$/gm)].map((m) => m[1]).filter((v, i, a) => a.indexOf(v) === i),
    detailsLayouts: ["auto", "panel", "sheet", "none"],
    providers: ["osm", "google"],
  },
  react: {
    components: ["PlotishaMap", "PlotishaPlotDetails", "PlotishaLegend"],
    props: [...readFileSync("packages/react/src/index.tsx", "utf8").match(/export interface PlotishaMapProps \{([\s\S]*?)\n\}/)[1].matchAll(/^\s+(\w+)\??:/gm)].map((m) => m[1]),
  },
};
writeFileSync("manifest.json", JSON.stringify(manifest, null, 2) + "\n");
console.log(`manifest.json: ${Object.keys(elements).length} elements, ${manifest.queries.length} queries, ${manifest.mutations.length} mutations`);

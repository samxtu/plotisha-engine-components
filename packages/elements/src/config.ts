import { isSafeResourceUrl, type CtaConfig, type PlotStatus } from "@plotisha/engine-core";

export type MapProvider = "osm" | "google";
export type DetailsLayout = "auto" | "panel" | "sheet" | "none";

export type DetailField =
  | "plotNumber"
  | "blockNumber"
  | "status"
  | "price"
  | "areaSize"
  | "calculatedAreaSize"
  | "plotUsage"
  | "location"
  | "project"
  | "paymentTemplate"
  | "images";

export const DETAIL_FIELDS: readonly DetailField[] = [
  "plotNumber",
  "blockNumber",
  "status",
  "price",
  "areaSize",
  "calculatedAreaSize",
  "plotUsage",
  "location",
  "project",
  "paymentTemplate",
  "images",
];

export const DEFAULT_DETAIL_FIELDS: readonly DetailField[] = ["images", "price", "areaSize", "plotUsage", "location", "paymentTemplate"];

export interface TileConfig {
  /** XYZ tile URL, e.g. https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png */
  url: string;
  /** Required by most tile providers. Text and http(s) links (<a href>) are kept; other HTML is removed. */
  attribution: string;
  maxZoom?: number;
  subdomains?: string;
}

export interface GoogleConfig {
  /** Your own Google Maps JavaScript API key. */
  apiKey: string;
  /** Optional Map ID for cloud-based map styling. */
  mapId?: string;
  mapType?: "roadmap" | "satellite" | "hybrid" | "terrain";
}

export interface ViewConfig {
  /** What to fit on load. Default "project". */
  fit?: "project" | "plots" | "none";
  /** Padding in px around the fitted area. Default 24. */
  padding?: number;
  /** [lat, lng] when fit is "none". */
  center?: [number, number];
  zoom?: number;
  minZoom?: number;
  maxZoom?: number;
  /** Zoom with the mouse wheel. Default false, so the page keeps scrolling. */
  scrollWheelZoom?: boolean;
  /** Zoom level when a plot is selected. Default: fit the plot. */
  focusZoom?: number;
}

export interface DetailsConfig {
  layout?: DetailsLayout;
  /** Fields and their order. Title and status are always shown. */
  fields?: DetailField[];
  showImages?: boolean;
  /** Currency code shown with prices. Plotisha Engine prices are TZS. Default "TZS". */
  currency?: string;
  locale?: string;
}

/** The full configuration object accepted by `<plotisha-map>` (property `config`). */
export interface PlotishaMapConfig {
  /** Publishable key: pk_test_… while building, pk_live_… on your live site. */
  apiKey?: string;
  /** Project id or slug. */
  project?: string;
  /** Default https://api.plotisha.tech/engine/graphql */
  endpoint?: string;
  provider?: MapProvider;
  tiles?: TileConfig;
  google?: GoogleConfig;
  view?: ViewConfig;
  statusColors?: Partial<Record<PlotStatus, string>>;
  statusLabels?: Partial<Record<PlotStatus, string>>;
  /** Which plots can be selected. Default "all". */
  selectable?: "all" | "available";
  /** Plot id to select. */
  selectedPlot?: string;
  details?: DetailsConfig;
  ctas?: CtaConfig[];
  /** Show the status legend. Default false. */
  legend?: boolean;
}

export const OSM_TILES: Required<TileConfig> = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
  maxZoom: 19,
  subdomains: "abc",
};

/**
 * Keeps the text and http(s) links of tile attribution HTML and removes everything
 * else (scripts, event handlers, images, styles). Map libraries insert attribution
 * with innerHTML, so it is cleaned first. Links open in a new tab with rel="noopener noreferrer".
 */
export function sanitizeAttribution(html: string | null | undefined): string {
  if (!html) return "";
  if (typeof document === "undefined") return "";
  // <template> content is inert: nothing in it runs or loads while it is parsed.
  const template = document.createElement("template");
  template.innerHTML = html;
  const out = document.createElement("div");
  const copy = (from: Node, to: Node) => {
    from.childNodes.forEach((node) => {
      if (node.nodeType === 3) {
        to.appendChild(document.createTextNode(node.textContent ?? ""));
      } else if (node.nodeType === 1) {
        const el = node as Element;
        const tag = el.tagName.toLowerCase();
        if (tag === "script" || tag === "style" || tag === "template" || tag === "noscript") return;
        const href = el.getAttribute("href");
        if (tag === "a" && href && isSafeResourceUrl(href)) {
          const a = document.createElement("a");
          a.setAttribute("href", href);
          a.setAttribute("target", "_blank");
          a.setAttribute("rel", "noopener noreferrer");
          copy(el, a);
          to.appendChild(a);
        } else {
          copy(el, to); // keep the words, drop the tag
        }
      }
    });
  };
  copy(template.content, out);
  return out.innerHTML;
}

/** Parses a JSON attribute; invalid JSON returns undefined (and warns). */
export function parseJsonAttribute<T>(name: string, value: string | null): T | undefined {
  if (value == null || value.trim() === "") return undefined;
  try {
    return JSON.parse(value) as T;
  } catch {
    // eslint-disable-next-line no-console
    console.warn(`[Plotisha Engine] The ${name} attribute is not valid JSON and was ignored.`);
    return undefined;
  }
}

export function validDetailFields(fields: unknown): DetailField[] | undefined {
  if (!Array.isArray(fields)) return undefined;
  return fields.filter((f): f is DetailField => DETAIL_FIELDS.includes(f as DetailField));
}

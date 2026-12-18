import { LitElement, css, html, nothing, unsafeCSS, type PropertyValues } from "lit";
import {
  boundsOf,
  buildInquiryInput,
  createEngineClient,
  createInquirySubmitter,
  createProjectStore,
  formatPrice,
  isSafeResourceUrl,
  plotTitle,
  resolveStatusColors,
  resolveStatusLabels,
  validateCtas,
  EngineError,
  type CtaConfig,
  type EngineClient,
  type InquiryFormValues,
  type InquirySubmitter,
  type PlotFeature,
  type PlotStatus,
  type ProjectState,
  type ProjectStore,
} from "@plotisha/engine-core";
import leafletCss from "leaflet/dist/leaflet.css";
import {
  OSM_TILES,
  parseJsonAttribute,
  sanitizeAttribution,
  validDetailFields,
  type DetailField,
  type DetailsLayout,
  type GoogleConfig,
  type MapProvider,
  type PlotishaMapConfig,
  type TileConfig,
  type ViewConfig,
} from "./config";
import { emit, type PlotRef } from "./events";
import type { InquirySubmitResult } from "./inquiry-form";
import type { LegendHost, LegendView } from "./legend";
import type { CtaOutcome, PlotDetailsHost, PlotDetailsView, PlotishaPlotDetails } from "./plot-details";
import { getRenderer, registerRenderer, type MapRenderer, type RendererStyle } from "./renderer";
import { leafletRenderer } from "./renderers/leaflet";
import { buttons, shared, tokens } from "./styles";

registerRenderer("osm", leafletRenderer);

const SHEET_BREAKPOINT = 640;

interface Resolved {
  apiKey: string;
  project: string;
  endpoint?: string;
  provider: MapProvider;
  tiles: Required<TileConfig>;
  google?: GoogleConfig;
  view: ViewConfig;
  statusColors: Partial<Record<PlotStatus, string>>;
  statusLabels: Partial<Record<PlotStatus, string>>;
  selectable: "all" | "available";
  selectedPlot?: string;
  layout: DetailsLayout;
  fields: DetailField[];
  showImages: boolean;
  currency: string;
  locale: string;
  ctas: CtaConfig[];
  ctaErrors: string[];
  legend: boolean;
}

const cssVar = (el: Element, name: string) => getComputedStyle(el).getPropertyValue(name).trim();

/** True when the only difference between two store states is the hovered plot. */
export function hoverOnlyChange(next: ProjectState, prev: ProjectState): boolean {
  if (next.hoveredPlotId === prev.hoveredPlotId) return false;
  for (const key of Object.keys(next) as Array<keyof ProjectState>) {
    if (key !== "hoveredPlotId" && next[key] !== prev[key]) return false;
  }
  return true;
}

/**
 * Interactive map of one Plotisha Engine project: plot boundaries coloured by
 * status, selection, a plot details panel (bottom sheet on small screens) and
 * configurable calls to action.
 *
 * @fires plotisha-ready - The project and its plots are drawn. detail: { project, counts }
 * @fires plotisha-error - Loading failed or the configuration is invalid. detail: { code, message, error }
 * @fires plotisha-plot-select - A plot is about to be selected (cancelable). detail: { plotId, plot }
 * @fires plotisha-plot-deselect - The selection was cleared. detail: { plotId }
 * @fires plotisha-cta-click - A CTA was pressed (cancelable: prevents the built-in form or link). detail: { ctaId, cta, plot }
 * @fires plotisha-inquiry-submit - An inquiry is about to be sent (cancelable: send it yourself). detail: { ctaId, plot, input }
 * @fires plotisha-inquiry-success - The inquiry was saved. detail: { ctaId, plot, inquiry }
 * @fires plotisha-inquiry-error - The inquiry was refused. detail: { ctaId, plot, error, fieldErrors }
 *
 * @csspart frame - The outer frame.
 * @csspart map - The map surface.
 * @csspart details - The details container (panel or sheet).
 * @csspart overlay - Loading and error messages.
 *
 * @cssprop --plotisha-height - Map height. Default 480px.
 * @cssprop --plotisha-color-primary - Primary CTA background. Default #047857.
 * @cssprop --plotisha-color-on-primary - Primary CTA text. Default #ffffff.
 * @cssprop --plotisha-color-secondary - Secondary CTA background. Default #1e293b.
 * @cssprop --plotisha-status-available - Fill for AVAILABLE plots. Default #10b981.
 * @cssprop --plotisha-status-reserved - Fill for RESERVED plots. Default #f59e0b.
 * @cssprop --plotisha-status-sold - Fill for SOLD plots. Default #f43f5e.
 * @cssprop --plotisha-plot-opacity - Plot fill opacity, 0 to 1. Default 0.6.
 * @cssprop --plotisha-plot-stroke - Plot outline. Default #ffffff.
 * @cssprop --plotisha-selected-stroke - Selected plot outline. Default #0f172a.
 * @cssprop --plotisha-selected-width - Selected plot outline width in px. Default 3.
 * @cssprop --plotisha-boundary-color - Project boundary line. Default #0284c7.
 * @cssprop --plotisha-font-family - Font. Default system-ui.
 * @cssprop --plotisha-font-size - Base font size. Default 14px.
 * @cssprop --plotisha-radius - Corner radius. Default 12px.
 * @cssprop --plotisha-space - Inner spacing. Default 16px.
 * @cssprop --plotisha-panel-bg - Details background. Default #ffffff.
 * @cssprop --plotisha-panel-text - Details text. Default #0f172a.
 * @cssprop --plotisha-panel-muted - Secondary text. Default #475569.
 * @cssprop --plotisha-panel-width - Panel width on wide containers. Default 340px.
 * @cssprop --plotisha-panel-shadow - Panel shadow.
 * @cssprop --plotisha-cta-radius - CTA corner radius. Default 10px.
 * @cssprop --plotisha-sheet-max-height - Bottom sheet height limit. Default 72%.
 * @cssprop --plotisha-focus-ring - Keyboard focus colour. Default #2563eb.
 * @cssprop --plotisha-color-on-secondary - Secondary CTA text. Default #ffffff.
 * @cssprop --plotisha-color-error - Error text and borders. Default #b91c1c.
 * @cssprop --plotisha-color-success - Success messages. Default #047857.
 * @cssprop --plotisha-panel-border - Dividers and input borders. Default rgba(15, 23, 42, 0.1).
 * @cssprop --plotisha-input-bg - Form input background. Default #ffffff.
 * @cssprop --plotisha-map-radius - Map corner radius. Default: --plotisha-radius.
 * @cssprop --plotisha-hover-stroke - Outline of the plot under the pointer. Default #0f172a.
 * @cssprop --plotisha-dimmed-opacity - Fill opacity of filtered-out or unselectable plots. Default 0.15.
 */
export class PlotishaMap extends LitElement implements PlotDetailsHost, LegendHost {
  static override properties = {
    apiKey: { attribute: "api-key" },
    project: { type: String },
    endpoint: { type: String },
    provider: { type: String },
    selectedPlot: { attribute: "selected-plot" },
    detailsLayout: { attribute: "details-layout" },
    detailsFields: { attribute: "details-fields" },
    legend: { type: Boolean },
    selectable: { type: String },
    tileUrl: { attribute: "tile-url" },
    tileAttribution: { attribute: "tile-attribution" },
    googleApiKey: { attribute: "google-api-key" },
    googleMapId: { attribute: "google-map-id" },
    scrollWheelZoom: { type: Boolean, attribute: "scroll-wheel-zoom" },
    statusColors: { attribute: "status-colors" },
    ctas: { attribute: "ctas" },
    currency: { type: String },
    locale: { type: String },
    config: { attribute: false },
    _state: { state: true },
    _width: { state: true },
    _configError: { state: true },
    _rendererError: { state: true },
    _activeIndex: { state: true },
    _announcement: { state: true },
  };

  static override styles = [
    unsafeCSS(leafletCss),
    tokens,
    shared,
    buttons,
    css`
      :host {
        display: block;
        position: relative;
        height: var(--plotisha-height, 480px);
        min-height: 260px;
        contain: layout;
      }
      :host([hidden]) {
        display: none;
      }
      .frame {
        position: relative;
        width: 100%;
        height: 100%;
        overflow: hidden;
        border-radius: var(--plotisha-map-radius, var(--_radius));
        background: #e5e7eb;
        isolation: isolate;
      }
      .map,
      ::slotted([slot="plotisha-map-canvas"]) {
        position: absolute;
        inset: 0;
        z-index: 0;
      }
      .leaflet-container {
        font: inherit;
        background: #e5e7eb;
      }
      .overlay {
        position: absolute;
        inset: 0;
        z-index: 1000;
        display: grid;
        place-items: center;
        padding: var(--_space);
        pointer-events: none;
      }
      .overlay > * {
        pointer-events: auto;
      }
      .pill,
      .card {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        padding: 10px 14px;
        border-radius: 999px;
        background: var(--_panel-bg);
        box-shadow: var(--_panel-shadow);
        font-weight: 600;
      }
      .card {
        display: grid;
        gap: 8px;
        max-width: 360px;
        border-radius: var(--_radius);
        padding: var(--_space);
        font-weight: 400;
      }
      .card strong {
        font-size: 1.05em;
      }
      .card code {
        font-size: 0.85em;
        color: var(--_panel-muted);
      }
      .legend {
        position: absolute;
        left: 10px;
        bottom: 26px;
        z-index: 900;
        box-shadow: var(--_panel-shadow);
        border-radius: var(--_radius);
      }
      .details {
        position: absolute;
        z-index: 1100;
        overflow: auto;
        overscroll-behavior: contain;
        background: var(--_panel-bg);
        box-shadow: var(--_panel-shadow);
      }
      .details.panel {
        top: 12px;
        right: 12px;
        width: min(var(--_panel-width), calc(100% - 24px));
        max-height: calc(100% - 24px);
        border-radius: var(--_radius);
        animation: fade-in 0.18s ease-out;
      }
      .details.sheet {
        left: 0;
        right: 0;
        bottom: 0;
        max-height: var(--_sheet-max);
        border-radius: var(--_radius) var(--_radius) 0 0;
        animation: slide-up 0.22s ease-out;
        padding-top: 10px;
      }
      .details.sheet::before {
        content: "";
        display: block;
        width: 40px;
        height: 4px;
        margin: 0 auto;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.2);
      }
      @keyframes slide-up {
        from {
          transform: translateY(24px);
          opacity: 0;
        }
      }
      @keyframes fade-in {
        from {
          opacity: 0;
          transform: translateY(-4px);
        }
      }
      .browse {
        position: absolute;
        top: 10px;
        left: 56px;
        z-index: 1050;
        max-width: calc(100% - 80px);
      }
      .browse [role="listbox"] {
        outline: none;
      }
      .browse:not(:focus-within) {
        position: absolute !important;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
      }
      .browse .hint {
        display: block;
        padding: 8px 12px;
        border-radius: 999px;
        background: var(--_panel-bg);
        box-shadow: var(--_panel-shadow);
        outline: 3px solid var(--_focus);
        font-weight: 600;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .browse [role="option"] {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
      }
    `,
  ];

  /** Publishable key (pk_test_… / pk_live_…). */
  apiKey?: string;
  /** Project id or slug. */
  project?: string;
  /** GraphQL endpoint. Default https://api.plotisha.tech/engine/graphql */
  endpoint?: string;
  /** "osm" (default) or "google" (import "@plotisha/engine-elements/google" first). */
  provider?: MapProvider;
  /** Plot id to select. */
  selectedPlot?: string;
  /** "auto" (default), "panel", "sheet" or "none". */
  detailsLayout?: DetailsLayout;
  /** Comma-separated detail fields, e.g. "price,areaSize,plotUsage". */
  detailsFields?: string;
  /** Show the status legend. */
  legend = false;
  /** "all" (default) or "available". */
  selectable?: "all" | "available";
  tileUrl?: string;
  tileAttribution?: string;
  googleApiKey?: string;
  googleMapId?: string;
  /** Zoom with the mouse wheel (default off so the page scrolls). */
  scrollWheelZoom = false;
  /** JSON object, e.g. '{"AVAILABLE":"#16a34a"}'. */
  statusColors?: string;
  /** JSON array of CTA configs (or use config.ctas). */
  ctas?: string;
  currency?: string;
  locale?: string;
  /** Full configuration object. Its values win over attributes. */
  config?: PlotishaMapConfig;

  private _state: ProjectState | null = null;
  private _width = 0;
  private _configError: EngineError | null = null;
  private _rendererError: EngineError | null = null;
  private _activeIndex = -1;
  private _announcement = "";

  private client?: EngineClient;
  private store?: ProjectStore;
  private submitter?: InquirySubmitter;
  private renderer?: MapRenderer;
  private rendererKey = "";
  private connectionKey = "";
  private unsubscribe?: () => void;
  private resizeObserver?: ResizeObserver;
  private detailsListeners = new Set<(v: PlotDetailsView) => void>();
  private legendListeners = new Set<(v: LegendView) => void>();
  private lightContainer?: HTMLDivElement;
  private reportedConfigErrors = "";
  private focusDetailsOnSelect = false;
  private lastFocus: HTMLElement | null = null;

  // ─── Public API ──────────────────────────────────────────────────────────

  /** Selects a plot by id (same rules and events as a click). */
  selectPlot(plotId: string): void {
    this.requestSelect(plotId, false);
  }

  /** Clears the selection and closes the details. */
  clearSelection(): void {
    const id = this.store?.getState().selectedPlotId;
    if (!id) return;
    this.store?.select(null);
    emit(this, "plotisha-plot-deselect", { plotId: id });
    const back = this.lastFocus;
    this.lastFocus = null;
    if (back?.isConnected) back.focus();
  }

  /** Fits the map to the project boundary (or the plots). */
  fitProject(): void {
    const s = this.store?.getState();
    if (!s || !this.renderer) return;
    const r = this.resolved();
    const target = r.view.fit === "plots" || !s.boundary ? { features: s.plots } : s.boundary;
    const bounds = boundsOf(target as never);
    if (bounds) this.renderer.fit(bounds, r.view.padding ?? 24);
  }

  /** Reloads the project and plots from the API (bypassing the cache). */
  refresh(): Promise<void> {
    return this.store?.refresh() ?? Promise.resolve();
  }

  /** Current state: load status, project, plots, counts, selection and details. */
  getState(): ProjectState | null {
    return this.store?.getState() ?? null;
  }

  // ─── Hosts for details / legend placed elsewhere ────────────────────────

  /** @internal Used by <plotisha-plot-details> and <plotisha-legend>. */
  attachDetails(listener: (view: PlotDetailsView) => void): () => void {
    this.detailsListeners.add(listener);
    listener(this.detailsView());
    return () => this.detailsListeners.delete(listener);
  }

  /** @internal Used by <plotisha-plot-details> and <plotisha-legend>. */
  attachLegend(listener: (view: LegendView) => void): () => void {
    this.legendListeners.add(listener);
    listener(this.legendView());
    return () => this.legendListeners.delete(listener);
  }

  /** @internal Used by <plotisha-plot-details> and <plotisha-legend>. */
  activateCta(ctaId: string): CtaOutcome {
    const cta = this.resolved().ctas.find((c) => c.id === ctaId);
    const plot = this.plotRef();
    if (!cta || !plot) return "prevented";
    const proceed = emit(this, "plotisha-cta-click", { ctaId, cta, plot }, true);
    if (!proceed) return "prevented";
    if (cta.action.type === "inquiry") return "form";
    if (cta.action.type === "link") return "proceed";
    return "done";
  }

  /** @internal Used by <plotisha-plot-details> and <plotisha-legend>. */
  async submitInquiryForCta(ctaId: string, values: InquiryFormValues): Promise<InquirySubmitResult> {
    const r = this.resolved();
    const cta = r.ctas.find((c) => c.id === ctaId);
    const plot = this.plotRef();
    if (!cta || cta.action.type !== "inquiry" || !plot || !this.submitter) {
      return { ok: false, message: "This button is not set up to send inquiries.", fieldErrors: [] };
    }
    const state = this.store!.getState();
    const input = buildInquiryInput({
      values,
      action: cta.action,
      project: state.project?.id ?? r.project,
      plotId: plot.id,
      sourceUrl: typeof location !== "undefined" ? location.href : undefined,
    });
    const isTest = this.client?.key?.environment === "development";
    const successMessage =
      cta.action.successMessage ??
      `Thank you! We have received your request about ${plotTitle(plot)} and will contact you shortly.${isTest ? " (Test inquiry: no notification was sent.)" : ""}`;

    if (!emit(this, "plotisha-inquiry-submit", { ctaId, plot, input }, true)) {
      this.announce(successMessage);
      return { ok: true, message: successMessage };
    }
    try {
      const inquiry = await this.submitter.submit(input);
      this.submitter.reset();
      emit(this, "plotisha-inquiry-success", { ctaId, plot, inquiry });
      this.announce(successMessage);
      return { ok: true, message: successMessage };
    } catch (err) {
      const error = err instanceof EngineError ? err : new EngineError("UNKNOWN", String(err));
      this.submitter.reset();
      emit(this, "plotisha-inquiry-error", { ctaId, plot, error, fieldErrors: error.fieldErrors });
      const message =
        error.code === "VALIDATION_FAILED"
          ? error.fieldErrors.find((f) => f.field === "general")?.message ?? "Check the highlighted fields."
          : error.code === "ENGINE_RATE_LIMITED"
            ? "Too many attempts. Please try again in a few minutes."
            : error.code === "NETWORK_ERROR" || error.code === "TIMEOUT"
              ? "We couldn't send your request. Check your connection and try again."
              : "Something went wrong. Please try again.";
      return { ok: false, message, fieldErrors: error.fieldErrors.filter((f) => f.field !== "general") };
    }
  }

  // ─── Lifecycle ───────────────────────────────────────────────────────────

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener("keydown", this.onHostKeydown);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener("keydown", this.onHostKeydown);
    this.resizeObserver?.disconnect();
    this.unsubscribe?.();
    this.store?.destroy();
    this.renderer?.destroy();
    this.renderer = undefined;
    this.rendererKey = "";
    this.connectionKey = "";
    this.lightContainer?.remove();
    this.lightContainer = undefined;
  }

  protected override firstUpdated(): void {
    this.resizeObserver = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? this.clientWidth;
      if (Math.abs(width - this._width) > 1) this._width = width;
      this.renderer?.invalidateSize();
    });
    this.resizeObserver.observe(this);
    this._width = this.clientWidth;
  }

  protected override updated(changed: PropertyValues<this>): void {
    const r = this.resolved();
    void this.ensureRenderer(r);
    this.ensureConnection(r);
    if (r.ctaErrors.join("|") !== this.reportedConfigErrors) {
      this.reportedConfigErrors = r.ctaErrors.join("|");
      if (r.ctaErrors.length) {
        const error = new EngineError("CONFIG_INVALID", `Invalid CTA configuration: ${r.ctaErrors.join("; ")}`);
        // eslint-disable-next-line no-console
        console.warn(`[Plotisha Engine] ${error.message}`);
        emit(this, "plotisha-error", { code: error.code, message: error.message, error });
      }
    }
    if (changed.has("config") || changed.has("statusColors") || changed.has("selectable")) {
      this.renderer?.setStyle(this.rendererStyle(r));
      this.applyEmphasis();
    }
    if ((changed.has("selectedPlot") || changed.has("config")) && r.selectedPlot && this.store?.getState().status === "ready") {
      if (r.selectedPlot !== this.store.getState().selectedPlotId) this.requestSelect(r.selectedPlot, false);
    }
    const details = this.detailsView();
    this.detailsListeners.forEach((l) => l(details));
    const legend = this.legendView();
    this.legendListeners.forEach((l) => l(legend));
  }

  // ─── Configuration ───────────────────────────────────────────────────────

  private resolvedCache?: { inputs: unknown[]; value: Resolved };

  /**
   * The effective configuration. Cached until a property or attribute changes, so
   * renders, hover and keyboard updates don't re-parse JSON attributes or re-check CTAs.
   * (Assign a new `config` object to change it; edits inside the same object are not seen.)
   */
  private resolved(): Resolved {
    const inputs = [
      this.config, this.apiKey, this.project, this.endpoint, this.provider, this.selectedPlot,
      this.detailsLayout, this.detailsFields, this.legend, this.selectable, this.tileUrl,
      this.tileAttribution, this.googleApiKey, this.googleMapId, this.scrollWheelZoom,
      this.statusColors, this.ctas, this.currency, this.locale,
    ];
    const cached = this.resolvedCache;
    if (cached && cached.inputs.every((v, i) => v === inputs[i])) return cached.value;
    const value = this.computeResolved();
    this.resolvedCache = { inputs, value };
    return value;
  }

  private computeResolved(): Resolved {
    const c = this.config ?? {};
    const attrColors = parseJsonAttribute<Partial<Record<PlotStatus, string>>>("status-colors", this.statusColors ?? null);
    const attrCtas = parseJsonAttribute<CtaConfig[]>("ctas", this.ctas ?? null);
    const { ctas, errors } = validateCtas(c.ctas ?? attrCtas ?? []);
    const attrFields = this.detailsFields
      ? validDetailFields(this.detailsFields.split(",").map((s) => s.trim()))
      : undefined;
    return {
      apiKey: (c.apiKey ?? this.apiKey ?? "").trim(),
      project: (c.project ?? this.project ?? "").trim(),
      endpoint: c.endpoint ?? this.endpoint ?? undefined,
      provider: c.provider ?? this.provider ?? "osm",
      tiles: c.tiles
        ? { ...OSM_TILES, ...c.tiles }
        : this.tileUrl
          ? { ...OSM_TILES, url: this.tileUrl, attribution: this.tileAttribution ?? "" }
          : OSM_TILES,
      google: c.google ?? (this.googleApiKey ? { apiKey: this.googleApiKey, mapId: this.googleMapId } : undefined),
      view: { fit: "project", padding: 24, scrollWheelZoom: this.scrollWheelZoom, ...(c.view ?? {}) },
      statusColors: { ...(attrColors ?? {}), ...(c.statusColors ?? {}) },
      statusLabels: c.statusLabels ?? {},
      selectable: c.selectable ?? this.selectable ?? "all",
      selectedPlot: c.selectedPlot ?? this.selectedPlot,
      layout: c.details?.layout ?? this.detailsLayout ?? "auto",
      fields: validDetailFields(c.details?.fields) ?? attrFields ?? [],
      showImages: c.details?.showImages ?? true,
      currency: c.details?.currency ?? this.currency ?? "TZS",
      locale: c.details?.locale ?? this.locale ?? "en-TZ",
      ctas,
      ctaErrors: errors,
      legend: c.legend ?? this.legend,
    };
  }

  private rendererStyle(r: Resolved): RendererStyle {
    const fromCss: Partial<Record<PlotStatus, string>> = {};
    (["AVAILABLE", "RESERVED", "SOLD"] as PlotStatus[]).forEach((s) => {
      const v = cssVar(this, `--plotisha-status-${s.toLowerCase()}`);
      if (v) fromCss[s] = v;
    });
    const num = (name: string, fallback: number) => {
      const v = parseFloat(cssVar(this, name));
      return Number.isFinite(v) ? v : fallback;
    };
    return {
      statusColors: resolveStatusColors({ ...fromCss, ...r.statusColors }),
      plotOpacity: num("--plotisha-plot-opacity", 0.6),
      plotStroke: cssVar(this, "--plotisha-plot-stroke") || "#ffffff",
      selectedStroke: cssVar(this, "--plotisha-selected-stroke") || "#0f172a",
      selectedWidth: num("--plotisha-selected-width", 3),
      hoverStroke: cssVar(this, "--plotisha-hover-stroke") || "#0f172a",
      boundaryColor: cssVar(this, "--plotisha-boundary-color") || "#0284c7",
      dimmedOpacity: num("--plotisha-dimmed-opacity", 0.15),
    };
  }

  private async ensureRenderer(r: Resolved) {
    const key = JSON.stringify([r.provider, r.tiles, r.google, r.view]);
    if (key === this.rendererKey) return;
    this.rendererKey = key;
    this.renderer?.destroy();
    this.renderer = undefined;
    const factory = getRenderer(r.provider);
    if (!factory) {
      this.rendererFailed(
        new EngineError(
          "CONFIG_INVALID",
          r.provider === "google"
            ? 'provider="google" needs `import "@plotisha/engine-elements/google"` (or the plotisha-engine-google.js CDN file).'
            : `Unknown map provider "${r.provider}". Use "osm" or "google".`,
        ),
      );
      return;
    }
    const tileUrl = r.tiles.url.replace(/\{[^}]*\}/g, "x");
    if (r.provider !== "google" && !isSafeResourceUrl(tileUrl)) {
      this.rendererFailed(new EngineError("CONFIG_INVALID", "The tile URL must be an http(s) URL."));
      return;
    }
    await this.updateComplete;
    let container: HTMLElement;
    if (factory.lightDom) {
      this.lightContainer?.remove();
      this.lightContainer = document.createElement("div");
      this.lightContainer.slot = "plotisha-map-canvas";
      this.lightContainer.style.cssText = "position:absolute;inset:0;";
      this.appendChild(this.lightContainer);
      container = this.lightContainer;
    } else {
      this.lightContainer?.remove();
      this.lightContainer = undefined;
      container = this.renderRoot.querySelector(".map") as HTMLElement;
      container.replaceChildren();
    }
    try {
      const renderer = await factory.create({
        container,
        // Map libraries insert attribution as HTML: keep text and http(s) links only.
        tiles: { ...r.tiles, attribution: sanitizeAttribution(r.tiles.attribution) },
        google: r.google,
        view: r.view,
        style: this.rendererStyle(r),
        reducedMotion: typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches,
        onPlotClick: (id) => this.requestSelect(id, true),
        onPlotHover: (id) => this.store?.hover(id),
        onBackgroundClick: () => this.clearSelection(),
      });
      if (key !== this.rendererKey) return renderer.destroy();
      this.renderer = renderer;
      this._rendererError = null;
      this.syncRendererData(true);
    } catch (err) {
      this.rendererFailed(new EngineError("CONFIG_INVALID", String((err as Error)?.message ?? err)));
    }
  }

  private ensureConnection(r: Resolved) {
    const key = `${r.apiKey}|${r.project}|${r.endpoint ?? ""}`;
    if (key === this.connectionKey) return;
    this.connectionKey = key;
    this.unsubscribe?.();
    this.store?.destroy();
    this.store = undefined;
    this._state = null;
    if (!r.apiKey || !r.project) {
      this.configFailed(
        new EngineError("CONFIG_INVALID", "Set the api-key (a publishable pk_ key) and project attributes to show plots."),
      );
      return;
    }
    try {
      this.client = createEngineClient({ apiKey: r.apiKey, endpoint: r.endpoint });
    } catch (err) {
      this.configFailed(err as EngineError);
      return;
    }
    this._configError = null;
    this.submitter = createInquirySubmitter(this.client);
    this.store = createProjectStore({ client: this.client, project: r.project });
    this.unsubscribe = this.store.subscribe((s, prev) => this.onStoreChange(s, prev));
    void this.store.load();
  }

  private configFailed(error: EngineError) {
    this._configError = error;
    emit(this, "plotisha-error", { code: error.code, message: error.message, error });
  }

  private rendererFailed(error: EngineError) {
    this._rendererError = error;
    emit(this, "plotisha-error", { code: error.code, message: error.message, error });
  }

  // ─── Store → map ─────────────────────────────────────────────────────────

  private onStoreChange(s: ProjectState, prev: ProjectState) {
    // Hover only restyles the map; skipping the element update keeps pointer moves cheap.
    if (!hoverOnlyChange(s, prev)) this._state = s;
    if (s.status === "ready" && (prev.status !== "ready" || s.map !== prev.map)) {
      this.syncRendererData(true);
      emit(this, "plotisha-ready", { project: s.project!, counts: s.counts });
      const r = this.resolved();
      if (r.selectedPlot && r.selectedPlot !== s.selectedPlotId) this.requestSelect(r.selectedPlot, false);
    }
    if (s.status === "error" && prev.status !== "error" && s.error) {
      emit(this, "plotisha-error", { code: s.error.code, message: s.error.message, error: s.error });
    }
    if (s.selectedPlotId !== prev.selectedPlotId) {
      this.renderer?.setSelected(s.selectedPlotId, { focus: Boolean(s.selectedPlotId), inset: this.detailsInset() });
      if (s.selectedPlotId) {
        const p = this.store?.getPlot(s.selectedPlotId);
        if (p) this.announce(`${this.describePlot(p)} selected.`);
        if (this.focusDetailsOnSelect) {
          this.focusDetailsOnSelect = false;
          void this.updateComplete.then(() => {
            (this.renderRoot.querySelector("plotisha-plot-details") as PlotishaPlotDetails | null)?.focusTitle();
          });
        }
      }
    }
    if (s.hoveredPlotId !== prev.hoveredPlotId) this.renderer?.setHovered(s.hoveredPlotId);
    if (s.visiblePlots !== prev.visiblePlots) this.applyEmphasis();
  }

  private syncRendererData(fit: boolean) {
    const s = this.store?.getState();
    if (!this.renderer || !s || s.status !== "ready") return;
    this.renderer.setData(s.boundary, s.plots);
    this.applyEmphasis();
    this.renderer.setSelected(s.selectedPlotId, { focus: false });
    if (fit && this.resolved().view.fit !== "none") this.fitProject();
  }

  private applyEmphasis() {
    const s = this.store?.getState();
    if (!this.renderer || !s || s.status !== "ready") return;
    const selectable = this.resolved().selectable;
    const filtered = s.visiblePlots.length !== s.plots.length;
    if (!filtered && selectable === "all") return this.renderer.setEmphasis(null);
    const ids = new Set(
      s.visiblePlots.filter((p) => selectable === "all" || p.properties.status === "AVAILABLE").map((p) => p.id),
    );
    this.renderer.setEmphasis(ids);
  }

  private requestSelect(plotId: string, fromPointer: boolean) {
    const s = this.store?.getState();
    const feature = s?.status === "ready" ? this.store!.getPlot(plotId) : undefined;
    if (!s || !feature) return;
    if (this.resolved().selectable === "available" && feature.properties.status !== "AVAILABLE") {
      this.announce(`${this.describePlot(feature)}. This plot cannot be selected.`);
      return;
    }
    if (plotId === s.selectedPlotId) return;
    const plot: PlotRef = { ...feature.properties, details: null };
    if (!emit(this, "plotisha-plot-select", { plotId, plot }, true)) return;
    const active = (this.shadowRoot?.activeElement ?? document.activeElement) as HTMLElement | null;
    if (!s.selectedPlotId) this.lastFocus = active && active !== document.body ? active : null;
    this.focusDetailsOnSelect = fromPointer || Boolean(active);
    this.store!.select(plotId);
  }

  // ─── Views ───────────────────────────────────────────────────────────────

  /** Space the details panel or sheet covers, so the selected plot stays visible. */
  private detailsInset() {
    const layout = this.layout(this.resolved());
    const none = { top: 0, right: 0, bottom: 0, left: 0 };
    if (layout === "panel") return { ...none, right: Math.min(360, this.clientWidth * 0.5) };
    if (layout === "sheet") return { ...none, bottom: Math.round(this.clientHeight * 0.55) };
    return none;
  }

  private plotRef(): PlotRef | null {
    const s = this.store?.getState();
    const f = s?.selectedPlotId ? this.store!.getPlot(s.selectedPlotId) : undefined;
    return f ? { ...f.properties, details: s!.detail.plot } : null;
  }

  private layout(r: Resolved): "panel" | "sheet" | "none" {
    if (r.layout === "none") return "none";
    if (r.layout === "panel" || r.layout === "sheet") return r.layout;
    return this._width && this._width < SHEET_BREAKPOINT ? "sheet" : "panel";
  }

  private detailsView(): PlotDetailsView {
    const r = this.resolved();
    const s = this.store?.getState();
    const f = s?.selectedPlotId ? this.store!.getPlot(s.selectedPlotId) : undefined;
    const layout = this.layout(r);
    return {
      plot: f?.properties ?? null,
      detail: s?.detail ?? { status: "idle", plot: null, error: null },
      project: s?.project ?? null,
      ctas: r.ctas,
      fields: r.fields,
      showImages: r.showImages,
      statusColors: r.statusColors,
      statusLabels: r.statusLabels,
      currency: r.currency,
      locale: r.locale,
      layout: layout === "none" ? "panel" : layout,
    };
  }

  private legendView(): LegendView {
    const r = this.resolved();
    return { counts: this.store?.getState().counts ?? null, statusColors: r.statusColors, statusLabels: r.statusLabels };
  }

  private describePlot(p: PlotFeature): string {
    const r = this.resolved();
    const label = resolveStatusLabels(r.statusLabels)[p.properties.status];
    const price = p.properties.price != null ? `, ${formatPrice(p.properties.price, { currency: r.currency, locale: r.locale })}` : "";
    return `${plotTitle(p.properties)}, ${label}${price}`;
  }

  private announce(text: string) {
    this._announcement = "";
    void this.updateComplete.then(() => (this._announcement = text));
  }

  // ─── Keyboard ────────────────────────────────────────────────────────────

  private onHostKeydown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && this.store?.getState().selectedPlotId) {
      e.stopPropagation();
      this.clearSelection();
    }
  };

  private onListKeydown(e: KeyboardEvent) {
    const plots = this.store?.getState().visiblePlots ?? [];
    if (!plots.length) return;
    let i = this._activeIndex;
    switch (e.key) {
      case "ArrowDown":
      case "ArrowRight":
        i = Math.min(plots.length - 1, i + 1);
        break;
      case "ArrowUp":
      case "ArrowLeft":
        i = Math.max(0, i - 1);
        break;
      case "Home":
        i = 0;
        break;
      case "End":
        i = plots.length - 1;
        break;
      case "PageDown":
        i = Math.min(plots.length - 1, i + 10);
        break;
      case "PageUp":
        i = Math.max(0, i - 10);
        break;
      case "Enter":
      case " ":
        if (i >= 0) {
          e.preventDefault();
          this.requestSelect(plots[i].id, true);
        }
        return;
      default:
        return;
    }
    e.preventDefault();
    this._activeIndex = i;
    this.store?.hover(plots[i].id);
  }

  private onListFocus() {
    const plots = this.store?.getState().visiblePlots ?? [];
    if (this._activeIndex < 0 && plots.length) {
      const selected = this.store?.getState().selectedPlotId;
      const index = selected ? plots.findIndex((p) => p.id === selected) : 0;
      this._activeIndex = Math.max(0, index);
      this.store?.hover(plots[this._activeIndex].id);
    }
  }

  // ─── Render ──────────────────────────────────────────────────────────────

  private renderOverlay(r: Resolved) {
    const s = this._state;
    const error = this._configError ?? this._rendererError ?? (s?.status === "error" ? s.error : null);
    if (error) {
      const isDevKey = r.apiKey.startsWith("pk_test_") || r.apiKey.startsWith("pe_test_") || error.code === "CONFIG_INVALID";
      return html`<div class="overlay" part="overlay">
        <div class="card" role="alert">
          <strong>Plots could not be loaded</strong>
          <span>${isDevKey ? error.message : "Please try again in a moment."}</span>
          ${isDevKey ? html`<code>${error.code}</code>` : nothing}
          ${s?.status === "error" && error.retryable
            ? html`<button class="cta outline" type="button" @click=${() => this.refresh()}>Try again</button>`
            : nothing}
        </div>
      </div>`;
    }
    if (!s || s.status === "loading" || s.status === "idle") {
      return html`<div class="overlay" part="overlay">
        <span class="pill" role="status"><span class="spinner" aria-hidden="true"></span>Loading plots…</span>
      </div>`;
    }
    return nothing;
  }

  override render() {
    const r = this.resolved();
    const s = this._state;
    const ready = s?.status === "ready";
    const plots = ready ? s!.visiblePlots : [];
    const active = this._activeIndex >= 0 ? plots[this._activeIndex] : undefined;
    const layout = this.layout(r);
    const view = this.detailsView();
    const projectName = s?.project?.name ?? "this project";

    return html`
      <div class="frame" part="frame" aria-busy=${ready ? "false" : "true"}>
        <div class="map" part="map" role="region" aria-label="Map of plots in ${projectName}"></div>
        <slot name="plotisha-map-canvas"></slot>
        ${ready
          ? html`<div class="browse">
              <div
                role="listbox"
                tabindex="0"
                aria-label="Plots in ${projectName}. Use the arrow keys to move, Enter to open a plot, Escape to close."
                aria-activedescendant=${active ? `pe-opt-${active.id}` : nothing}
                @keydown=${this.onListKeydown}
                @focus=${this.onListFocus}
                @blur=${() => this.store?.hover(null)}
              >
                ${plots.map(
                  (p, i) => html`<div
                    role="option"
                    id="pe-opt-${p.id}"
                    aria-selected=${p.id === s!.selectedPlotId ? "true" : "false"}
                    aria-posinset=${i + 1}
                    aria-setsize=${plots.length}
                  >
                    ${this.describePlot(p)}
                  </div>`,
                )}
                <span class="hint" aria-hidden="true">${active ? this.describePlot(active) : "Plots"}</span>
              </div>
            </div>`
          : nothing}
        ${r.legend && ready
          ? html`<plotisha-legend class="legend" .view=${this.legendView()}></plotisha-legend>`
          : nothing}
        ${layout !== "none" && view.plot
          ? html`<div class="details ${layout}" part="details">
              <plotisha-plot-details .view=${view} .host=${this as PlotDetailsHost}></plotisha-plot-details>
            </div>`
          : nothing}
        ${this.renderOverlay(r)}
        <div class="sr-only" aria-live="polite" aria-atomic="true">${this._announcement}</div>
      </div>
    `;
  }
}

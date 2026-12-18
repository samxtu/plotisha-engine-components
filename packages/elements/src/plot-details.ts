import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import {
  ctasForStatus,
  formatArea,
  formatPrice,
  plotTitle,
  isSafeCssColor,
  isSafeResourceUrl,
  resolveLinkHref,
  resolveStatusColors,
  resolveStatusLabels,
  type CtaConfig,
  type InquiryFormValues,
  type PlotDetailState,
  type PlotFeatureProperties,
  type PlotStatus,
  type ProjectSummary,
} from "@plotisha/engine-core";
import { DEFAULT_DETAIL_FIELDS, type DetailField } from "./config";
import type { InquirySubmitResult, PlotishaInquiryForm } from "./inquiry-form";
import { buttons, shared, tokens } from "./styles";

/** What a host (normally `<plotisha-map>`) gives the details element. */
export interface PlotDetailsView {
  plot: PlotFeatureProperties | null;
  detail: PlotDetailState;
  project: ProjectSummary | null;
  ctas: CtaConfig[];
  fields: DetailField[];
  showImages: boolean;
  statusColors: Partial<Record<PlotStatus, string>>;
  statusLabels: Partial<Record<PlotStatus, string>>;
  currency: string;
  locale: string;
  layout: "panel" | "sheet";
}

export type CtaOutcome = "form" | "proceed" | "done" | "prevented";

export interface PlotDetailsHost {
  /** Subscribe to view changes; returns an unsubscribe function. */
  attachDetails(listener: (view: PlotDetailsView) => void): () => void;
  clearSelection(): void;
  /**
   * Runs a CTA (dispatches plotisha-cta-click). Returns "form" to open the
   * built-in inquiry form, "proceed" to follow a link, "done" when the page
   * handles it, or "prevented" when a listener called preventDefault().
   */
  activateCta(ctaId: string): CtaOutcome;
  submitInquiryForCta(ctaId: string, values: InquiryFormValues): Promise<InquirySubmitResult>;
}

/**
 * Details of the selected plot: title, status, images, configured fields and
 * CTA buttons. `<plotisha-map>` renders one inside the map (panel on wide
 * containers, bottom sheet on narrow ones). To show it elsewhere on the page,
 * set the map's details layout to "none" and add
 * `<plotisha-plot-details for="MAP_ELEMENT_ID">`.
 *
 * @csspart panel - The details container.
 * @csspart title - The plot title.
 * @csspart status - The status chip.
 * @csspart images - The image strip.
 * @csspart field - Each field row.
 * @csspart cta - Every CTA button.
 * @csspart cta-primary - Primary CTA buttons.
 * @csspart cta-secondary - Secondary, outline and ghost CTA buttons.
 * @csspart close - The close button.
 */
export class PlotishaPlotDetails extends LitElement {
  static override properties = {
    for: { type: String },
    view: { attribute: false },
    host: { attribute: false },
    _formCtaId: { state: true },
  };

  static override styles = [
    tokens,
    shared,
    buttons,
    css`
      :host {
        display: block;
      }
      :host([hidden]) {
        display: none;
      }
      .panel {
        background: var(--_panel-bg);
        color: var(--_panel-text);
        border-radius: var(--_radius);
        padding: var(--_space);
        display: grid;
        gap: 12px;
      }
      header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
      }
      h2 {
        margin: 0;
        font-size: 1.15em;
        line-height: 1.3;
      }
      h2:focus {
        outline: none;
      }
      .project {
        margin: 2px 0 0;
        color: var(--_panel-muted);
        font-size: 0.9em;
      }
      .status {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin-top: 6px;
        padding: 3px 10px;
        border-radius: 999px;
        font-weight: 600;
        font-size: 0.85em;
        background: color-mix(in srgb, var(--status-color) 14%, transparent);
        color: var(--_panel-text);
      }
      .dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: var(--status-color);
      }
      .images {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        scroll-snap-type: x mandatory;
        margin: 0 calc(var(--_space) * -1);
        padding: 0 var(--_space);
      }
      .images img {
        flex: 0 0 auto;
        width: 82%;
        max-width: 280px;
        aspect-ratio: 4 / 3;
        object-fit: cover;
        border-radius: calc(var(--_radius) * 0.66);
        scroll-snap-align: start;
        background: #e2e8f0;
      }
      .images img:only-child {
        width: 100%;
        max-width: none;
      }
      dl {
        margin: 0;
        display: grid;
        gap: 0;
      }
      .row {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        padding: 8px 0;
        border-bottom: 1px solid var(--_panel-border);
      }
      .row:last-child {
        border-bottom: 0;
      }
      dt {
        color: var(--_panel-muted);
      }
      dd {
        margin: 0;
        font-weight: 600;
        text-align: right;
      }
      .price dd {
        font-size: 1.1em;
      }
      .ctas {
        display: grid;
        gap: 8px;
      }
      .skeleton {
        height: 14px;
        border-radius: 6px;
        background: linear-gradient(90deg, #e2e8f0, #f1f5f9, #e2e8f0);
        background-size: 200% 100%;
        animation: shimmer 1.2s ease-in-out infinite;
      }
      @keyframes shimmer {
        to {
          background-position: -200% 0;
        }
      }
      .note {
        margin: 0;
        color: var(--_panel-muted);
        font-size: 0.85em;
      }
    `,
  ];

  /** id of the `<plotisha-map>` to follow when placed outside it. */
  for?: string;
  view?: PlotDetailsView;
  host?: PlotDetailsHost;
  private _formCtaId: string | null = null;
  private detach?: () => void;
  private lastPlotId: string | null = null;

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.for) queueMicrotask(() => this.attachToMap());
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.detach?.();
    this.detach = undefined;
  }

  private attachToMap() {
    if (!this.for || this.detach) return;
    const root = this.getRootNode() as Document | ShadowRoot;
    const map = (root.getElementById?.(this.for) ?? document.getElementById(this.for)) as unknown as PlotDetailsHost | null;
    if (!map || typeof map.attachDetails !== "function") {
      // eslint-disable-next-line no-console
      console.warn(`[Plotisha Engine] <plotisha-plot-details for="${this.for}">: no <plotisha-map> with that id.`);
      return;
    }
    this.host = map;
    this.detach = map.attachDetails((view) => {
      this.view = view;
    });
  }

  /** Moves focus to the plot title (after a selection). */
  focusTitle(): void {
    (this.renderRoot.querySelector("h2") as HTMLElement | null)?.focus();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("view")) {
      const id = this.view?.plot?.id ?? null;
      if (id !== this.lastPlotId) {
        this.lastPlotId = id;
        this._formCtaId = null;
      }
    }
  }

  private onCta(cta: CtaConfig) {
    if (!this.host) return;
    const outcome = this.host.activateCta(cta.id);
    if (outcome === "form") {
      this._formCtaId = cta.id;
      void this.updateComplete.then(() => {
        const form = this.renderRoot.querySelector("plotisha-inquiry-form") as PlotishaInquiryForm | null;
        form?.reset();
        void form?.updateComplete.then(() => form.focus());
      });
    }
  }

  private closeForm = () => {
    const ctaId = this._formCtaId;
    this._formCtaId = null;
    void this.updateComplete.then(() => {
      (this.renderRoot.querySelector(`[data-cta="${ctaId}"]`) as HTMLElement | null)?.focus();
    });
  };

  private field(name: DetailField, view: PlotDetailsView) {
    const plot = view.plot!;
    const d = view.detail.plot;
    const loading = view.detail.status === "loading";
    const fmt = { currency: view.currency, locale: view.locale };
    const row = (label: string, value: unknown, cls = "") =>
      html`<div class="row ${cls}" part="field"><dt>${label}</dt><dd>${value}</dd></div>`;
    switch (name) {
      case "price":
        return row("Price", formatPrice(plot.price, fmt), "price");
      case "areaSize":
        return row("Size", formatArea(plot.areaSize ?? d?.calculatedAreaSize ?? null, { locale: view.locale }));
      case "calculatedAreaSize":
        return d?.calculatedAreaSize != null ? row("Measured size", formatArea(d.calculatedAreaSize, { locale: view.locale })) : nothing;
      case "plotUsage":
        return plot.plotUsage ? row("Use", plot.plotUsage) : nothing;
      case "plotNumber":
        return row("Plot", plot.plotNumber);
      case "blockNumber":
        return plot.blockNumber ? row("Block", plot.blockNumber) : nothing;
      case "status":
        return row("Status", resolveStatusLabels(view.statusLabels)[plot.status]);
      case "location": {
        const location =
          d?.location ||
          (view.project ? [view.project.location, view.project.ward, view.project.district, view.project.region].filter(Boolean).join(", ") : "");
        if (loading && !location) return html`<div class="row" part="field"><dt>Location</dt><dd><div class="skeleton" style="width:120px"></div></dd></div>`;
        return location ? row("Location", location) : nothing;
      }
      case "project":
        return view.project ? row("Project", view.project.name) : nothing;
      case "paymentTemplate": {
        const t = d?.paymentTemplate;
        if (!t || (!t.downPayment && !t.installmentAmount)) return nothing;
        const parts = [
          t.downPayment ? `${formatPrice(t.downPayment, fmt)} down` : "",
          t.installmentAmount && t.numberOfInstallments
            ? `${t.numberOfInstallments} × ${formatPrice(t.installmentAmount, fmt)}${t.installmentFrequency ? ` ${t.installmentFrequency.toLowerCase()}` : ""}`
            : "",
        ].filter(Boolean);
        return row("Payment plan", parts.join(", then "));
      }
      default:
        return nothing;
    }
  }

  private images(view: PlotDetailsView) {
    const images = (view.detail.plot?.images ?? []).filter((img) => isSafeResourceUrl(img.thumbnailUrl || img.url));
    if (!view.showImages || !images.length) return nothing;
    const sorted = [...images].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
    const title = view.plot ? plotTitle(view.plot) : "Plot";
    return html`<div class="images" part="images" role="group" aria-label="Photos of ${title}">
      ${sorted.map(
        (img, i) => html`<img src=${img.thumbnailUrl || img.url} alt="${title}, photo ${i + 1} of ${sorted.length}" loading="lazy" decoding="async" />`,
      )}
    </div>`;
  }

  private ctaButton(cta: CtaConfig, view: PlotDetailsView) {
    const variant = cta.variant ?? "primary";
    const style = [
      isSafeCssColor(cta.color) ? `--cta-bg:${cta.color}` : "",
      isSafeCssColor(cta.textColor) ? `--cta-fg:${cta.textColor}` : "",
    ]
      .filter(Boolean)
      .join(";");
    const part = `cta ${variant === "primary" ? "cta-primary" : "cta-secondary"}`;
    const plot = view.plot!;
    if (cta.action.type === "link") {
      const href = resolveLinkHref(cta.action.href, {
        plotId: plot.id,
        plotNumber: plot.plotNumber,
        blockNumber: plot.blockNumber,
        projectId: view.project?.id,
        projectSlug: view.project?.slug,
      });
      const target = cta.action.target ?? "_self";
      return html`<a
        class="cta ${variant}"
        part=${part}
        data-cta=${cta.id}
        style=${style}
        href=${href}
        target=${target}
        rel=${target === "_blank" ? "noopener noreferrer" : nothing}
        @click=${(e: Event) => {
          if (this.host?.activateCta(cta.id) === "prevented") e.preventDefault();
        }}
        >${cta.label}</a
      >`;
    }
    return html`<button class="cta ${variant}" part=${part} type="button" data-cta=${cta.id} style=${style} @click=${() => this.onCta(cta)}>
      ${cta.label}
    </button>`;
  }

  override render() {
    const view = this.view;
    if (!view?.plot) return nothing;
    const plot = view.plot;
    const colors = resolveStatusColors(view.statusColors);
    const labels = resolveStatusLabels(view.statusLabels);
    const fields = (view.fields?.length ? view.fields : DEFAULT_DETAIL_FIELDS).filter((f) => f !== "images");
    const showImages = view.showImages && (view.fields?.length ? view.fields.includes("images") : true);
    const ctas = ctasForStatus(view.ctas, plot.status);
    const formCta = this._formCtaId ? ctas.find((c) => c.id === this._formCtaId) : undefined;
    const title = plotTitle(plot);

    return html`
      <section class="panel" part="panel" aria-labelledby="pe-title">
        <header>
          <div>
            <h2 id="pe-title" part="title" tabindex="-1">${title}</h2>
            ${view.project ? html`<p class="project">${view.project.name}</p>` : nothing}
            <span class="status" part="status" style="--status-color:${colors[plot.status]}">
              <span class="dot" aria-hidden="true"></span>${labels[plot.status]}
            </span>
          </div>
          <button class="icon-button" part="close" type="button" aria-label="Close plot details" @click=${() => this.host?.clearSelection()}>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.3 5.71 12 12.01l-6.3-6.3-1.41 1.41 6.3 6.3-6.3 6.29 1.41 1.42 6.3-6.3 6.29 6.3 1.42-1.42-6.3-6.29 6.3-6.3z"/></svg>
          </button>
        </header>
        ${showImages ? this.images({ ...view, showImages }) : nothing}
        <dl>${fields.map((f) => this.field(f, view))}</dl>
        ${view.detail.status === "error" ? html`<p class="note" role="status">More details could not be loaded.</p>` : nothing}
        ${formCta && this.host
          ? html`<plotisha-inquiry-form
              .cta=${formCta}
              plot-label=${title}
              .submitHandler=${(values: InquiryFormValues) => this.host!.submitInquiryForCta(formCta.id, values)}
              @plotisha-form-close=${this.closeForm}
            ></plotisha-inquiry-form>`
          : ctas.length
            ? html`<div class="ctas">${ctas.map((c) => this.ctaButton(c, view))}</div>`
            : nothing}
      </section>
    `;
  }
}

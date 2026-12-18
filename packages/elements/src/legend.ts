import { LitElement, css, html, nothing } from "lit";
import {
  PLOT_STATUSES,
  resolveStatusColors,
  resolveStatusLabels,
  type PlotStats,
  type PlotStatus,
} from "@plotisha/engine-core";
import { shared, tokens } from "./styles";

export interface LegendView {
  counts: PlotStats | null;
  statusColors: Partial<Record<PlotStatus, string>>;
  statusLabels: Partial<Record<PlotStatus, string>>;
}

export interface LegendHost {
  attachLegend(listener: (view: LegendView) => void): () => void;
}

const COUNT_KEY: Record<PlotStatus, keyof PlotStats> = { AVAILABLE: "available", RESERVED: "reserved", SOLD: "sold" };

/**
 * Status colours with plot counts. Shown inside the map with the `legend`
 * attribute, or anywhere with `<plotisha-legend for="MAP_ELEMENT_ID">`.
 *
 * @csspart legend - The legend list.
 */
export class PlotishaLegend extends LitElement {
  static override properties = {
    for: { type: String },
    view: { attribute: false },
  };

  static override styles = [
    tokens,
    shared,
    css`
      :host {
        display: block;
      }
      ul {
        list-style: none;
        margin: 0;
        padding: 6px 10px;
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        background: var(--_panel-bg);
        color: var(--_panel-text);
        border-radius: var(--_radius);
        font-size: 0.85em;
      }
      li {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .swatch {
        width: 12px;
        height: 12px;
        border-radius: 3px;
        background: var(--c);
        border: 1px solid rgba(15, 23, 42, 0.25);
      }
      .count {
        color: var(--_panel-muted);
      }
    `,
  ];

  for?: string;
  view?: LegendView;
  private detach?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.for) {
      queueMicrotask(() => {
        const root = this.getRootNode() as Document | ShadowRoot;
        const map = (root.getElementById?.(this.for!) ?? document.getElementById(this.for!)) as unknown as LegendHost | null;
        if (map && typeof map.attachLegend === "function") this.detach = map.attachLegend((v) => (this.view = v));
      });
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.detach?.();
  }

  override render() {
    if (!this.view) return nothing;
    const colors = resolveStatusColors(this.view.statusColors);
    const labels = resolveStatusLabels(this.view.statusLabels);
    const counts = this.view.counts;
    return html`<ul part="legend" aria-label="Plot status legend">
      ${PLOT_STATUSES.map(
        (s) => html`<li>
          <span class="swatch" style="--c:${colors[s]}" aria-hidden="true"></span>${labels[s]}
          ${counts ? html`<span class="count">${counts[COUNT_KEY[s]]}</span>` : nothing}
        </li>`,
      )}
    </ul>`;
  }
}

/**
 * @plotisha/engine-elements — Web Components for Plotisha Engine.
 *
 *   import "@plotisha/engine-elements";
 *   <plotisha-map api-key="pk_test_…" project="your-project-slug"></plotisha-map>
 */
import { PlotishaInquiryForm } from "./inquiry-form";
import { PlotishaLegend } from "./legend";
import { PlotishaMap } from "./map";
import { PlotishaPlotDetails } from "./plot-details";
import type { PlotishaEventMap } from "./events";

export const VERSION = "0.1.1";

const define = (name: string, ctor: CustomElementConstructor) => {
  if (typeof customElements !== "undefined" && !customElements.get(name)) customElements.define(name, ctor);
};

define("plotisha-inquiry-form", PlotishaInquiryForm);
define("plotisha-legend", PlotishaLegend);
define("plotisha-plot-details", PlotishaPlotDetails);
define("plotisha-map", PlotishaMap);

export { PlotishaInquiryForm, PlotishaLegend, PlotishaMap, PlotishaPlotDetails };
export type { InquirySubmitResult } from "./inquiry-form";
export type { LegendView } from "./legend";
export type { CtaOutcome, PlotDetailsView } from "./plot-details";
export {
  DEFAULT_DETAIL_FIELDS,
  DETAIL_FIELDS,
  OSM_TILES,
  type DetailField,
  type DetailsConfig,
  type DetailsLayout,
  type GoogleConfig,
  type MapProvider,
  type PlotishaMapConfig,
  type TileConfig,
  type ViewConfig,
} from "./config";
export {
  PlotishaEvents,
  type PlotRef,
  type PlotishaCtaClickDetail,
  type PlotishaErrorDetail,
  type PlotishaEventMap,
  type PlotishaInquiryErrorDetail,
  type PlotishaInquirySubmitDetail,
  type PlotishaInquirySuccessDetail,
  type PlotishaPlotDeselectDetail,
  type PlotishaPlotSelectDetail,
  type PlotishaReadyDetail,
} from "./events";
export { registerRenderer, type MapRenderer, type RendererFactory, type RendererOptions, type RendererStyle } from "./renderer";
export type { CtaAction, CtaConfig, CtaVariant, PlotStatus, InquiryType } from "@plotisha/engine-core";

declare global {
  interface HTMLElementTagNameMap {
    "plotisha-map": PlotishaMap;
    "plotisha-plot-details": PlotishaPlotDetails;
    "plotisha-inquiry-form": PlotishaInquiryForm;
    "plotisha-legend": PlotishaLegend;
  }
  interface HTMLElementEventMap extends PlotishaEventMap {}
}

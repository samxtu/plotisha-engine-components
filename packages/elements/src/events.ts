import type {
  CtaConfig,
  EngineError,
  FieldError,
  Inquiry,
  InquiryInput,
  PlotDetail,
  PlotFeatureProperties,
  PlotStats,
  ProjectSummary,
} from "@plotisha/engine-core";

/** Event names dispatched by `<plotisha-map>`. All bubble and cross shadow roots. */
export const PlotishaEvents = {
  ready: "plotisha-ready",
  error: "plotisha-error",
  plotSelect: "plotisha-plot-select",
  plotDeselect: "plotisha-plot-deselect",
  ctaClick: "plotisha-cta-click",
  inquirySubmit: "plotisha-inquiry-submit",
  inquirySuccess: "plotisha-inquiry-success",
  inquiryError: "plotisha-inquiry-error",
} as const;

/** The selected plot as events report it. */
export interface PlotRef extends PlotFeatureProperties {
  /** Full details once loaded (images, location, payment plan); null until then. */
  details: PlotDetail | null;
}

export interface PlotishaReadyDetail {
  project: ProjectSummary;
  counts: PlotStats;
}

export interface PlotishaErrorDetail {
  code: EngineError["code"];
  message: string;
  error: EngineError;
}

export interface PlotishaPlotSelectDetail {
  plotId: string;
  plot: PlotRef;
}

export interface PlotishaPlotDeselectDetail {
  plotId: string;
}

export interface PlotishaCtaClickDetail {
  ctaId: string;
  cta: CtaConfig;
  plot: PlotRef;
}

export interface PlotishaInquirySubmitDetail {
  ctaId: string;
  plot: PlotRef;
  input: InquiryInput;
}

export interface PlotishaInquirySuccessDetail {
  ctaId: string;
  plot: PlotRef;
  inquiry: Inquiry;
}

export interface PlotishaInquiryErrorDetail {
  ctaId: string;
  plot: PlotRef;
  error: EngineError;
  fieldErrors: FieldError[];
}

export interface PlotishaEventMap {
  "plotisha-ready": CustomEvent<PlotishaReadyDetail>;
  "plotisha-error": CustomEvent<PlotishaErrorDetail>;
  "plotisha-plot-select": CustomEvent<PlotishaPlotSelectDetail>;
  "plotisha-plot-deselect": CustomEvent<PlotishaPlotDeselectDetail>;
  "plotisha-cta-click": CustomEvent<PlotishaCtaClickDetail>;
  "plotisha-inquiry-submit": CustomEvent<PlotishaInquirySubmitDetail>;
  "plotisha-inquiry-success": CustomEvent<PlotishaInquirySuccessDetail>;
  "plotisha-inquiry-error": CustomEvent<PlotishaInquiryErrorDetail>;
}

/** Dispatches a bubbling, composed event. Returns false when a listener called preventDefault(). */
export function emit<K extends keyof PlotishaEventMap>(
  target: EventTarget,
  name: K,
  detail: PlotishaEventMap[K]["detail"],
  cancelable = false,
): boolean {
  return target.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true, cancelable }));
}

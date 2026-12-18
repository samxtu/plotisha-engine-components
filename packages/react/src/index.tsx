"use client";
/**
 * @plotisha/engine-react — React wrappers for the Plotisha Engine Web Components.
 * The elements load in the browser only, so this works with SSR (Next.js,
 * Remix, Gatsby) without extra setup.
 */
import {
  createElement,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  type CSSProperties,
  type ForwardedRef,
} from "react";
import type {
  DetailsLayout,
  MapProvider,
  PlotishaCtaClickDetail,
  PlotishaErrorDetail,
  PlotishaInquiryErrorDetail,
  PlotishaInquirySubmitDetail,
  PlotishaInquirySuccessDetail,
  PlotishaMap as PlotishaMapElement,
  PlotishaMapConfig,
  PlotishaPlotDeselectDetail,
  PlotishaPlotSelectDetail,
  PlotishaReadyDetail,
} from "@plotisha/engine-elements";

export type {
  CtaAction,
  CtaConfig,
  DetailField,
  DetailsLayout,
  MapProvider,
  PlotishaMapConfig,
  PlotRef,
  PlotStatus,
} from "@plotisha/engine-elements";
export type { PlotishaMapElement };

export const VERSION = "0.1.1";

let elementsLoading: Promise<unknown> | null = null;
let googleLoading: Promise<unknown> | null = null;

/** Loads and registers the custom elements (browser only). Called for you by the components. */
export function loadPlotishaElements(options: { google?: boolean } = {}): Promise<unknown> {
  if (typeof window === "undefined") return Promise.resolve();
  elementsLoading ??= import("@plotisha/engine-elements");
  if (options.google) googleLoading ??= elementsLoading.then(() => import("@plotisha/engine-elements/google"));
  return options.google ? (googleLoading as Promise<unknown>) : elementsLoading;
}

type Handler<D> = (event: CustomEvent<D>) => void;

export interface PlotishaMapProps {
  /** Publishable key: pk_test_… while building, pk_live_… on your live site. */
  apiKey?: string;
  /** Project id or slug. */
  project?: string;
  endpoint?: string;
  provider?: MapProvider;
  /** Your own Google Maps key (provider="google"). */
  googleApiKey?: string;
  googleMapId?: string;
  selectedPlot?: string;
  detailsLayout?: DetailsLayout;
  legend?: boolean;
  scrollWheelZoom?: boolean;
  /** Full configuration (CTAs, colours, fields…). Wins over the individual props. */
  config?: PlotishaMapConfig;
  id?: string;
  className?: string;
  style?: CSSProperties;
  onReady?: Handler<PlotishaReadyDetail>;
  onError?: Handler<PlotishaErrorDetail>;
  onPlotSelect?: Handler<PlotishaPlotSelectDetail>;
  onPlotDeselect?: Handler<PlotishaPlotDeselectDetail>;
  onCtaClick?: Handler<PlotishaCtaClickDetail>;
  onInquirySubmit?: Handler<PlotishaInquirySubmitDetail>;
  onInquirySuccess?: Handler<PlotishaInquirySuccessDetail>;
  onInquiryError?: Handler<PlotishaInquiryErrorDetail>;
}

const EVENTS = {
  onReady: "plotisha-ready",
  onError: "plotisha-error",
  onPlotSelect: "plotisha-plot-select",
  onPlotDeselect: "plotisha-plot-deselect",
  onCtaClick: "plotisha-cta-click",
  onInquirySubmit: "plotisha-inquiry-submit",
  onInquirySuccess: "plotisha-inquiry-success",
  onInquiryError: "plotisha-inquiry-error",
} as const;

type EventProp = keyof typeof EVENTS;

/**
 * `<plotisha-map>` for React. Use a ref for the element's methods:
 * selectPlot(id), clearSelection(), fitProject(), refresh(), getState().
 */
export const PlotishaMap = forwardRef(function PlotishaMap(
  props: PlotishaMapProps,
  ref: ForwardedRef<PlotishaMapElement | null>,
) {
  const element = useRef<PlotishaMapElement | null>(null);
  const handlers = useRef<PlotishaMapProps>(props);
  handlers.current = props;
  useImperativeHandle(ref, () => element.current as PlotishaMapElement, []);

  useEffect(() => {
    void loadPlotishaElements({ google: props.provider === "google" });
  }, [props.provider]);

  useEffect(() => {
    const el = element.current;
    if (!el) return;
    const listeners = (Object.keys(EVENTS) as EventProp[]).map((prop) => {
      const listener = (event: Event) => (handlers.current[prop] as Handler<unknown> | undefined)?.(event as CustomEvent<unknown>);
      el.addEventListener(EVENTS[prop], listener);
      return () => el.removeEventListener(EVENTS[prop], listener);
    });
    return () => listeners.forEach((off) => off());
  }, []);

  useEffect(() => {
    if (element.current) element.current.config = props.config;
  }, [props.config]);

  return createElement("plotisha-map", {
    ref: element,
    id: props.id,
    class: props.className,
    className: props.className,
    style: props.style,
    "api-key": props.apiKey,
    project: props.project,
    endpoint: props.endpoint,
    provider: props.provider,
    "google-api-key": props.googleApiKey,
    "google-map-id": props.googleMapId,
    "selected-plot": props.selectedPlot,
    "details-layout": props.detailsLayout,
    legend: props.legend ? "" : undefined,
    "scroll-wheel-zoom": props.scrollWheelZoom ? "" : undefined,
  });
});

export interface PlotishaLinkedProps {
  /** id of the <PlotishaMap> to follow. */
  for: string;
  className?: string;
  style?: CSSProperties;
}

/** Plot details placed outside the map (set the map's detailsLayout to "none"). */
export function PlotishaPlotDetails(props: PlotishaLinkedProps) {
  useEffect(() => void loadPlotishaElements(), []);
  return createElement("plotisha-plot-details", { for: props.for, class: props.className, className: props.className, style: props.style });
}

/** Status legend placed outside the map. */
export function PlotishaLegend(props: PlotishaLinkedProps) {
  useEffect(() => void loadPlotishaElements(), []);
  return createElement("plotisha-legend", { for: props.for, class: props.className, className: props.className, style: props.style });
}

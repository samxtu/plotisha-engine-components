import { boundsOf, type BoundaryFeature, type Bounds, type PlotFeature } from "@plotisha/engine-core";
import type { MapRenderer, RendererFactory, RendererOptions, RendererStyle } from "../renderer";
import { sameIdSet } from "./shared";

/* Minimal typings for the parts of the Google Maps JavaScript API we use. */
type GMap = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type GFeature = { getId(): string | number | undefined; getProperty(name: string): unknown };

let loading: Promise<any> | null = null; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Loads the Google Maps JavaScript API once, with the website's own key. */
function loadGoogleMaps(apiKey: string): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const w = window as unknown as { google?: { maps?: { Map?: unknown } } } & Record<string, unknown>;
  if (w.google?.maps?.Map) return Promise.resolve(w.google.maps);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const callback = `__plotishaGoogleReady${Date.now()}`;
    w[callback] = () => {
      delete w[callback];
      resolve((w.google as { maps: unknown }).maps);
    };
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&loading=async&callback=${callback}`;
    script.async = true;
    script.onerror = () => {
      loading = null;
      reject(new Error("Google Maps JavaScript API could not be loaded. Check your Google Maps key and its allowed referrers."));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/** Google Maps renderer. Enable it with `import "@plotisha/engine-elements/google"` and provider="google". */
export const googleRenderer: RendererFactory = {
  lightDom: true,
  async create(options: RendererOptions): Promise<MapRenderer> {
    if (!options.google?.apiKey) {
      throw new Error('provider="google" needs your own Google Maps key: set google-api-key or config.google.apiKey.');
    }
    const maps = await loadGoogleMaps(options.google.apiKey);
    const { view } = options;
    let style: RendererStyle = options.style;
    let emphasis: ReadonlySet<string> | null = null;
    let selectedId: string | null = null;
    let hoveredId: string | null = null;
    let plotBounds = new Map<string, Bounds>();

    const map: GMap = new maps.Map(options.container, {
      center: view.center ? { lat: view.center[0], lng: view.center[1] } : { lat: -6.8, lng: 39.28 },
      zoom: view.zoom ?? 6,
      mapId: options.google.mapId,
      mapTypeId: options.google.mapType ?? "roadmap",
      gestureHandling: view.scrollWheelZoom ? "greedy" : "cooperative",
      clickableIcons: false,
      streetViewControl: false,
      fullscreenControl: false,
      minZoom: view.minZoom,
      maxZoom: view.maxZoom,
    });

    const styleFor = (feature: GFeature) => {
      if (feature.getProperty("kind") === "project_boundary") {
        return { clickable: false, fillOpacity: 0, strokeColor: style.boundaryColor, strokeWeight: 2 };
      }
      const id = String(feature.getId());
      const status = String(feature.getProperty("status")) as keyof RendererStyle["statusColors"];
      const dimmed = emphasis !== null && !emphasis.has(id);
      const selected = id === selectedId;
      const hovered = id === hoveredId;
      return {
        fillColor: style.statusColors[status] ?? "#94a3b8",
        fillOpacity: dimmed ? style.dimmedOpacity : selected ? Math.min(0.9, style.plotOpacity + 0.25) : style.plotOpacity,
        strokeColor: selected ? style.selectedStroke : hovered ? style.hoverStroke : style.plotStroke,
        strokeWeight: selected ? style.selectedWidth : hovered ? 2 : 0.8,
        zIndex: selected ? 3 : hovered ? 2 : 1,
      };
    };

    /** Restyles every feature: only for data, colour or filter changes. */
    const apply = () => {
      map.data.revertStyle();
      map.data.setStyle(styleFor);
    };

    /** Restyles one plot: hover and selection touch two features, not the whole project. */
    const restyle = (id: string | null) => {
      if (!id) return;
      const feature = map.data.getFeatureById(id);
      if (feature) map.data.overrideStyle(feature, styleFor(feature));
    };

    map.data.addListener("click", (e: { feature: GFeature }) => {
      if (e.feature.getProperty("kind") === "plot") options.onPlotClick(String(e.feature.getId()));
    });
    map.data.addListener("mouseover", (e: { feature: GFeature }) => {
      if (e.feature.getProperty("kind") === "plot") options.onPlotHover(String(e.feature.getId()));
    });
    map.data.addListener("mouseout", () => options.onPlotHover(null));
    map.addListener("click", () => options.onBackgroundClick());

    const toLatLngBounds = (b: Bounds) => new maps.LatLngBounds({ lat: b[0][0], lng: b[0][1] }, { lat: b[1][0], lng: b[1][1] });

    return {
      setData(boundary: BoundaryFeature | null, plots: PlotFeature[]) {
        map.data.forEach((f: unknown) => map.data.remove(f));
        const features = [...(boundary ? [boundary] : []), ...plots];
        map.data.addGeoJson({ type: "FeatureCollection", features }, { idPropertyName: "id" });
        plotBounds = new Map();
        for (const p of plots) {
          const b = boundsOf(p.geometry);
          if (b) plotBounds.set(p.id, b);
        }
        apply();
      },
      setEmphasis(ids) {
        if (sameIdSet(emphasis, ids)) return;
        emphasis = ids;
        apply();
      },
      setStyle(next) {
        style = next;
        apply();
      },
      setSelected(id, opts = {}) {
        const previous = selectedId;
        selectedId = id;
        restyle(previous);
        restyle(id);
        const b = id ? plotBounds.get(id) : undefined;
        if (b && opts.focus) {
          const inset = opts.inset ?? { top: 0, right: 0, bottom: 0, left: 0 };
          map.fitBounds(toLatLngBounds(b), {
            top: 48 + inset.top,
            right: 48 + inset.right,
            bottom: 48 + inset.bottom,
            left: 48 + inset.left,
          });
          if (view.focusZoom && map.getZoom() > view.focusZoom) map.setZoom(view.focusZoom);
        }
      },
      setHovered(id) {
        const previous = hoveredId;
        hoveredId = id;
        restyle(previous);
        restyle(id);
      },
      fit(bounds: Bounds, padding: number) {
        map.fitBounds(toLatLngBounds(bounds), padding);
      },
      invalidateSize() {
        /* Google Maps tracks its container size itself. */
      },
      destroy() {
        map.data.forEach((f: unknown) => map.data.remove(f));
        options.container.replaceChildren();
      },
    };
  },
};

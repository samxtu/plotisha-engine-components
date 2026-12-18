import L from "leaflet";
import type { BoundaryFeature, Bounds, PlotFeature } from "@plotisha/engine-core";
import { boundsOf } from "@plotisha/engine-core";
import type { MapRenderer, RendererFactory, RendererOptions, RendererStyle } from "../renderer";
import { sameIdSet } from "./shared";

type PlotLayer = L.Path & { feature?: PlotFeature };

const styleKey = (s: L.PathOptions) => `${s.fillColor}|${s.fillOpacity}|${s.color}|${s.weight}|${s.opacity}`;

/** Default renderer: Leaflet on a canvas (fast with hundreds of plots on low-end phones). */
export const leafletRenderer: RendererFactory = {
  lightDom: false,
  create(options: RendererOptions): MapRenderer {
    const { container, tiles, view } = options;
    let style: RendererStyle = options.style;
    let emphasis: ReadonlySet<string> | null = null;
    let selectedId: string | null = null;
    let hoveredId: string | null = null;
    const layers = new Map<string, PlotLayer>();
    // Last style applied to each plot: unchanged plots are not restyled (each restyle redraws the canvas).
    const applied = new WeakMap<PlotLayer, string>();

    const map = L.map(container, {
      preferCanvas: true,
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: view.scrollWheelZoom ?? false,
      minZoom: view.minZoom,
      maxZoom: view.maxZoom ?? 21,
      zoomSnap: 0.25,
      tapTolerance: 20,
      fadeAnimation: !options.reducedMotion,
      zoomAnimation: !options.reducedMotion,
      markerZoomAnimation: !options.reducedMotion,
    });
    map.attributionControl.setPrefix(false);
    const canvas = L.canvas({ padding: 0.5, tolerance: 4 });

    L.tileLayer(tiles.url, {
      attribution: tiles.attribution,
      maxNativeZoom: tiles.maxZoom,
      maxZoom: Math.max(view.maxZoom ?? 21, tiles.maxZoom),
      subdomains: tiles.subdomains,
      crossOrigin: true,
    }).addTo(map);

    const boundaryGroup = L.featureGroup().addTo(map);
    const plotGroup = L.featureGroup().addTo(map);

    const plotStyle = (feature: PlotFeature): L.PathOptions => {
      const id = feature.id;
      const fill = style.statusColors[feature.properties.status] ?? "#94a3b8";
      const dimmed = emphasis !== null && !emphasis.has(id);
      const selected = id === selectedId;
      const hovered = id === hoveredId;
      return {
        renderer: canvas,
        fillColor: fill,
        fillOpacity: dimmed ? style.dimmedOpacity : selected ? Math.min(0.9, style.plotOpacity + 0.25) : style.plotOpacity,
        color: selected ? style.selectedStroke : hovered ? style.hoverStroke : style.plotStroke,
        weight: selected ? style.selectedWidth : hovered ? 2 : 0.8,
        opacity: dimmed && !selected ? 0.4 : 1,
      };
    };

    const applyStyle = (layer: PlotLayer) => {
      if (!layer.feature) return;
      const next = plotStyle(layer.feature);
      const key = styleKey(next);
      if (applied.get(layer) === key) return;
      applied.set(layer, key);
      layer.setStyle(next);
    };

    const restyle = (id: string | null) => {
      if (!id) return;
      const layer = layers.get(id);
      if (layer) applyStyle(layer);
    };

    map.on("click", () => options.onBackgroundClick());

    if (view.fit === "none" && view.center) {
      map.setView(view.center, view.zoom ?? 16);
    } else {
      map.setView([-6.8, 39.28], 6); // until data arrives: Tanzania
    }

    return {
      setData(boundary: BoundaryFeature | null, plots: PlotFeature[]) {
        boundaryGroup.clearLayers();
        plotGroup.clearLayers();
        layers.clear();
        if (boundary) {
          L.geoJSON(boundary as unknown as GeoJSON.Feature, {
            renderer: canvas,
            interactive: false,
            style: { color: style.boundaryColor, weight: 2, fill: false, dashArray: "6 4" },
          } as L.GeoJSONOptions).addTo(boundaryGroup);
        }
        // One GeoJSON layer for every plot (not one layer group per plot) keeps loading fast on large projects.
        L.geoJSON({ type: "FeatureCollection", features: plots } as unknown as GeoJSON.FeatureCollection, {
          renderer: canvas,
          style: (f) => plotStyle(f as unknown as PlotFeature),
          onEachFeature: (f, l) => {
            const feature = f as unknown as PlotFeature;
            const path = l as PlotLayer;
            path.feature = feature;
            applied.set(path, styleKey(plotStyle(feature)));
            path.on("click", (e: L.LeafletMouseEvent) => {
              L.DomEvent.stopPropagation(e);
              options.onPlotClick(feature.id);
            });
            path.on("mouseover", () => options.onPlotHover(feature.id));
            path.on("mouseout", () => options.onPlotHover(null));
            layers.set(feature.id, path);
          },
        } as L.GeoJSONOptions).addTo(plotGroup);
      },
      setEmphasis(ids) {
        if (sameIdSet(emphasis, ids)) return;
        emphasis = ids;
        layers.forEach(applyStyle);
      },
      setStyle(next) {
        style = next;
        layers.forEach(applyStyle);
        boundaryGroup.eachLayer((l) => (l as L.GeoJSON).setStyle?.({ color: next.boundaryColor }));
      },
      setSelected(id, opts = {}) {
        const previous = selectedId;
        selectedId = id;
        restyle(previous);
        restyle(id);
        const layer = id ? layers.get(id) : undefined;
        if (layer) layer.bringToFront();
        if (layer && opts.focus) {
          const bounds = (layer as unknown as L.Polygon).getBounds();
          const inset = opts.inset ?? { top: 0, right: 0, bottom: 0, left: 0 };
          map.fitBounds(bounds, {
            paddingTopLeft: [48 + inset.left, 48 + inset.top],
            paddingBottomRight: [48 + inset.right, 48 + inset.bottom],
            maxZoom: view.focusZoom ?? 19,
            animate: !options.reducedMotion,
          });
        }
      },
      setHovered(id) {
        const previous = hoveredId;
        hoveredId = id;
        restyle(previous);
        restyle(id);
      },
      fit(bounds: Bounds, padding: number) {
        map.fitBounds(bounds, { padding: [padding, padding], animate: false });
      },
      invalidateSize() {
        map.invalidateSize({ animate: false });
      },
      destroy() {
        map.remove();
        layers.clear();
      },
    };
  },
};

/** Bounds helper re-exported for renderers. */
export { boundsOf };

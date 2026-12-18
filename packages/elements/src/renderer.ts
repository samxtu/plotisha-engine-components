import type { BoundaryFeature, Bounds, PlotFeature, PlotStatus } from "@plotisha/engine-core";
import type { GoogleConfig, TileConfig, ViewConfig } from "./config";

export interface Inset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface RendererStyle {
  statusColors: Record<PlotStatus, string>;
  plotOpacity: number;
  plotStroke: string;
  selectedStroke: string;
  selectedWidth: number;
  hoverStroke: string;
  boundaryColor: string;
  /** Plots that cannot be selected are drawn faded. */
  dimmedOpacity: number;
}

export interface RendererOptions {
  container: HTMLElement;
  tiles: Required<TileConfig>;
  google?: GoogleConfig;
  view: ViewConfig;
  style: RendererStyle;
  reducedMotion: boolean;
  onPlotClick(plotId: string): void;
  onPlotHover(plotId: string | null): void;
  onBackgroundClick(): void;
}

/** What `<plotisha-map>` needs from a map library. */
export interface MapRenderer {
  setData(boundary: BoundaryFeature | null, plots: PlotFeature[]): void;
  /** Plots shown at full strength; others are dimmed (filters, selectable = "available"). Null = all. */
  setEmphasis(plotIds: ReadonlySet<string> | null): void;
  setStyle(style: RendererStyle): void;
  /** Selects a plot. With focus, zooms to it, keeping `inset` px clear (details panel or sheet). */
  setSelected(plotId: string | null, options?: { focus?: boolean; inset?: Inset }): void;
  setHovered(plotId: string | null): void;
  fit(bounds: Bounds, padding: number): void;
  invalidateSize(): void;
  destroy(): void;
}

export interface RendererFactory {
  /** Google Maps needs its container in the light DOM (its styles live in the document). */
  lightDom: boolean;
  create(options: RendererOptions): MapRenderer | Promise<MapRenderer>;
}

const registry = new Map<string, RendererFactory>();

export function registerRenderer(provider: string, factory: RendererFactory): void {
  registry.set(provider, factory);
}

export function getRenderer(provider: string): RendererFactory | undefined {
  return registry.get(provider);
}

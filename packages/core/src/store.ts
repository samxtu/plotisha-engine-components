import { EngineError } from "./errors";
import type { EngineClient } from "./client";
import type {
  BoundaryFeature,
  PlotDetail,
  PlotFeature,
  PlotFilter,
  PlotStats,
  PlotStatus,
  ProjectMap,
  ProjectSummary,
} from "./types";

export type LoadStatus = "idle" | "loading" | "ready" | "error";

export interface PlotDetailState {
  status: LoadStatus;
  plot: PlotDetail | null;
  error: EngineError | null;
}

export interface ProjectState {
  status: LoadStatus;
  error: EngineError | null;
  project: ProjectSummary | null;
  map: ProjectMap | null;
  boundary: BoundaryFeature | null;
  /** Every plot with a usable geometry, in API order (plot number). */
  plots: PlotFeature[];
  /** Plots that pass the current filter. */
  visiblePlots: PlotFeature[];
  counts: PlotStats;
  filter: PlotFilter;
  selectedPlotId: string | null;
  hoveredPlotId: string | null;
  /** Details of the selected plot (enginePlot: images, location, payment plan). */
  detail: PlotDetailState;
}

export interface ProjectStore {
  getState(): ProjectState;
  subscribe(listener: (state: ProjectState, previous: ProjectState) => void): () => void;
  /** Loads the project and its map. Safe to call again (uses the client cache). */
  load(): Promise<void>;
  /** Reloads, bypassing the cache. */
  refresh(): Promise<void>;
  /** Selects a plot (or clears with null) and loads its details. */
  select(plotId: string | null): void;
  hover(plotId: string | null): void;
  setFilter(filter: PlotFilter): void;
  getPlot(plotId: string): PlotFeature | undefined;
  destroy(): void;
}

const EMPTY_COUNTS: PlotStats = { total: 0, available: 0, reserved: 0, sold: 0 };

function countPlots(plots: PlotFeature[]): PlotStats {
  const counts = { ...EMPTY_COUNTS, total: plots.length };
  for (const p of plots) {
    const s = p.properties.status;
    if (s === "AVAILABLE") counts.available += 1;
    else if (s === "RESERVED") counts.reserved += 1;
    else if (s === "SOLD") counts.sold += 1;
  }
  return counts;
}

/** True when a plot passes the filter. Plots without a price or area fail min/max filters on that value. */
export function plotMatchesFilter(plot: PlotFeature, filter: PlotFilter): boolean {
  const p = plot.properties;
  if (filter.statuses?.length && !filter.statuses.includes(p.status as PlotStatus)) return false;
  if (filter.minPrice != null && (p.price == null || p.price < filter.minPrice)) return false;
  if (filter.maxPrice != null && (p.price == null || p.price > filter.maxPrice)) return false;
  if (filter.minArea != null && (p.areaSize == null || p.areaSize < filter.minArea)) return false;
  if (filter.maxArea != null && (p.areaSize == null || p.areaSize > filter.maxArea)) return false;
  if (filter.plotUsage && (p.plotUsage ?? "").toLowerCase() !== filter.plotUsage.toLowerCase()) return false;
  if (filter.blockNumber && (p.blockNumber ?? "").toLowerCase() !== filter.blockNumber.toLowerCase()) return false;
  return true;
}

const asEngineError = (err: unknown) =>
  err instanceof EngineError ? err : new EngineError("UNKNOWN", String((err as Error)?.message ?? err));

export function createProjectStore(params: { client: EngineClient; project: string; filter?: PlotFilter }): ProjectStore {
  const { client, project } = params;
  let destroyed = false;
  let loadToken = 0;
  let detailToken = 0;
  const listeners = new Set<(s: ProjectState, prev: ProjectState) => void>();
  let state: ProjectState = {
    status: "idle",
    error: null,
    project: null,
    map: null,
    boundary: null,
    plots: [],
    visiblePlots: [],
    counts: EMPTY_COUNTS,
    filter: params.filter ?? {},
    selectedPlotId: null,
    hoveredPlotId: null,
    detail: { status: "idle", plot: null, error: null },
  };
  let byId = new Map<string, PlotFeature>();

  const set = (patch: Partial<ProjectState>) => {
    if (destroyed) return;
    const previous = state;
    state = { ...state, ...patch };
    listeners.forEach((l) => l(state, previous));
  };

  async function fetchProject(cache: boolean) {
    const token = ++loadToken;
    set({ status: "loading", error: null });
    try {
      const { project: summary, map } = await client.getProjectWithMap(project, { cache });
      if (token !== loadToken) return;
      const plots = map.features.filter((f): f is PlotFeature => f.properties.kind === "plot");
      const boundary = (map.features.find((f) => f.properties.kind === "project_boundary") as BoundaryFeature) ?? null;
      byId = new Map(plots.map((p) => [p.id, p]));
      const selectedPlotId = state.selectedPlotId && byId.has(state.selectedPlotId) ? state.selectedPlotId : null;
      set({
        status: "ready",
        project: summary,
        map,
        boundary,
        plots,
        visiblePlots: plots.filter((p) => plotMatchesFilter(p, state.filter)),
        counts: countPlots(plots),
        selectedPlotId,
        detail: selectedPlotId ? state.detail : { status: "idle", plot: null, error: null },
      });
    } catch (err) {
      if (token !== loadToken) return;
      set({ status: "error", error: asEngineError(err) });
    }
  }

  async function loadDetail(plotId: string) {
    const token = ++detailToken;
    set({ detail: { status: "loading", plot: null, error: null } });
    try {
      const plot = await client.getPlot(plotId);
      if (token !== detailToken || state.selectedPlotId !== plotId) return;
      set({ detail: { status: "ready", plot, error: null } });
    } catch (err) {
      if (token !== detailToken || state.selectedPlotId !== plotId) return;
      set({ detail: { status: "error", plot: null, error: asEngineError(err) } });
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load: () => fetchProject(true),
    refresh() {
      client.clearCache();
      return fetchProject(false);
    },
    select(plotId) {
      if (plotId === state.selectedPlotId) return;
      if (plotId && !byId.has(plotId)) return;
      detailToken += 1;
      set({ selectedPlotId: plotId, detail: { status: "idle", plot: null, error: null } });
      if (plotId) void loadDetail(plotId);
    },
    hover(plotId) {
      if (plotId !== state.hoveredPlotId) set({ hoveredPlotId: plotId });
    },
    setFilter(filter) {
      set({ filter, visiblePlots: state.plots.filter((p) => plotMatchesFilter(p, filter)) });
    },
    getPlot: (plotId) => byId.get(plotId),
    destroy() {
      destroyed = true;
      listeners.clear();
    },
  };
}

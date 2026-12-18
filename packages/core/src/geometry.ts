import { EngineError } from "./errors";
import { normalizeStatus } from "./status";
import type {
  AreaGeometry,
  BoundaryFeature,
  Bounds,
  LatLng,
  PlotFeature,
  Position,
  ProjectMap,
} from "./types";

function isAreaGeometry(g: unknown): g is AreaGeometry {
  const type = (g as { type?: string } | null)?.type;
  return (type === "Polygon" || type === "MultiPolygon") && Array.isArray((g as { coordinates?: unknown }).coordinates);
}

const isPosition = (p: unknown): boolean =>
  Array.isArray(p) &&
  p.length >= 2 &&
  typeof p[0] === "number" &&
  typeof p[1] === "number" &&
  Number.isFinite(p[0]) &&
  Number.isFinite(p[1]) &&
  Math.abs(p[0]) <= 180 &&
  Math.abs(p[1]) <= 90;

/** A closed linear ring: at least 4 finite [lng, lat] positions. */
const isRing = (ring: unknown): boolean => Array.isArray(ring) && ring.length >= 4 && ring.every(isPosition);

const isPolygonCoords = (polygon: unknown): boolean => Array.isArray(polygon) && polygon.length > 0 && polygon.every(isRing);

/** True when every ring of the polygon(s) has usable coordinates, so map libraries won't fail drawing it. */
export function hasValidCoordinates(geometry: AreaGeometry): boolean {
  return geometry.type === "Polygon"
    ? isPolygonCoords(geometry.coordinates)
    : geometry.coordinates.length > 0 && geometry.coordinates.every(isPolygonCoords);
}

function rings(geometry: AreaGeometry): Position[][] {
  return geometry.type === "Polygon" ? geometry.coordinates : geometry.coordinates.flat();
}

/**
 * Validates and normalises an `engineProjectMap` FeatureCollection: keeps
 * polygon features with finite, in-range coordinates only, upper-cases plot
 * statuses and fills ids.
 */
export function normalizeProjectMap(input: unknown): ProjectMap {
  const fc = input as { type?: string; features?: unknown[] } | null;
  if (!fc || fc.type !== "FeatureCollection" || !Array.isArray(fc.features)) {
    throw new EngineError("UNKNOWN", "The project map is not a GeoJSON FeatureCollection.");
  }
  const features: Array<PlotFeature | BoundaryFeature> = [];
  for (const raw of fc.features) {
    const f = raw as { id?: string; geometry?: unknown; properties?: Record<string, unknown> } | null;
    if (!f || !isAreaGeometry(f.geometry) || !f.properties || !hasValidCoordinates(f.geometry)) continue;
    const p = f.properties;
    if (p.kind === "project_boundary") {
      features.push({
        type: "Feature",
        id: String(p.id ?? f.id ?? "boundary"),
        geometry: f.geometry,
        properties: {
          kind: "project_boundary",
          id: String(p.id ?? f.id ?? ""),
          name: String(p.name ?? ""),
          plotishaVerified: Boolean(p.plotishaVerified),
        },
      });
    } else if (p.kind === "plot") {
      const status = normalizeStatus(p.status);
      if (!status) continue;
      const id = String(p.id ?? f.id ?? "");
      if (!id) continue;
      features.push({
        type: "Feature",
        id,
        geometry: f.geometry,
        properties: {
          kind: "plot",
          id,
          plotNumber: String(p.plotNumber ?? ""),
          blockNumber: p.blockNumber == null || p.blockNumber === "" ? null : String(p.blockNumber),
          status,
          price: typeof p.price === "number" ? p.price : p.price == null ? null : Number(p.price) || null,
          areaSize: typeof p.areaSize === "number" ? p.areaSize : p.areaSize == null ? null : Number(p.areaSize) || null,
          plotUsage: p.plotUsage == null || p.plotUsage === "" ? null : String(p.plotUsage),
          fillColor: typeof p.fillColor === "string" ? p.fillColor : undefined,
        },
      });
    }
  }
  return { type: "FeatureCollection", features };
}

/** Bounds of a geometry, feature or FeatureCollection: [[south, west], [north, east]]. */
export function boundsOf(input: AreaGeometry | { geometry: AreaGeometry } | { features: Array<{ geometry: AreaGeometry }> }): Bounds | null {
  let south = Infinity, west = Infinity, north = -Infinity, east = -Infinity;
  const visit = (g: AreaGeometry) => {
    for (const ring of rings(g)) {
      for (const [lng, lat] of ring) {
        if (lat < south) south = lat;
        if (lat > north) north = lat;
        if (lng < west) west = lng;
        if (lng > east) east = lng;
      }
    }
  };
  if ("features" in input) input.features.forEach((f) => isAreaGeometry(f?.geometry) && visit(f.geometry));
  else if ("geometry" in input) isAreaGeometry(input.geometry) && visit(input.geometry);
  else if (isAreaGeometry(input)) visit(input);
  return Number.isFinite(south) ? [[south, west], [north, east]] : null;
}

/** Area-weighted centroid of a polygon (outer rings); falls back to the bounds centre. */
export function centroidOf(geometry: AreaGeometry): LatLng | null {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  let area = 0, cx = 0, cy = 0;
  for (const polygon of polygons) {
    const ring = polygon[0];
    if (!ring || ring.length < 3) continue;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x0, y0] = ring[j];
      const [x1, y1] = ring[i];
      const cross = x0 * y1 - x1 * y0;
      area += cross;
      cx += (x0 + x1) * cross;
      cy += (y0 + y1) * cross;
    }
  }
  if (Math.abs(area) < 1e-18) {
    const b = boundsOf(geometry);
    return b ? { lat: (b[0][0] + b[1][0]) / 2, lng: (b[0][1] + b[1][1]) / 2 } : null;
  }
  area /= 2;
  return { lat: cy / (6 * area), lng: cx / (6 * area) };
}

/** True when [lng, lat] lies inside the geometry (outer rings minus holes). */
export function containsPoint(geometry: AreaGeometry, lng: number, lat: number): boolean {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  const inRing = (ring: Position[]) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  return polygons.some((polygon) => inRing(polygon[0]) && !polygon.slice(1).some(inRing));
}

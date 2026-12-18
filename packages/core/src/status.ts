import type { PlotStatus } from "./types";
import { isSafeCssColor } from "./security";

/** Default plot colours (the same as Plotisha Engine's own `fillColor`). */
export const DEFAULT_STATUS_COLORS: Readonly<Record<PlotStatus, string>> = {
  AVAILABLE: "#10b981",
  RESERVED: "#f59e0b",
  SOLD: "#f43f5e",
};

export const DEFAULT_STATUS_LABELS: Readonly<Record<PlotStatus, string>> = {
  AVAILABLE: "Available",
  RESERVED: "Reserved",
  SOLD: "Sold",
};

/** "available" / "AVAILABLE" → "AVAILABLE". Unknown values → null. */
export function normalizeStatus(value: unknown): PlotStatus | null {
  const v = String(value ?? "").trim().toUpperCase();
  return v === "AVAILABLE" || v === "RESERVED" || v === "SOLD" ? v : null;
}

/** Default colours with valid overrides applied. Values that are not CSS colours are ignored. */
export function resolveStatusColors(overrides?: Partial<Record<PlotStatus, string>> | null): Record<PlotStatus, string> {
  const colors = { ...DEFAULT_STATUS_COLORS };
  for (const status of Object.keys(colors) as PlotStatus[]) {
    const value = overrides?.[status];
    if (isSafeCssColor(value)) colors[status] = value.trim();
  }
  return colors;
}

export function resolveStatusLabels(overrides?: Partial<Record<PlotStatus, string>> | null): Record<PlotStatus, string> {
  return { ...DEFAULT_STATUS_LABELS, ...(overrides ?? {}) };
}

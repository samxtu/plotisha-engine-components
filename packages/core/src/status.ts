import type { PlotStatus } from "./types";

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

export function resolveStatusColors(overrides?: Partial<Record<PlotStatus, string>> | null): Record<PlotStatus, string> {
  return { ...DEFAULT_STATUS_COLORS, ...(overrides ?? {}) };
}

export function resolveStatusLabels(overrides?: Partial<Record<PlotStatus, string>> | null): Record<PlotStatus, string> {
  return { ...DEFAULT_STATUS_LABELS, ...(overrides ?? {}) };
}

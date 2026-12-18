/** Thousands separators without Intl (some embedded runtimes lack it). */
function groupDigits(n: number): string {
  const [int, frac] = Math.abs(n).toFixed(0).split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (n < 0 ? "-" : "") + grouped + (frac ? `.${frac}` : "");
}

export interface PriceFormatOptions {
  /** ISO currency code shown before the amount. Plotisha Engine prices are in TZS. */
  currency?: string;
  locale?: string;
  /** Text when there is no price. Default "Price on request". */
  empty?: string;
}

/** 4252500 → "TZS 4,252,500". */
export function formatPrice(value: number | null | undefined, options: PriceFormatOptions = {}): string {
  const { currency = "TZS", locale = "en-TZ", empty = "Price on request" } = options;
  if (value == null || !Number.isFinite(value)) return empty;
  let digits: string;
  try {
    digits = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
  } catch {
    digits = groupDigits(value);
  }
  return `${currency} ${digits}`.trim();
}

/** 567 → "567 m²". */
export function formatArea(value: number | null | undefined, options: { locale?: string; empty?: string } = {}): string {
  const { locale = "en-TZ", empty = "—" } = options;
  if (value == null || !Number.isFinite(value)) return empty;
  let digits: string;
  try {
    digits = new Intl.NumberFormat(locale, { maximumFractionDigits: value < 100 ? 1 : 0 }).format(value);
  } catch {
    digits = groupDigits(value);
  }
  return `${digits} m²`;
}

export function formatDate(value: string | Date | null | undefined, locale = "en-TZ"): string {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

/** Adds a label unless the value already starts with it ("12" → "Plot 12", "Plot 12" stays). */
function labelled(label: string, value: string): string {
  const v = String(value ?? "").trim();
  return new RegExp(`^${label}\\b`, "i").test(v) ? v : `${label} ${v}`;
}

/** "Plot 12, Block A" (also when the data already says "Plot 12" / "Block A"). */
export function plotTitle(plot: { plotNumber: string; blockNumber?: string | null }): string {
  const title = labelled("Plot", plot.plotNumber);
  return plot.blockNumber ? `${title}, ${labelled("Block", plot.blockNumber)}` : title;
}

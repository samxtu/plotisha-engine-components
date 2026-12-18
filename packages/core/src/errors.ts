import type { FieldError } from "./types";

/**
 * Error codes you can branch on. Codes starting with ENGINE_ and BAD_USER_INPUT
 * come from the API; the others are raised by this client.
 */
export type EngineErrorCode =
  | "ENGINE_KEY_INVALID"
  | "ENGINE_KEY_EXPIRED"
  | "ENGINE_COMPANY_INACTIVE"
  | "ENGINE_ORIGIN_NOT_ALLOWED"
  | "ENGINE_OPERATION_NOT_ALLOWED"
  | "ENGINE_RATE_LIMITED"
  | "BAD_USER_INPUT"
  | "NOT_FOUND"
  | "VALIDATION_FAILED"
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "CONFIG_INVALID"
  | "UNKNOWN";

export class EngineError extends Error {
  readonly code: EngineErrorCode;
  /** HTTP status, or 0 when the request never got a response. */
  readonly status: number;
  /** Per-field validation errors (inquiry forms). */
  readonly fieldErrors: FieldError[];
  /** Wait the server asked for before retrying (Retry-After header), in milliseconds. */
  readonly retryAfterMs: number | null;

  constructor(
    code: EngineErrorCode,
    message: string,
    options: { status?: number; fieldErrors?: FieldError[]; retryAfterMs?: number | null } = {},
  ) {
    super(message);
    this.name = "EngineError";
    this.code = code;
    this.status = options.status ?? 0;
    this.fieldErrors = options.fieldErrors ?? [];
    this.retryAfterMs = options.retryAfterMs ?? null;
  }

  /** True when retrying later may succeed (rate limits, network and server errors). */
  get retryable(): boolean {
    return (
      this.code === "ENGINE_RATE_LIMITED" ||
      this.code === "NETWORK_ERROR" ||
      this.code === "TIMEOUT" ||
      this.status >= 500
    );
  }
}

const KNOWN: ReadonlySet<string> = new Set<EngineErrorCode>([
  "ENGINE_KEY_INVALID",
  "ENGINE_KEY_EXPIRED",
  "ENGINE_COMPANY_INACTIVE",
  "ENGINE_ORIGIN_NOT_ALLOWED",
  "ENGINE_OPERATION_NOT_ALLOWED",
  "ENGINE_RATE_LIMITED",
  "BAD_USER_INPUT",
]);

/** Turns a GraphQL error entry into an EngineError. */
export function toEngineError(
  entry: { message?: string; extensions?: { code?: string } } | undefined,
  status: number,
  retryAfterMs: number | null = null,
): EngineError {
  const code = entry?.extensions?.code;
  const known = code && KNOWN.has(code) ? (code as EngineErrorCode) : status === 429 ? "ENGINE_RATE_LIMITED" : "UNKNOWN";
  return new EngineError(known, entry?.message || `Plotisha Engine request failed (HTTP ${status})`, { status, retryAfterMs });
}

/** Parses a Retry-After header (seconds or an HTTP date) into milliseconds. Null when absent or invalid. */
export function parseRetryAfter(value: string | null | undefined, now: number = Date.now()): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) return Math.round(Number(trimmed) * 1000);
  const date = Date.parse(trimmed);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}

export function isEngineError(value: unknown): value is EngineError {
  return value instanceof EngineError || (typeof value === "object" && value !== null && (value as { name?: string }).name === "EngineError");
}

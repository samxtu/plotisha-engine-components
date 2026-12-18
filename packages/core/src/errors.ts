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

  constructor(code: EngineErrorCode, message: string, options: { status?: number; fieldErrors?: FieldError[] } = {}) {
    super(message);
    this.name = "EngineError";
    this.code = code;
    this.status = options.status ?? 0;
    this.fieldErrors = options.fieldErrors ?? [];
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
export function toEngineError(entry: { message?: string; extensions?: { code?: string } } | undefined, status: number): EngineError {
  const code = entry?.extensions?.code;
  const known = code && KNOWN.has(code) ? (code as EngineErrorCode) : status === 429 ? "ENGINE_RATE_LIMITED" : "UNKNOWN";
  return new EngineError(known, entry?.message || `Plotisha Engine request failed (HTTP ${status})`, { status });
}

export function isEngineError(value: unknown): value is EngineError {
  return value instanceof EngineError || (typeof value === "object" && value !== null && (value as { name?: string }).name === "EngineError");
}

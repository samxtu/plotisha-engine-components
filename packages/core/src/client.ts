import { EngineError, parseRetryAfter, toEngineError } from "./errors";
import {
  COMPANY_QUERY,
  PLOTS_QUERY,
  PLOT_QUERY,
  PROJECT_WITH_MAP_QUERY,
  SUBMIT_INQUIRY_MUTATION,
} from "./operations";
import { normalizeProjectMap } from "./geometry";
import type {
  Company,
  FieldError,
  Inquiry,
  InquiryInput,
  Pagination,
  PlotConnection,
  PlotDetail,
  PlotFilter,
  PlotSort,
  ProjectMap,
  ProjectSummary,
} from "./types";
import { normalizeStatus } from "./status";
import { isSecureEndpoint } from "./security";

export const DEFAULT_ENDPOINT = "https://api.plotisha.tech/engine/graphql";
export const KEY_HEADER = "X-Plotisha-Engine-Key";

const KEY_PATTERN = /^p[ek]_(live|test)_[A-Za-z0-9_-]{32,64}$/;

export type KeyKind = "publishable" | "secret";
export type KeyEnvironment = "production" | "development";

/** Kind and environment of a Plotisha Engine key, from its prefix. Null when malformed. */
export function describeKey(apiKey: string): { kind: KeyKind; environment: KeyEnvironment } | null {
  const match = KEY_PATTERN.exec(apiKey?.trim?.() ?? "");
  if (!match) return null;
  return {
    kind: apiKey.trim().startsWith("pk_") ? "publishable" : "secret",
    environment: match[1] === "live" ? "production" : "development",
  };
}

export interface EngineClientOptions {
  /** A publishable key (pk_test_… / pk_live_…) in the browser; a secret key (pe_…) only on a server. */
  apiKey: string;
  /** Default https://api.plotisha.tech/engine/graphql. Must be https (http only for localhost). */
  endpoint?: string;
  /** Custom fetch (tests, server runtimes). Defaults to globalThis.fetch. */
  fetch?: typeof fetch;
  /** Per-request timeout in milliseconds. Default 15000. */
  timeoutMs?: number;
  /** Retries for queries after a network error, 429 or 5xx. Default 1. Mutations are never retried. */
  retries?: number;
  /** How long cached query results stay fresh, in milliseconds. Default 60000. 0 disables caching. */
  cacheTtlMs?: number;
  /** Most cached query results kept; the oldest are dropped first. Default 100. */
  cacheMaxEntries?: number;
}

export interface RequestOptions {
  /** Use and fill the in-memory cache (queries only). Default true for queries. */
  cache?: boolean;
  signal?: AbortSignal;
}

export interface EngineClient {
  readonly endpoint: string;
  readonly key: { kind: KeyKind; environment: KeyEnvironment } | null;
  /** Any Engine GraphQL operation. Throws EngineError. */
  request<T = unknown>(query: string, variables?: Record<string, unknown>, options?: RequestOptions): Promise<T>;
  /** Project summary and its map (boundary + plots) in one request. */
  getProjectWithMap(project: string, options?: RequestOptions): Promise<{ project: ProjectSummary; map: ProjectMap }>;
  getPlot(id: string, options?: RequestOptions): Promise<PlotDetail>;
  listPlots(
    project: string,
    params?: { filter?: PlotFilter; pagination?: Pagination; sort?: PlotSort },
    options?: RequestOptions,
  ): Promise<PlotConnection>;
  getCompany(options?: RequestOptions): Promise<Company>;
  /**
   * Sends a website visitor's inquiry. Resolves with the inquiry, or rejects with
   * an EngineError whose `fieldErrors` lists invalid fields (code VALIDATION_FAILED).
   */
  submitInquiry(input: InquiryInput, options?: { signal?: AbortSignal }): Promise<Inquiry>;
  /** Drop cached responses (all, or those whose key contains `match`). */
  clearCache(match?: string): void;
}

type CacheEntry = { expires: number; promise: Promise<unknown> };

let warnedSecretInBrowser = false;

/** Longest wait between retries. A longer Retry-After is not waited out: the error is returned instead. */
const MAX_RETRY_DELAY_MS = 10_000;

function abortError(signal: AbortSignal): unknown {
  if (signal.reason !== undefined) return signal.reason;
  return typeof DOMException === "function"
    ? new DOMException("The operation was aborted.", "AbortError")
    : Object.assign(new Error("The operation was aborted."), { name: "AbortError" });
}

/** Resolves after `ms`, or rejects as soon as `signal` aborts. */
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError(signal));
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError(signal!));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Settles like `promise`, but rejects early if this caller's `signal` aborts (the shared request keeps going). */
function withSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortError(signal));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortError(signal));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}

/** Exponential backoff with full jitter, raised to the server's Retry-After when it sent one. */
export function retryDelay(attempt: number, retryAfterMs: number | null, random: () => number = Math.random): number {
  const backoff = Math.min(MAX_RETRY_DELAY_MS, 400 * 2 ** (attempt - 1));
  const jittered = Math.round(backoff / 2 + random() * (backoff / 2));
  return retryAfterMs != null ? Math.max(retryAfterMs, jittered) : jittered;
}

export function createEngineClient(options: EngineClientOptions): EngineClient {
  const apiKey = (options.apiKey ?? "").trim();
  const endpoint = (options.endpoint ?? DEFAULT_ENDPOINT).trim();
  const timeoutMs = options.timeoutMs ?? 15000;
  const retries = Math.max(0, options.retries ?? 1);
  const cacheTtlMs = Math.max(0, options.cacheTtlMs ?? 60000);
  const cacheMaxEntries = Math.max(1, options.cacheMaxEntries ?? 100);
  const doFetch: typeof fetch | undefined = options.fetch ?? (typeof fetch === "function" ? fetch.bind(globalThis) : undefined);
  const key = describeKey(apiKey);
  const cache = new Map<string, CacheEntry>();

  if (!key) {
    throw new EngineError(
      "CONFIG_INVALID",
      "A Plotisha Engine key is required: a publishable key (pk_test_… or pk_live_…) in the browser, or a secret key (pe_…) on a server.",
    );
  }
  if (!isSecureEndpoint(endpoint)) {
    throw new EngineError(
      "CONFIG_INVALID",
      "The Plotisha Engine endpoint must be an https:// URL (http:// is allowed only for localhost), so your key is never sent unencrypted.",
    );
  }
  if (!doFetch) {
    throw new EngineError("CONFIG_INVALID", "No fetch implementation available. Pass `fetch` in the client options.");
  }
  if (key.kind === "secret" && key.environment === "production" && typeof window !== "undefined" && !warnedSecretInBrowser) {
    warnedSecretInBrowser = true;
    // eslint-disable-next-line no-console
    console.warn(
      "[Plotisha Engine] A secret production key (pe_live_) is being used in a browser. Anyone can copy it from your page. Use your publishable key (pk_live_) here and keep secret keys on your server.",
    );
  }

  async function once<T>(query: string, variables: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) throw abortError(signal);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort);
    let res: Response;
    try {
      res = await doFetch!(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", [KEY_HEADER]: apiKey },
        body: JSON.stringify({ query, variables }),
        signal: controller.signal,
        // The key is the only credential: never send the page's cookies to the API.
        credentials: "omit",
      });
    } catch (err) {
      if (signal?.aborted) throw err;
      if (controller.signal.aborted) {
        throw new EngineError("TIMEOUT", `Plotisha Engine did not answer within ${timeoutMs} ms.`);
      }
      throw new EngineError("NETWORK_ERROR", `Could not reach Plotisha Engine: ${(err as Error)?.message ?? err}`);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }

    let body: { data?: T; errors?: Array<{ message?: string; extensions?: { code?: string } }> } | null = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    const retryAfterMs = res.status === 429 || res.status === 503 ? parseRetryAfter(res.headers?.get?.("Retry-After")) : null;
    if (body?.errors?.length) throw toEngineError(body.errors[0], res.status, retryAfterMs);
    if (!res.ok || !body?.data) throw toEngineError(undefined, res.status, retryAfterMs);
    return body.data;
  }

  async function withRetries<T>(query: string, variables: Record<string, unknown>, isMutation: boolean, signal?: AbortSignal) {
    let attempt = 0;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      try {
        return await once<T>(query, variables, signal);
      } catch (err) {
        const retryable = err instanceof EngineError && err.retryable;
        if (isMutation || !retryable || attempt >= retries || signal?.aborted) throw err;
        const retryAfterMs = (err as EngineError).retryAfterMs;
        if (retryAfterMs != null && retryAfterMs > MAX_RETRY_DELAY_MS) throw err;
        attempt += 1;
        await sleep(retryDelay(attempt, retryAfterMs), signal);
      }
    }
  }

  const client: EngineClient = {
    endpoint,
    key,

    request<T>(query: string, variables: Record<string, unknown> = {}, opts: RequestOptions = {}): Promise<T> {
      const isMutation = /^\s*mutation\b/i.test(query.replace(/^\s*#.*$/gm, ""));
      const useCache = !isMutation && cacheTtlMs > 0 && opts.cache !== false;
      if (!useCache) return withRetries<T>(query, variables, isMutation, opts.signal);

      const cacheKey = `${query}::${JSON.stringify(variables)}`;
      const now = Date.now();
      const hit = cache.get(cacheKey);
      if (hit && hit.expires > now) return withSignal(hit.promise as Promise<T>, opts.signal);
      if (hit) cache.delete(cacheKey);
      if (opts.signal?.aborted) return Promise.reject(abortError(opts.signal));
      // The shared request is not tied to this caller's signal: one caller giving up
      // must not fail the request for others waiting on the same data.
      const promise = withRetries<T>(query, variables, false);
      promise.catch(() => {
        if (cache.get(cacheKey)?.promise === promise) cache.delete(cacheKey);
      });
      cache.set(cacheKey, { expires: now + cacheTtlMs, promise });
      if (cache.size > cacheMaxEntries) {
        for (const [k, entry] of cache) {
          if (cache.size <= cacheMaxEntries) break;
          if (entry.expires <= now || k !== cacheKey) cache.delete(k);
        }
      }
      return withSignal(promise, opts.signal);
    },

    async getProjectWithMap(project, opts) {
      const data = await client.request<{ engineProject: ProjectSummary | null; engineProjectMap: unknown }>(
        PROJECT_WITH_MAP_QUERY,
        { project },
        opts,
      );
      if (!data.engineProject) {
        throw new EngineError("NOT_FOUND", `Project "${project}" was not found for this key.`);
      }
      return { project: data.engineProject, map: normalizeProjectMap(data.engineProjectMap) };
    },

    async getPlot(id, opts) {
      const data = await client.request<{ enginePlot: PlotDetail | null }>(PLOT_QUERY, { id }, opts);
      if (!data.enginePlot) throw new EngineError("NOT_FOUND", `Plot "${id}" was not found for this key.`);
      const status = normalizeStatus(data.enginePlot.status) ?? data.enginePlot.status;
      return { ...data.enginePlot, status };
    },

    async listPlots(project, params = {}, opts) {
      const data = await client.request<{ enginePlots: PlotConnection }>(
        PLOTS_QUERY,
        { project, filter: params.filter ?? null, pagination: params.pagination ?? null, sort: params.sort ?? null },
        opts,
      );
      return data.enginePlots;
    },

    async getCompany(opts) {
      const data = await client.request<{ engineCompany: Company }>(COMPANY_QUERY, {}, opts);
      return data.engineCompany;
    },

    async submitInquiry(input, opts = {}) {
      const data = await client.request<{
        engineSubmitInquiry: { inquiry: Inquiry | null; errors: FieldError[] | null };
      }>(SUBMIT_INQUIRY_MUTATION, { input }, { signal: opts.signal, cache: false });
      const result = data.engineSubmitInquiry;
      if (result.errors?.length || !result.inquiry) {
        const fieldErrors = result.errors ?? [];
        throw new EngineError("VALIDATION_FAILED", fieldErrors[0]?.message ?? "The inquiry could not be sent.", {
          status: 200,
          fieldErrors,
        });
      }
      return result.inquiry;
    },

    clearCache(match) {
      if (!match) return cache.clear();
      for (const k of Array.from(cache.keys())) if (k.includes(match)) cache.delete(k);
    },
  };
  return client;
}

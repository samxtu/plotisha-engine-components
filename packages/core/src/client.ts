import { EngineError, toEngineError } from "./errors";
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
  /** Default https://api.plotisha.tech/engine/graphql */
  endpoint?: string;
  /** Custom fetch (tests, server runtimes). Defaults to globalThis.fetch. */
  fetch?: typeof fetch;
  /** Per-request timeout in milliseconds. Default 15000. */
  timeoutMs?: number;
  /** Retries for queries after a network error, 429 or 5xx. Default 1. Mutations are never retried. */
  retries?: number;
  /** How long cached query results stay fresh, in milliseconds. Default 60000. 0 disables caching. */
  cacheTtlMs?: number;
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

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function createEngineClient(options: EngineClientOptions): EngineClient {
  const apiKey = (options.apiKey ?? "").trim();
  const endpoint = (options.endpoint ?? DEFAULT_ENDPOINT).trim();
  const timeoutMs = options.timeoutMs ?? 15000;
  const retries = Math.max(0, options.retries ?? 1);
  const cacheTtlMs = Math.max(0, options.cacheTtlMs ?? 60000);
  const doFetch: typeof fetch | undefined = options.fetch ?? (typeof fetch === "function" ? fetch.bind(globalThis) : undefined);
  const key = describeKey(apiKey);
  const cache = new Map<string, CacheEntry>();

  if (!key) {
    throw new EngineError(
      "CONFIG_INVALID",
      "A Plotisha Engine key is required: a publishable key (pk_test_… or pk_live_…) in the browser, or a secret key (pe_…) on a server.",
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
    if (body?.errors?.length) throw toEngineError(body.errors[0], res.status);
    if (!res.ok || !body?.data) throw toEngineError(undefined, res.status);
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
        attempt += 1;
        await sleep(400 * 2 ** (attempt - 1));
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
      const hit = cache.get(cacheKey);
      if (hit && hit.expires > Date.now()) return hit.promise as Promise<T>;
      const promise = withRetries<T>(query, variables, false, opts.signal);
      cache.set(cacheKey, { expires: Date.now() + cacheTtlMs, promise });
      promise.catch(() => {
        if (cache.get(cacheKey)?.promise === promise) cache.delete(cacheKey);
      });
      return promise;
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

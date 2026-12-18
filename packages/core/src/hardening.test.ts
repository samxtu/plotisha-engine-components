import { describe, expect, it, vi } from "vitest";
import {
  EngineError,
  createEngineClient,
  hasValidCoordinates,
  isSafeCssColor,
  isSafeLinkUrl,
  isSafeResourceUrl,
  isSecureEndpoint,
  normalizeProjectMap,
  resolveLinkHref,
  resolveStatusColors,
  validateCtas,
  type PolygonGeometry,
} from "./index";
import { parseRetryAfter } from "./errors";
import { retryDelay } from "./client";

const PK_TEST = "pk_test_" + "a".repeat(43);

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

const ok = (data: unknown = { engineCompany: { id: "c1" } }) => json({ data });

const square = (x: number, y: number, s = 0.001): PolygonGeometry => ({
  type: "Polygon",
  coordinates: [[[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]],
});

describe("security: URLs", () => {
  it("allows http(s), mailto, tel and relative links", () => {
    for (const url of ["https://example.com/a?b=1", "http://example.com", "mailto:sales@example.com", "tel:+255712345678", "/plots/1", "#plot", "?plot=1", "plots/1"]) {
      expect(isSafeLinkUrl(url), url).toBe(true);
    }
  });

  it("blocks script and data links, including disguised ones", () => {
    for (const url of [
      "javascript:alert(1)",
      " JaVaScRiPt:alert(1)",
      "java\tscript:alert(1)",
      "java\nscript:alert(1)",
      "\u0000javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "",
    ]) {
      expect(isSafeLinkUrl(url), JSON.stringify(url)).toBe(false);
    }
    expect(isSafeLinkUrl(42)).toBe(false);
    expect(isSafeLinkUrl(null)).toBe(false);
  });

  it("allows only http(s) and relative URLs for images and tiles", () => {
    expect(isSafeResourceUrl("https://cdn.example.com/a.jpg")).toBe(true);
    expect(isSafeResourceUrl("/a.jpg")).toBe(true);
    expect(isSafeResourceUrl("mailto:a@b.co")).toBe(false);
    expect(isSafeResourceUrl("javascript:alert(1)")).toBe(false);
  });

  it("requires https endpoints, except on this machine", () => {
    expect(isSecureEndpoint("https://api.plotisha.tech/engine/graphql")).toBe(true);
    expect(isSecureEndpoint("http://localhost:4000/engine/graphql")).toBe(true);
    expect(isSecureEndpoint("http://127.0.0.1:4000/engine/graphql")).toBe(true);
    expect(isSecureEndpoint("http://[::1]:4000/engine/graphql")).toBe(true);
    expect(isSecureEndpoint("http://api.localhost/engine/graphql")).toBe(true);
    expect(isSecureEndpoint("http://api.plotisha.tech/engine/graphql")).toBe(false);
    expect(isSecureEndpoint("http://localhost.evil.com/engine/graphql")).toBe(false);
    expect(isSecureEndpoint("ftp://api.plotisha.tech")).toBe(false);
    expect(isSecureEndpoint("/engine/graphql")).toBe(false);
  });
});

describe("security: colours", () => {
  it("accepts plain CSS colours", () => {
    for (const c of ["#fff", "#10b981", "#10b98180", "red", "rebeccapurple", "rgb(16 185 129 / 50%)", "rgba(16,185,129,0.5)", "hsl(160 84% 39%)", "oklch(0.7 0.15 160)", "var(--brand)", "var(--brand, #000)"]) {
      expect(isSafeCssColor(c), c).toBe(true);
    }
  });

  it("rejects values that could add other CSS", () => {
    for (const c of ["red;background:url(https://evil.example/x)", "url(https://evil.example/x)", "expression(alert(1))", "red}", "rgb(1,2,3);color:red", "#12345", "", "   ", "var(--a);x:y"]) {
      expect(isSafeCssColor(c), c).toBe(false);
    }
    expect(isSafeCssColor(undefined)).toBe(false);
  });

  it("ignores unsafe status colour overrides", () => {
    const colors = resolveStatusColors({ AVAILABLE: "red;background:url(x)", SOLD: "#000000" });
    expect(colors.AVAILABLE).toBe("#10b981");
    expect(colors.SOLD).toBe("#000000");
  });
});

describe("security: CTAs", () => {
  const link = (href: string, extra: Record<string, unknown> = {}) => ({ id: "x", label: "Open", action: { type: "link", href, ...extra } });

  it("rejects script links, unknown targets and unsafe colours", () => {
    expect(validateCtas([link("javascript:alert(1)")]).errors[0]).toMatch(/href must be/);
    expect(validateCtas([link("https://example.com", { target: "_parent" })]).errors[0]).toMatch(/target/);
    expect(validateCtas([{ ...link("/a"), color: "red;background:url(x)" }]).errors[0]).toMatch(/color/);
    expect(validateCtas([{ ...link("/a"), textColor: "url(x)" }]).errors[0]).toMatch(/textColor/);
    const { ctas, errors } = validateCtas([{ ...link("https://example.com/{plotId}", { target: "_blank" }), color: "#0f172a" }]);
    expect(errors).toEqual([]);
    expect(ctas).toHaveLength(1);
  });

  it("never resolves to a script URL", () => {
    expect(resolveLinkHref("javascript:alert(1)", { plotId: "1", plotNumber: "1" })).toBe("about:blank");
    // Plot data is URL-encoded, so it cannot turn a template into a javascript: link.
    expect(resolveLinkHref("{plotNumber}", { plotId: "1", plotNumber: "javascript:alert(1)" })).toBe("javascript%3Aalert(1)");
  });
});

describe("geometry hardening", () => {
  it("drops plots whose coordinates map libraries cannot draw", () => {
    const feature = (id: string, coordinates: unknown) => ({
      type: "Feature",
      id,
      geometry: { type: "Polygon", coordinates },
      properties: { kind: "plot", id, plotNumber: id, status: "AVAILABLE" },
    });
    const map = normalizeProjectMap({
      type: "FeatureCollection",
      features: [
        feature("good", square(33, -8).coordinates),
        feature("nan", [[[NaN, 1], [1, 1], [1, 2], [NaN, 1]]]),
        feature("strings", [[["33", "-8"], [33.1, -8], [33.1, -7.9], ["33", "-8"]]]),
        feature("range", [[[200, -8], [201, -8], [201, -7], [200, -8]]]),
        feature("short", [[[33, -8], [33.1, -8], [33, -8]]]),
        feature("empty", []),
        feature("notArray", "nope"),
      ],
    });
    expect(map.features.map((f) => f.id)).toEqual(["good"]);
  });

  it("checks multipolygons part by part", () => {
    expect(hasValidCoordinates({ type: "MultiPolygon", coordinates: [square(33, -8).coordinates, square(34, -8).coordinates] })).toBe(true);
    expect(hasValidCoordinates({ type: "MultiPolygon", coordinates: [] })).toBe(false);
  });
});

describe("client hardening", () => {
  it("refuses to send the key over plain http", () => {
    expect(() => createEngineClient({ apiKey: PK_TEST, endpoint: "http://api.example.com/engine/graphql", fetch: vi.fn() })).toThrow(EngineError);
    expect(() => createEngineClient({ apiKey: PK_TEST, endpoint: "http://localhost:4000/engine/graphql", fetch: vi.fn() })).not.toThrow();
  });

  it("never sends cookies with requests", async () => {
    const fetch = vi.fn(async () => ok());
    await createEngineClient({ apiKey: PK_TEST, fetch }).getCompany();
    expect((fetch.mock.calls[0] as unknown[])[1]).toMatchObject({ credentials: "omit" });
  });

  it("parses Retry-After in seconds or as a date", () => {
    expect(parseRetryAfter("2")).toBe(2000);
    expect(parseRetryAfter("0.5")).toBe(500);
    const now = Date.parse("2026-12-19T10:00:00Z");
    expect(parseRetryAfter("Sat, 19 Dec 2026 10:00:03 GMT", now)).toBe(3000);
    expect(parseRetryAfter("soon")).toBeNull();
    expect(parseRetryAfter(null)).toBeNull();
  });

  it("backs off with jitter, at least as long as the server asked", () => {
    expect(retryDelay(1, null, () => 0)).toBe(200);
    expect(retryDelay(1, null, () => 1)).toBe(400);
    expect(retryDelay(2, null, () => 1)).toBe(800);
    expect(retryDelay(20, null, () => 1)).toBe(10_000);
    expect(retryDelay(1, 3000, () => 0)).toBe(3000);
  });

  it("waits for Retry-After and does not retry when it is too long", async () => {
    let calls = 0;
    const fetch = vi.fn(async () => (++calls === 1 ? json({ errors: [{ message: "slow down" }] }, 429, { "Retry-After": "0" }) : ok()));
    await expect(createEngineClient({ apiKey: PK_TEST, fetch }).getCompany()).resolves.toEqual({ id: "c1" });
    expect(fetch).toHaveBeenCalledTimes(2);

    const slow = vi.fn(async () => json({ errors: [{ message: "slow down" }] }, 429, { "Retry-After": "60" }));
    const error = await createEngineClient({ apiKey: PK_TEST, fetch: slow }).getCompany().catch((e) => e);
    expect(error).toBeInstanceOf(EngineError);
    expect(error.code).toBe("ENGINE_RATE_LIMITED");
    expect(error.retryAfterMs).toBe(60_000);
    expect(slow).toHaveBeenCalledTimes(1);
  });

  it("lets one caller cancel without failing others waiting on the same request", async () => {
    let release!: () => void;
    const fetch = vi.fn(() => new Promise<Response>((resolve) => (release = () => resolve(ok()))));
    const client = createEngineClient({ apiKey: PK_TEST, fetch });
    const controller = new AbortController();
    const first = client.getCompany({ signal: controller.signal });
    const second = client.getCompany();
    controller.abort();
    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    release();
    await expect(second).resolves.toEqual({ id: "c1" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("does not send a request whose signal is already aborted", async () => {
    const fetch = vi.fn(async () => ok());
    const client = createEngineClient({ apiKey: PK_TEST, fetch });
    const controller = new AbortController();
    controller.abort();
    await expect(client.getCompany({ signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
    await expect(client.getCompany({ signal: controller.signal, cache: false })).rejects.toMatchObject({ name: "AbortError" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("stops waiting to retry as soon as the caller cancels", async () => {
    const fetch = vi.fn(async () => json({ errors: [{ message: "busy" }] }, 503));
    const client = createEngineClient({ apiKey: PK_TEST, fetch, retries: 3 });
    const controller = new AbortController();
    const started = Date.now();
    const pending = client.getCompany({ signal: controller.signal, cache: false });
    setTimeout(() => controller.abort(), 20);
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(Date.now() - started).toBeLessThan(150);
  });

  it("keeps the cache to a fixed number of entries", async () => {
    const fetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const { variables } = JSON.parse(String(init?.body));
      return ok({ enginePlot: { id: variables.id, status: "AVAILABLE" } });
    });
    const client = createEngineClient({ apiKey: PK_TEST, fetch, cacheMaxEntries: 2 });
    await client.getPlot("a");
    await client.getPlot("b");
    await client.getPlot("b");
    expect(fetch).toHaveBeenCalledTimes(2);
    await client.getPlot("c"); // drops "a", the oldest
    await client.getPlot("a");
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});

describe("release", () => {
  it("reports the published version", async () => {
    const { VERSION } = await import("./index");
    const { readFileSync } = await import("node:fs");
    const pkg = JSON.parse(readFileSync(`${process.cwd()}/package.json`, "utf8"));
    expect(VERSION).toBe(pkg.version);
  });
});

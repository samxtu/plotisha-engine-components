import { describe, expect, it, vi } from "vitest";
import {
  EngineError,
  boundsOf,
  buildInquiryInput,
  centroidOf,
  containsPoint,
  createEngineClient,
  createInquirySubmitter,
  createProjectStore,
  ctasForStatus,
  describeKey,
  formatArea,
  formatPrice,
  inquiryFields,
  normalizeProjectMap,
  plotTitle,
  resolveLinkHref,
  validateCtas,
  validateInquiryForm,
  type PolygonGeometry,
} from "./index";

const PK_TEST = "pk_test_" + "a".repeat(43);
const PK_LIVE = "pk_live_" + "b".repeat(43);
const PE_LIVE = "pe_live_" + "c".repeat(43);

const square = (x: number, y: number, s = 0.001): PolygonGeometry => ({
  type: "Polygon",
  coordinates: [[[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]],
});

const MAP = {
  type: "FeatureCollection",
  features: [
    { type: "Feature", id: "proj-1", geometry: square(33.0, -8.0, 0.01), properties: { kind: "project_boundary", id: "proj-1", name: "Demo", plotishaVerified: true } },
    { type: "Feature", id: "p1", geometry: square(33.001, -7.999), properties: { kind: "plot", id: "p1", plotNumber: "1", blockNumber: "A", status: "available", price: 4000000, areaSize: 500, plotUsage: "Residential", fillColor: "#10b981" } },
    { type: "Feature", id: "p2", geometry: square(33.003, -7.999), properties: { kind: "plot", id: "p2", plotNumber: "2", blockNumber: null, status: "reserved", price: 6000000, areaSize: 800, plotUsage: "Commercial" } },
    { type: "Feature", id: "p3", geometry: square(33.005, -7.999), properties: { kind: "plot", id: "p3", plotNumber: "3", blockNumber: null, status: "sold", price: null, areaSize: null, plotUsage: null } },
    { type: "Feature", id: "bad", geometry: { type: "Point", coordinates: [0, 0] }, properties: { kind: "plot", id: "bad", status: "available" } },
  ],
};

const PROJECT = {
  id: "proj-1", slug: "demo", name: "Demo", region: "Mbeya", district: "Chunya", ward: "Chokaa", location: null, status: "ACTIVE",
  center: { lat: -7.995, lng: 33.005 }, plotStats: { total: 3, available: 1, reserved: 1, sold: 1 }, priceRange: { min: 4000000, max: 6000000 },
  primaryImageUrl: null, plotishaVerified: true, isDemo: true, isTest: false,
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function mockFetch(handler: (body: { query: string; variables: Record<string, unknown> }, init: RequestInit) => Response | Promise<Response>) {
  return vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => handler(JSON.parse(String(init?.body)), init!));
}

describe("keys", () => {
  it("describes key kinds and environments", () => {
    expect(describeKey(PK_TEST)).toEqual({ kind: "publishable", environment: "development" });
    expect(describeKey(PK_LIVE)).toEqual({ kind: "publishable", environment: "production" });
    expect(describeKey(PE_LIVE)).toEqual({ kind: "secret", environment: "production" });
    expect(describeKey("sk_live_x")).toBeNull();
  });

  it("refuses to create a client without a well-formed key", () => {
    expect(() => createEngineClient({ apiKey: "" })).toThrowError(EngineError);
    expect(() => createEngineClient({ apiKey: "nope" })).toThrowError(/publishable key/);
  });
});

describe("client", () => {
  it("sends the key header and returns data", async () => {
    const fetch = mockFetch((_b, init) => {
      expect((init.headers as Record<string, string>)["X-Plotisha-Engine-Key"]).toBe(PK_TEST);
      return jsonResponse({ data: { engineProject: PROJECT, engineProjectMap: MAP } });
    });
    const client = createEngineClient({ apiKey: PK_TEST, fetch });
    const { project, map } = await client.getProjectWithMap("demo");
    expect(project.name).toBe("Demo");
    expect(map.features).toHaveLength(4);
    expect(fetch).toHaveBeenCalledWith("https://api.plotisha.tech/engine/graphql", expect.anything());
  });

  it("caches queries and deduplicates in-flight requests", async () => {
    const fetch = mockFetch(() => jsonResponse({ data: { engineProject: PROJECT, engineProjectMap: MAP } }));
    const client = createEngineClient({ apiKey: PK_TEST, fetch });
    await Promise.all([client.getProjectWithMap("demo"), client.getProjectWithMap("demo")]);
    await client.getProjectWithMap("demo");
    expect(fetch).toHaveBeenCalledTimes(1);
    client.clearCache();
    await client.getProjectWithMap("demo");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("maps API error codes", async () => {
    const fetch = mockFetch(() =>
      jsonResponse({ errors: [{ message: "Origin not allowed", extensions: { code: "ENGINE_ORIGIN_NOT_ALLOWED" } }] }, 403),
    );
    const client = createEngineClient({ apiKey: PK_LIVE, fetch, retries: 0 });
    await expect(client.getProjectWithMap("demo")).rejects.toMatchObject({ code: "ENGINE_ORIGIN_NOT_ALLOWED", status: 403 });
  });

  it("retries queries once after a rate limit, never mutations", async () => {
    let calls = 0;
    const fetch = mockFetch(() => {
      calls += 1;
      return calls === 1
        ? jsonResponse({ errors: [{ message: "slow down", extensions: { code: "ENGINE_RATE_LIMITED" } }] }, 429)
        : jsonResponse({ data: { engineCompany: { id: "c", name: "Co" } } });
    });
    const client = createEngineClient({ apiKey: PK_TEST, fetch });
    await expect(client.getCompany()).resolves.toMatchObject({ name: "Co" });
    expect(calls).toBe(2);

    const failing = mockFetch(() => jsonResponse({ errors: [{ message: "down" }] }, 503));
    const c2 = createEngineClient({ apiKey: PK_TEST, fetch: failing });
    await expect(c2.submitInquiry({ projectIdOrSlug: "demo", name: "Asha", phone: "+255712345678" })).rejects.toBeInstanceOf(EngineError);
    expect(failing).toHaveBeenCalledTimes(1);
  });

  it("raises NETWORK_ERROR and TIMEOUT", async () => {
    const offline = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const c1 = createEngineClient({ apiKey: PK_TEST, fetch: offline as unknown as typeof fetch, retries: 0 });
    await expect(c1.getCompany()).rejects.toMatchObject({ code: "NETWORK_ERROR" });

    const hanging = vi.fn(
      (_u: unknown, init?: RequestInit) =>
        new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted")))),
    );
    const c2 = createEngineClient({ apiKey: PK_TEST, fetch: hanging as unknown as typeof fetch, timeoutMs: 20, retries: 0 });
    await expect(c2.getCompany()).rejects.toMatchObject({ code: "TIMEOUT" });
  });

  it("turns inquiry field errors into VALIDATION_FAILED", async () => {
    const fetch = mockFetch(() =>
      jsonResponse({ data: { engineSubmitInquiry: { inquiry: null, errors: [{ field: "phone", message: "Enter a valid phone number" }] } } }),
    );
    const client = createEngineClient({ apiKey: PK_TEST, fetch });
    await expect(client.submitInquiry({ projectIdOrSlug: "demo", name: "Asha", phone: "x" })).rejects.toMatchObject({
      code: "VALIDATION_FAILED",
      fieldErrors: [{ field: "phone", message: "Enter a valid phone number" }],
    });
  });

  it("warns once when a secret production key is used in a browser", () => {
    const g = globalThis as { window?: unknown };
    const had = "window" in g;
    g.window = {};
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    createEngineClient({ apiKey: PE_LIVE, fetch: vi.fn() as unknown as typeof fetch });
    createEngineClient({ apiKey: PE_LIVE, fetch: vi.fn() as unknown as typeof fetch });
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
    if (!had) delete g.window;
  });
});

describe("geometry", () => {
  it("normalises the project map", () => {
    const map = normalizeProjectMap(MAP);
    const plots = map.features.filter((f) => f.properties.kind === "plot");
    expect(plots.map((p) => p.properties.kind === "plot" && p.properties.status)).toEqual(["AVAILABLE", "RESERVED", "SOLD"]);
    expect(() => normalizeProjectMap({ type: "Feature" })).toThrowError(EngineError);
  });

  it("computes bounds, centroid and containment", () => {
    const map = normalizeProjectMap(MAP);
    expect(boundsOf(map)).toEqual([[-8, 33], [-7.99, 33.01]]);
    const c = centroidOf(square(33, -8, 0.002))!;
    expect(c.lat).toBeCloseTo(-7.999, 6);
    expect(c.lng).toBeCloseTo(33.001, 6);
    expect(containsPoint(square(33, -8, 0.002), 33.001, -7.999)).toBe(true);
    expect(containsPoint(square(33, -8, 0.002), 33.01, -7.999)).toBe(false);
  });
});

describe("format", () => {
  it("formats prices, areas and titles", () => {
    expect(formatPrice(4252500)).toBe("TZS 4,252,500");
    expect(formatPrice(null)).toBe("Price on request");
    expect(formatArea(567)).toBe("567 m²");
    expect(plotTitle({ plotNumber: "12", blockNumber: "A" })).toBe("Plot 12, Block A");
    expect(plotTitle({ plotNumber: "12" })).toBe("Plot 12");
    expect(plotTitle({ plotNumber: "Plot 22", blockNumber: "Block A" })).toBe("Plot 22, Block A");
    expect(plotTitle({ plotNumber: "plot 7" })).toBe("plot 7");
    expect(plotTitle({ plotNumber: "Plotland 3" })).toBe("Plot Plotland 3");
  });
});

describe("CTAs", () => {
  const ctas = [
    { id: "visit", label: "Book a site visit", action: { type: "inquiry", inquiryType: "SITE_VISIT" } },
    { id: "buy", label: "I want this plot", action: { type: "inquiry", inquiryType: "PLOT_PURCHASE" }, order: -1 },
    { id: "own", label: "Open our form", action: { type: "event" }, showFor: ["AVAILABLE", "RESERVED"] },
    { id: "wa", label: "WhatsApp", action: { type: "link", href: "https://wa.me/255700000000?text=Plot%20{plotNumber}" }, hidden: true },
  ];

  it("validates and orders CTAs by plot state", () => {
    const { ctas: valid, errors } = validateCtas([...ctas, { id: "visit", label: "dup", action: { type: "event" } }, { id: "x", label: "y", action: { type: "reserve" } }]);
    expect(errors).toHaveLength(2);
    expect(ctasForStatus(valid, "AVAILABLE").map((c) => c.id)).toEqual(["buy", "visit", "own"]);
    expect(ctasForStatus(valid, "RESERVED").map((c) => c.id)).toEqual(["own"]);
    expect(ctasForStatus(valid, "SOLD")).toEqual([]);
  });

  it("fills link templates safely", () => {
    expect(resolveLinkHref("/plots/{plotId}?n={plotNumber}", { plotId: "a b", plotNumber: "12/A" })).toBe("/plots/a%20b?n=12%2FA");
  });

  it("validates inquiry forms like the API", () => {
    const now = new Date("2026-12-18T10:00:00Z");
    expect(validateInquiryForm({ name: "A", phone: "123" }, "GENERAL", now).map((e) => e.field)).toEqual(["name", "phone"]);
    expect(validateInquiryForm({ name: "Asha", phone: "+255 712 345 678", email: "bad" }, "GENERAL", now).map((e) => e.field)).toEqual(["email"]);
    expect(validateInquiryForm({ name: "Asha", phone: "+255712345678", preferredVisitDate: "2026-12-01" }, "SITE_VISIT", now)[0].field).toBe("preferredVisitDate");
    expect(validateInquiryForm({ name: "Asha", phone: "+255712345678", preferredVisitDate: "2027-01-10" }, "SITE_VISIT", now)).toEqual([]);
    expect(inquiryFields({ type: "inquiry", inquiryType: "SITE_VISIT", fields: [] })).toEqual(["name", "phone", "preferredVisitDate"]);
  });

  it("builds inquiry input with the selected plot", () => {
    const input = buildInquiryInput({
      values: { name: " Asha ", phone: "+255712345678", email: "", message: "Hi" },
      action: { type: "inquiry", inquiryType: "PLOT_PURCHASE", referralCode: "REF1" },
      project: "demo",
      plotId: "p1",
      sourceUrl: "https://example.co.tz/plots",
    });
    expect(input).toEqual({
      projectIdOrSlug: "demo", name: "Asha", phone: "+255712345678", inquiryType: "PLOT_PURCHASE",
      plotId: "p1", message: "Hi", referralCode: "REF1", sourceUrl: "https://example.co.tz/plots",
    });
  });

  it("submits once while a submission is in flight", async () => {
    let resolve!: (v: unknown) => void;
    const submitInquiry = vi.fn(() => new Promise((r) => (resolve = r)));
    const submitter = createInquirySubmitter({ submitInquiry } as never);
    const states: string[] = [];
    submitter.subscribe((s) => states.push(s.status));
    const a = submitter.submit({ projectIdOrSlug: "demo", name: "Asha", phone: "+255712345678" });
    const b = submitter.submit({ projectIdOrSlug: "demo", name: "Asha", phone: "+255712345678" });
    expect(a).toBe(b);
    resolve({ id: "inq", status: "NEW", inquiryType: "GENERAL", isTest: true, createdAt: "" });
    await a;
    expect(submitInquiry).toHaveBeenCalledTimes(1);
    expect(states).toEqual(["submitting", "success"]);
  });
});

describe("store", () => {
  const PLOT = {
    id: "p1", projectId: "proj-1", plotNumber: "1", blockNumber: "A", status: "AVAILABLE", price: 4000000, areaSize: 500,
    calculatedAreaSize: 498, plotUsage: "Residential", location: "Chokaa", center: null, images: [], paymentTemplate: null,
    project: { id: "proj-1", name: "Demo", slug: "demo", plotishaVerified: true },
  };

  it("loads, filters and selects with details", async () => {
    const fetch = mockFetch((body) =>
      body.query.includes("enginePlot(")
        ? jsonResponse({ data: { enginePlot: PLOT } })
        : jsonResponse({ data: { engineProject: PROJECT, engineProjectMap: MAP } }),
    );
    const store = createProjectStore({ client: createEngineClient({ apiKey: PK_TEST, fetch }), project: "demo" });
    await store.load();
    const s = store.getState();
    expect(s.status).toBe("ready");
    expect(s.counts).toEqual({ total: 3, available: 1, reserved: 1, sold: 1 });
    expect(s.boundary?.properties.name).toBe("Demo");

    store.setFilter({ statuses: ["AVAILABLE", "RESERVED"], minPrice: 5000000 });
    expect(store.getState().visiblePlots.map((p) => p.id)).toEqual(["p2"]);

    store.select("p1");
    expect(store.getState().detail.status).toBe("loading");
    await vi.waitFor(() => expect(store.getState().detail.status).toBe("ready"));
    expect(store.getState().detail.plot?.location).toBe("Chokaa");

    store.select("unknown");
    expect(store.getState().selectedPlotId).toBe("p1");
    store.select(null);
    expect(store.getState().selectedPlotId).toBeNull();
  });

  it("reports load errors", async () => {
    const fetch = mockFetch(() => jsonResponse({ data: { engineProject: null, engineProjectMap: null } }));
    const store = createProjectStore({ client: createEngineClient({ apiKey: PK_TEST, fetch }), project: "missing" });
    await store.load();
    expect(store.getState().status).toBe("error");
    expect(store.getState().error?.code).toBe("NOT_FOUND");
  });
});

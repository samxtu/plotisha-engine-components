// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { DETAIL_FIELDS, OSM_TILES, parseJsonAttribute, validDetailFields } from "./config";
import { PlotishaEvents } from "./events";
import "./index";

describe("config helpers", () => {
  it("parses JSON attributes and ignores invalid JSON", () => {
    expect(parseJsonAttribute("ctas", '[{"id":"a"}]')).toEqual([{ id: "a" }]);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(parseJsonAttribute("ctas", "{nope")).toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    expect(parseJsonAttribute("ctas", null)).toBeUndefined();
  });

  it("keeps only known detail fields", () => {
    expect(validDetailFields(["price", "nope", "areaSize"])).toEqual(["price", "areaSize"]);
    expect(DETAIL_FIELDS).toContain("paymentTemplate");
  });

  it("defaults to OpenStreetMap tiles with attribution", () => {
    expect(OSM_TILES.url).toContain("tile.openstreetmap.org");
    expect(OSM_TILES.attribution).toContain("OpenStreetMap");
  });
});

describe("custom elements", () => {
  it("registers all four elements", () => {
    for (const name of ["plotisha-map", "plotisha-plot-details", "plotisha-inquiry-form", "plotisha-legend"]) {
      expect(customElements.get(name), name).toBeTruthy();
    }
  });

  it("uses hyphenated event names that work in every framework", () => {
    for (const name of Object.values(PlotishaEvents)) {
      expect(name).toMatch(/^plotisha-[a-z-]+$/);
    }
  });

  it("reports CONFIG_INVALID when the key or project is missing", async () => {
    const el = document.createElement("plotisha-map");
    const errors: string[] = [];
    el.addEventListener("plotisha-error", (e) => errors.push((e as CustomEvent).detail.code));
    document.body.appendChild(el);
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
    expect(errors).toContain("CONFIG_INVALID");
    expect(el.shadowRoot?.textContent).toMatch(/api-key/);
    el.remove();
  });

  it("reports invalid CTA configuration", async () => {
    const el = document.createElement("plotisha-map");
    const messages: string[] = [];
    el.addEventListener("plotisha-error", (e) => messages.push((e as CustomEvent).detail.message));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    el.config = { ctas: [{ id: "x", label: "Reserve", action: { type: "reserve" } } as never] };
    document.body.appendChild(el);
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
    expect(messages.some((m) => m.includes("Invalid CTA configuration"))).toBe(true);
    warn.mockRestore();
    el.remove();
  });
});

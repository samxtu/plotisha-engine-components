// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import type { ProjectState } from "@plotisha/engine-core";
import { OSM_TILES, sanitizeAttribution } from "./config";
import { hoverOnlyChange } from "./map";
import { sameIdSet } from "./renderers/shared";
import { VERSION } from "./index";
import { readFileSync } from "node:fs";
import "./index";

describe("tile attribution", () => {
  it("keeps text and http(s) links", () => {
    const html = sanitizeAttribution('&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors');
    const box = document.createElement("div");
    box.innerHTML = html;
    const a = box.querySelector("a")!;
    expect(box.textContent).toBe("© OpenStreetMap contributors");
    expect(a.getAttribute("href")).toBe("https://www.openstreetmap.org/copyright");
    expect(a.getAttribute("rel")).toBe("noopener noreferrer");
    expect(a.getAttribute("target")).toBe("_blank");
  });

  it("removes scripts, event handlers, images and script links", () => {
    const html = sanitizeAttribution(
      '<img src=x onerror="alert(1)"><b onclick="alert(2)">Tiles</b><script>alert(3)</script>' +
        '<a href="javascript:alert(4)">bad link</a><style>*{display:none}</style><a href="https://ok.example" onclick="alert(5)">ok</a>',
    );
    expect(html).not.toMatch(/<img|onerror|onclick|<script|javascript:|<style|<b>/i);
    expect(html).toContain("Tiles");
    expect(html).toContain("bad link");
    expect(html).toContain('href="https://ok.example"');
  });

  it("keeps the default OpenStreetMap attribution intact", () => {
    expect(sanitizeAttribution(OSM_TILES.attribution)).toContain('href="https://www.openstreetmap.org/copyright"');
    expect(sanitizeAttribution("")).toBe("");
    expect(sanitizeAttribution(null)).toBe("");
  });
});

describe("map element hardening", () => {
  it("refuses tile URLs that are not http(s)", async () => {
    const el = document.createElement("plotisha-map");
    const errors: string[] = [];
    el.addEventListener("plotisha-error", (e) => errors.push((e as CustomEvent).detail.message));
    el.setAttribute("tile-url", "javascript:alert(1)//{z}/{x}/{y}.png");
    document.body.appendChild(el);
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
    expect(errors.some((m) => m.includes("tile URL must be an http(s) URL"))).toBe(true);
    el.remove();
  });

  it("drops CTAs with script links before they reach the page", async () => {
    const el = document.createElement("plotisha-map");
    const messages: string[] = [];
    el.addEventListener("plotisha-error", (e) => messages.push((e as CustomEvent).detail.message));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    el.config = { ctas: [{ id: "x", label: "Open", action: { type: "link", href: "javascript:alert(1)" } }] };
    document.body.appendChild(el);
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
    expect(messages.some((m) => m.includes("href must be"))).toBe(true);
    warn.mockRestore();
    el.remove();
  });
});

describe("performance helpers", () => {
  const base = { status: "ready", hoveredPlotId: null, selectedPlotId: null, plots: [] } as unknown as ProjectState;

  it("recognises hover-only store changes", () => {
    expect(hoverOnlyChange({ ...base, hoveredPlotId: "p1" }, base)).toBe(true);
    expect(hoverOnlyChange({ ...base, hoveredPlotId: "p1", selectedPlotId: "p1" }, base)).toBe(false);
    expect(hoverOnlyChange({ ...base }, base)).toBe(false);
  });

  it("compares emphasis sets by content", () => {
    expect(sameIdSet(null, null)).toBe(true);
    expect(sameIdSet(new Set(["a", "b"]), new Set(["b", "a"]))).toBe(true);
    expect(sameIdSet(new Set(["a"]), new Set(["b"]))).toBe(false);
    expect(sameIdSet(new Set(["a"]), null)).toBe(false);
  });
});

describe("release", () => {
  it("reports the published version", () => {
    const pkg = JSON.parse(readFileSync(`${process.cwd()}/package.json`, "utf8"));
    expect(VERSION).toBe(pkg.version);
  });
});

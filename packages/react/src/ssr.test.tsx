// @vitest-environment node
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlotishaMap, loadPlotishaElements } from "./index";

describe("server rendering", () => {
  it("renders on the server without touching browser globals", () => {
    expect(typeof window).toBe("undefined");
    const html = renderToString(createElement(PlotishaMap, { apiKey: "pk_test_x", project: "demo", legend: true }));
    expect(html).toContain("<plotisha-map");
    expect(html).toContain('api-key="pk_test_x"');
    expect(html).toContain('project="demo"');
  });

  it("does not load the elements on the server", async () => {
    await expect(loadPlotishaElements()).resolves.toBeUndefined();
  });
});

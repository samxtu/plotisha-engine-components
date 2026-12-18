// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { act, createElement, createRef } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { PlotishaLegend, PlotishaMap, PlotishaPlotDetails, VERSION, loadPlotishaElements, type PlotishaMapElement } from "./index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function mount(node: React.ReactNode) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(node));
  return {
    container,
    rerender: (next: React.ReactNode) => act(() => root.render(next)),
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

describe("<PlotishaMap>", () => {
  it("renders <plotisha-map> with its attributes", () => {
    const { container, unmount } = mount(
      createElement(PlotishaMap, { apiKey: "pk_test_x", project: "demo", legend: true, detailsLayout: "sheet", id: "m" }),
    );
    const el = container.querySelector("plotisha-map")!;
    expect(el.getAttribute("api-key")).toBe("pk_test_x");
    expect(el.getAttribute("project")).toBe("demo");
    expect(el.getAttribute("details-layout")).toBe("sheet");
    expect(el.hasAttribute("legend")).toBe(true);
    expect(el.hasAttribute("scroll-wheel-zoom")).toBe(false);
    unmount();
  });

  it("passes config as a property, not an attribute", () => {
    const config = { ctas: [{ id: "visit", label: "Book a visit", action: { type: "event" as const } }] };
    const { container, unmount } = mount(createElement(PlotishaMap, { config }));
    const el = container.querySelector("plotisha-map") as unknown as { config: unknown };
    expect(el.config).toBe(config);
    expect(container.querySelector("plotisha-map")!.hasAttribute("config")).toBe(false);
    unmount();
  });

  it("calls the latest event handler and stops listening on unmount", () => {
    const first = vi.fn();
    const second = vi.fn();
    const view = mount(createElement(PlotishaMap, { onReady: first }));
    const el = view.container.querySelector("plotisha-map")!;
    view.rerender(createElement(PlotishaMap, { onReady: second }));
    el.dispatchEvent(new CustomEvent("plotisha-ready", { detail: { counts: { total: 1 } } }));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(second.mock.calls[0][0].detail).toEqual({ counts: { total: 1 } });
    view.unmount();
    el.dispatchEvent(new CustomEvent("plotisha-ready", { detail: {} }));
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("forwards its ref to the element", () => {
    const ref = createRef<PlotishaMapElement | null>();
    const { container, unmount } = mount(createElement(PlotishaMap, { ref }));
    expect(ref.current).toBe(container.querySelector("plotisha-map"));
    unmount();
  });

  it("renders the linked details and legend elements", () => {
    const { container, unmount } = mount([
      createElement(PlotishaPlotDetails, { for: "m", key: "d" }),
      createElement(PlotishaLegend, { for: "m", key: "l" }),
    ]);
    expect(container.querySelector("plotisha-plot-details")!.getAttribute("for")).toBe("m");
    expect(container.querySelector("plotisha-legend")!.getAttribute("for")).toBe("m");
    unmount();
  });
});

describe("loading", () => {
  it("loads the elements once, however many maps there are", async () => {
    const a = loadPlotishaElements();
    const b = loadPlotishaElements();
    expect(a).toBe(b);
    await a;
    expect(customElements.get("plotisha-map")).toBeTruthy();
  });

  it("reports the published version", () => {
    const pkg = JSON.parse(readFileSync(`${process.cwd()}/package.json`, "utf8"));
    expect(VERSION).toBe(pkg.version);
  });
});

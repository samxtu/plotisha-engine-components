// The same integration script runs against every example: one package, five frameworks.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { respond } from "./fixtures.mjs";

// E2E_APPS='{"my-app":4311}' tests other builds (e.g. code written by a coding agent) with the same script.
const EXAMPLES = process.env.E2E_APPS ? JSON.parse(process.env.E2E_APPS) : { vanilla: 4301, react: 4302, vue: 4303, svelte: 4304, angular: 4305 };
const ONLY = process.env.E2E_ONLY?.split(",");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");

async function mockApi(page) {
  const calls = [];
  await page.route("https://api.plotisha.tech/engine/graphql", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}");
    calls.push(body);
    if (body.query?.includes("engineSubmitInquiry")) await new Promise((r) => setTimeout(r, 300));
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(respond(body)) });
  });
  await page.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 200, contentType: "image/png", body: PNG }));
  return calls;
}

for (const [name, port] of Object.entries(EXAMPLES)) {
  if (ONLY && !ONLY.includes(name)) continue;

  test.describe(name, () => {
    test("loads, selects, submits an inquiry, handles a page-owned CTA and applies the theme", async ({ page }) => {
      const calls = await mockApi(page);
      await page.goto(`http://127.0.0.1:${port}/`);
      const lastEvent = page.locator("#last-event");
      await expect(lastEvent).toHaveText("plotisha-ready");

      // Legend counts come from the 24 synthetic plots: 16 available, 4 reserved, 4 sold.
      await expect(page.locator("plotisha-legend li").first()).toContainText("16");

      // Keyboard: focus the plot list, move to the second plot, open it.
      const list = page.locator("plotisha-map [role=listbox]");
      await list.focus();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await expect(lastEvent).toHaveText("plotisha-plot-select");
      const details = page.locator("plotisha-plot-details");
      await expect(details.locator("h2")).toHaveText("Plot 2, Block A");
      await expect(details.locator("h2")).toBeFocused();
      await expect(details).toContainText("TZS 4,250,000");
      await expect(details).toContainText("Chokaa, Chunya");

      // Theme: --plotisha-color-primary set by the example.
      const primary = details.locator(".cta.primary").first();
      await expect(primary).toHaveCSS("background-color", "rgb(29, 78, 216)");

      // Built-in inquiry form; a double click sends one request.
      await primary.click();
      const form = page.locator("plotisha-inquiry-form");
      await form.locator("input[name=name]").fill("Asha Test");
      await form.locator("input[name=phone]").fill("+255712345678");
      const send = form.locator("button[type=submit]");
      await send.dblclick();
      await expect(form).toContainText("Thank you!");
      await expect(lastEvent).toHaveText("plotisha-inquiry-success");
      expect(calls.filter((c) => c.query.includes("engineSubmitInquiry"))).toHaveLength(1);
      const input = calls.find((c) => c.query.includes("engineSubmitInquiry")).variables.input;
      expect(input).toMatchObject({ projectIdOrSlug: "11111111-1111-4111-8111-111111111111", inquiryType: "PLOT_PURCHASE", name: "Asha Test" });
      expect(input.plotId).toBe("00000000-0000-4000-8000-000000000002");

      // A CTA with action "event" is handled by the page.
      await form.locator("button", { hasText: "Done" }).click();
      await details.locator("button", { hasText: "Contact us" }).click();
      await expect(lastEvent).toHaveText("contact: plot 2");

      // Escape closes the details and returns focus.
      await page.keyboard.press("Escape");
      await expect(details).toHaveCount(0);
    });

    test("validates the form before sending and shows a bottom sheet on phones", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 800 });
      const calls = await mockApi(page);
      await page.goto(`http://127.0.0.1:${port}/`);
      await expect(page.locator("#last-event")).toHaveText("plotisha-ready");
      await page.locator("plotisha-map [role=listbox]").focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("plotisha-map .details.sheet")).toBeVisible();

      const details = page.locator("plotisha-plot-details");
      await details.locator("button", { hasText: "Book a site visit" }).click();
      const form = page.locator("plotisha-inquiry-form");
      await form.locator("button[type=submit]").click();
      await expect(form.locator("#pe-name-error")).toBeVisible();
      await expect(form.locator("#pe-preferredVisitDate-error")).toBeVisible();
      expect(calls.filter((c) => c.query.includes("engineSubmitInquiry"))).toHaveLength(0);
    });

    test("has no serious accessibility violations", async ({ page }) => {
      await mockApi(page);
      await page.goto(`http://127.0.0.1:${port}/`);
      await expect(page.locator("#last-event")).toHaveText("plotisha-ready");
      await page.locator("plotisha-map [role=listbox]").focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("plotisha-plot-details h2")).toBeVisible();
      const results = await new AxeBuilder({ page }).include("plotisha-map").disableRules(["region"]).analyze();
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    });
  });
}

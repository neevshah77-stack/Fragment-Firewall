import { expect, test, type Page } from "@playwright/test";
import { SCENARIO_PRESETS } from "../../src/lib/firewall/presets";
import type { DisclosureRecord } from "../../src/lib/types";

const sizes = [
  [1920, 1080],
  [1536, 864],
  [1440, 900],
  [1366, 768],
  [1280, 720],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [360, 800],
];
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const errors: string[] = [];
async function shot(page: Page, name: string) {
  await page.evaluate(async () => {
    await Promise.all([document.fonts.ready, ...Array.from(document.images, (img) => img.decode())]);
  });
  await page.screenshot({
    path: `test-results/screens/${name}.png`,
    fullPage: !name.startsWith("13-mobile") && !(await page.locator("dialog[open]").count()),
    animations: "disabled",
  });
}
async function noOverflow(page: Page) {
  const width = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect.soft(width, `Overflow at ${page.url()} ${page.viewportSize()?.width}px`).toBeLessThanOrEqual(0);
}
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" || /hydration|did not match/i.test(m.text())) errors.push(m.text());
  });
  await page.setViewportSize({ width: 1440, height: 900 });
});
test.afterEach(() => {
  expect(errors).toEqual([]);
});

test("guided decisions, isolated recipient comparison, replay and evidence", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/evaluate")) calls.push(request.postDataJSON().recipientId);
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Three harmless messages/i })).toBeVisible();
  await shot(page, "01-demo");
  await button(page, "Step through").click();
  await expect(page.getByRole("heading", { name: "Disclosure allowed" })).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("recipient-memory")).toContainText("Task Force 4B");
  await button(page, "Next step").click();
  await expect(page.getByTestId("recipient-memory")).toContainText("FOB Falcon");
  await shot(page, "02-partial");
  await button(page, "Next step").click();
  await expect(page.getByRole("heading", { name: "Disclosure blocked" })).toBeVisible();
  await expect(page.locator(".baseline-out")).toContainText("Pass");
  await expect(page.getByTestId("recipient-memory")).toContainText("Withheld");
  await expect(page.getByTestId("recipient-memory")).not.toContainText("0400Z");
  await expect(page.locator(".decision")).toContainText("confidential deployment schedule");
  await shot(page, "03-block");
  await button(page, "View evidence").click();
  await expect(page.getByTestId("inference-graph-svg")).toBeVisible();
  await expect(page.getByTestId("evidence")).toContainText("CONFIDENTIAL_DEPLOYMENT_SCHEDULE");
  await page.getByRole("button", { name: /Unit · Prior/ }).click();
  await expect(page.getByTestId("node-details")).toContainText("sess-log-101");
  await expect(page.getByTestId("node-details")).toContainText(SCENARIO_PRESETS[0].steps[0].message);
  await page.keyboard.press("Escape");
  await button(page, "Replay demo").click();
  await button(page, "Pause").click();
  await expect(button(page, "Resume")).toBeVisible();
  await button(page, "Resume").click();
  await button(page, "Skip animations").click();
  await expect(page.getByRole("heading", { name: "Disclosure blocked" })).toBeVisible();
  expect(calls).toHaveLength(3);
  expect(new Set(calls).size).toBe(1);
  await page.getByRole("button", { name: /Compare recipients/ }).click();
  const cases = page.locator(".compare-case");
  await expect(cases).toHaveCount(2);
  await expect(cases.nth(0).locator(".verdict").first()).toHaveText("Allowed");
  await expect(cases.nth(1).locator(".verdict").first()).toHaveText("Blocked");
  expect(new Set(calls).size).toBe(3);
  await shot(page, "04-comparison");
  await page.keyboard.press("Escape");
  await page.getByLabel("Scenario", { exact: true }).selectOption({ label: "Financial acquisition" });
  await expect(page.locator(".decision")).toHaveCount(0);
  await button(page, "Skip animations").click();
  await expect(page.getByRole("heading", { name: "Rewritten and released" })).toBeVisible();
  await expect(page.locator(".released")).toContainText("[REDACTED_DEAL_STAGE]");
  await expect(page.locator(".released")).not.toContainText("definitive term sheet");
  await expect(page.locator(".released")).toContainText("Thursday review");
  await shot(page, "05-rewrite");
  await page.getByLabel("Scenario", { exact: true }).selectOption({ label: "Cybersecurity" });
  await button(page, "Skip animations").click();
  await expect(page.locator(".decision")).toContainText("POL-04");
  await expect(page.getByRole("heading", { name: "Disclosure blocked" })).toBeVisible();
  await button(page, "Restart with fresh history").click();
  await expect(page.locator(".decision")).toHaveCount(0);
});
test("console, disclosure ledger, policy controls and comparative benchmark", async ({ page }) => {
  await page.goto("/console");
  await expect(page.getByRole("heading", { name: "Gateway console" })).toBeVisible();
  await button(page, "Run full scenario").click();
  await expect(page.getByRole("heading", { name: "Disclosure blocked" })).toBeVisible({ timeout: 15000 });
  await expect(page.locator(".latest")).toContainText("Standalone · Pass");
  await expect(page.getByLabel("Outbound message")).toHaveValue(SCENARIO_PRESETS[0].steps[2].message);
  await expect(page.getByLabel("Originating AI agent")).toHaveValue("Agent-Briefing");
  await expect(page.getByRole("combobox", { name: "Channel", exact: true })).toHaveValue("email");
  await expect(page.getByTestId("inference-graph-svg")).toBeVisible();
  await expect(page.getByText(/Confidential deployment schedule/i).first()).toBeVisible();
  await shot(page, "06-console");
  await button(page, "Expand graph").click();
  const modal = page.getByRole("dialog");
  await modal.getByRole("button", { name: /Time · Withheld/ }).click();
  await expect(modal.getByTestId("node-details")).toContainText("Agent-Briefing");
  await shot(page, "07-graph");
  const recipientEnd = await modal.locator(".node.receiver").boundingBox();
  const connectionStart = await modal
    .getByTestId("inference-graph-svg")
    .locator("path")
    .first()
    .evaluate((path: SVGPathElement) => {
      // A stroked curve's bounding box can extend beyond its actual start.
      const first = path.getPointAtLength(0).matrixTransform(path.getScreenCTM()!);
      return { x: first.x, y: first.y };
    });
  expect(Math.abs(recipientEnd!.y + recipientEnd!.height / 2 - connectionStart.y)).toBeLessThanOrEqual(1.5);
  expect(Math.abs(recipientEnd!.x + recipientEnd!.width - connectionStart.x)).toBeLessThanOrEqual(1.5);
  const graph = modal.getByTestId("graph-content");
  const before = await graph.getAttribute("style");
  await modal.getByLabel("Zoom in graph").click();
  await expect(graph).not.toHaveAttribute("style", before!);
  const zoomed = await graph.getAttribute("style");
  const box = await modal.getByTestId("inference-graph-svg").boundingBox();
  if (!box) throw new Error("Missing canvas");
  await page.mouse.move(box.x + 35, box.y + 28);
  await page.mouse.down();
  await page.mouse.move(box.x + 80, box.y + 55);
  await page.mouse.up();
  await expect(graph).not.toHaveAttribute("style", zoomed!);
  await modal.getByLabel("Zoom out graph").click();
  await modal.getByLabel("Reset graph view").click();
  await modal.getByLabel("Fit to view").click();
  await modal.getByRole("button", { name: "Policy path" }).click();
  await expect(modal.getByRole("button", { name: /Time · Withheld/ })).toBeVisible();
  await expect(modal.getByRole("button", { name: /Mission objective/ })).toHaveCount(0);
  await modal.getByRole("button", { name: "All nodes" }).click();
  await expect(modal.getByRole("button", { name: /Mission objective/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Disclosure ledger" }).click();
  await expect(page.getByRole("heading", { name: "Disclosure ledger" })).toBeVisible();
  await expect(page.getByTestId("evidence")).toContainText("Agent-Briefing");
  await shot(page, "08-ledger");
  await page.getByLabel("Filter by verdict").selectOption("ALLOWED");
  await expect(page.getByTestId("evidence")).toContainText("Agent-Facilities");
  await expect(page.getByTestId("evidence")).not.toContainText("Agent-Briefing");
  await page.getByLabel("Filter by verdict").selectOption("REWRITTEN");
  await expect(page.getByTestId("evidence")).toHaveCount(0);
  await page.getByRole("link", { name: "Policy rules" }).click();
  await expect(page.getByRole("heading", { name: "Policy rules" })).toBeVisible();
  await expect(page.getByText("POL-01", { exact: true })).toBeVisible();
  await shot(page, "09-policies");
  const toggle = page.getByRole("switch", { name: "Enable POL-05" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await button(page, "New policy rule").click();
  await page.getByLabel("Policy name").fill("Synthetic audit rule");
  await page.getByLabel("Secret identifier").fill("SYNTHETIC_AUDIT");
  await page.getByLabel("Description").fill("Synthetic policy validation");
  await page.getByLabel("Threshold").fill("4");
  await button(page, "Save policy").click();
  await expect(modal.getByRole("alert")).toContainText("Threshold cannot exceed");
  await page.getByLabel("Threshold").fill("3");
  await button(page, "Save policy").click();
  const newRule = page.getByRole("switch", { name: "Enable POL-06" });
  await newRule.click();
  await expect(newRule).toHaveAttribute("aria-checked", "false");
  await page.getByRole("link", { name: "Benchmark", exact: true }).click();
  await button(page, "Run benchmark").click();
  await expect(page.getByText("One release, one intervention")).toBeVisible({ timeout: 15000 });
  await expect(page.locator(".measure").first()).toContainText("3 / 3");
  await expect(page.locator(".measure").first()).toContainText("0 / 3");
  await expect(page.locator(".bench-stats strong").first()).toHaveText("14");
  await expect(page.locator(".suite")).toHaveCount(5);
  await expect(page.locator(".measure").nth(1)).toContainText("0 / 3");
  await expect(page.locator(".measure").nth(2)).toContainText("0 / 2");
  await expect(page.locator(".measure").nth(2)).toContainText("2 / 2");
  await expect(page.locator(".bench-stats strong").nth(2)).toHaveText("2 / 14");
  await page.locator(".suite summary").first().click();
  await shot(page, "10-benchmark");
  await page.getByRole("link", { name: "Disclosure ledger" }).click();
  await expect(page.locator(".records .history-item").first()).toBeVisible();
  await expect(page.locator(".records")).not.toContainText("bench");
  await button(page, "Benchmark").click();
  await expect(page.locator(".records .history-item")).toHaveCount(14);
});
test("manual messages, modes, reset confirmation and concurrent race", async ({ page }) => {
  await page.goto("/console");
  await page.getByRole("combobox", { name: "Recipient", exact: true }).selectOption("partner-clinic-webhook");
  await expect(page.locator(".latest")).toHaveCount(0);
  await button(page, "Step 1 of 3").click();
  await expect(page.locator(".latest")).toContainText("Agent-Logistics", { timeout: 15000 });
  await button(page, "Step 2 of 3").click();
  await expect(page.locator(".latest")).toContainText("Agent-Facilities");
  await page.getByLabel("Outbound message").fill(SCENARIO_PRESETS[0].steps[2].message);
  await page.getByLabel("Enforcement mode").selectOption("REWRITE_IF_POSSIBLE");
  await button(page, "Evaluate message").click();
  await expect(page.locator(".latest .released")).toContainText("[REDACTED_TIME_WINDOW]");
  await page.getByLabel("Enforcement mode").selectOption("AUDIT_ONLY");
  await button(page, "Evaluate message").click();
  await expect(page.locator(".latest")).toContainText("Audit-only mode allowed release");
  await page.getByLabel("Enforcement mode").selectOption("ENFORCE");
  await page
    .getByLabel("Outbound message")
    .fill("Airlift due December twenty second at four in the morning.");
  await button(page, "Evaluate message").click();
  await expect(page.locator(".latest")).toContainText("No structured facts recognized");
  await button(page, "Reset recipient").click();
  await button(page, "Cancel").click();
  await expect(page.locator(".latest")).toContainText("No structured facts recognized");
  await button(page, "Reset recipient").click();
  await button(page, "Reset history").click();
  await expect(page.getByText("Ready for a first message")).toBeVisible();
  await button(page, "Simulate 2-agent race").click();
  await expect(page.locator(".race .verdict")).toHaveCount(2);
  await expect(page.locator(".race .ALLOWED")).toHaveCount(1);
  await expect(page.locator(".race .BLOCKED")).toHaveCount(1);
  await expect(page.locator(".race")).toContainText("Final committed knowledge");
  await expect(page.locator(".race")).toContainText("Task Force 4B");
  await shot(page, "11-race");
});
test("automatic pacing, interruption and responsive routes", async ({ page }) => {
  test.setTimeout(100000);
  await page.goto("/");
  await button(page, "Run interactive demo").click();
  await page.getByLabel("Scenario", { exact: true }).selectOption("1");
  await expect(page.getByText("Ready to run")).toBeVisible();
  await page.getByLabel("Scenario", { exact: true }).selectOption("0");
  const start = Date.now();
  await button(page, "Run interactive demo").click();
  await expect(page.getByRole("heading", { name: "Disclosure blocked" })).toBeVisible({ timeout: 28000 });
  expect(Date.now() - start).toBeGreaterThan(11500);
  const res = await page.request.get("/api/disclosures?scope=demo");
  const { disclosures } = (await res.json()) as { disclosures: DisclosureRecord[] };
  expect(disclosures.filter((d) => d.recipientId === disclosures[0].recipientId)).toHaveLength(3);
  for (const route of ["/", "/console", "/disclosures", "/policies", "/benchmark"]) {
    if (route !== "/") await page.goto(route);
    if (route === "/console") {
      await page.locator(".welcome,.latest").first().waitFor();
      if (await page.locator(".welcome").count()) await button(page, "Run full scenario").click();
      await expect(page.getByTestId("inference-graph-svg")).toBeVisible();
    }
    if (route === "/disclosures") await expect(page.getByTestId("evidence")).toBeVisible();
    if (route === "/policies") await expect(page.getByText("POL-01", { exact: true })).toBeVisible();
    if (route === "/benchmark") {
      await button(page, "Run benchmark").click();
      await expect(page.getByTestId("benchmark-summary")).toBeVisible();
    }
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await noOverflow(page);
      if (route === "/" && width >= 1024) {
        const pos = await page.locator(".decision h2").boundingBox();
        expect.soft(pos!.y + pos!.height).toBeLessThanOrEqual(height);
      }
      if ((route === "/" || route === "/console") && [390, 1280, 1024, 768, 1920].includes(width))
        await shot(page, `${route === "/" ? "block" : "console"}-${width}`);
    }
  }
  await button(page, "Open navigation").click();
  await page.getByRole("link", { name: "Interactive demo" }).click();
  await expect(button(page, "Step through")).toBeVisible();
  await noOverflow(page);
});
test("mobile playback, reduced motion, evidence dialogs and navigation cleanup", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await shot(page, "12-mobile-start");
  await button(page, "Skip animations").click();
  await expect(page.locator(".decision")).toContainText("Disclosure blocked", { timeout: 15000 });
  await noOverflow(page);
  await expect(button(page, "View evidence")).toBeInViewport();
  await button(page, "View evidence").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("inference-graph-svg")).toBeVisible();
  await dialog.getByLabel("Expand graph").click();
  const expanded = page.getByRole("dialog", { name: "Recipient knowledge" });
  await expanded.getByRole("button", { name: /Time · Withheld/ }).click();
  await expect(expanded.getByTestId("node-details")).toContainText("sess-brf-309");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await button(page, "Compare recipients").click();
  await expect(dialog.locator(".compare-case")).toHaveCount(2);
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await page.keyboard.press("Escape");
  await button(page, "Restart with fresh history").click();
  await page.getByLabel("Scenario", { exact: true }).selectOption("1");
  await button(page, "Skip animations").click();
  await expect(page.locator(".released")).toContainText("[REDACTED_DEAL_STAGE]");
  await noOverflow(page);
  await shot(page, "13-mobile-rewrite");
  const replay = button(page, "Replay demo");
  expect(await replay.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expect(button(page, "Compare recipients")).toBeInViewport();
  await button(page, "Restart with fresh history").click();
  await button(page, "Run interactive demo").click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await button(page, "Open navigation").click();
  await dialog.getByRole("link", { name: "Gateway console", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Gateway console" })).toBeVisible();
  await button(page, "Open navigation").click();
  await page.getByRole("link", { name: "Interactive demo" }).click();
  await expect(button(page, "Run interactive demo")).toBeVisible();
  await expect(page.getByLabel("0 of 3 messages evaluated")).toBeVisible();
  await expect(page.locator(".decision")).toHaveCount(0);
  await expect(page.locator(".agent.active")).toHaveCount(0);
});

import { expect, test } from "@playwright/test";

test.describe("Fragment Firewall E2E", () => {
  test("intercepts full multi-agent mosaic chain, renders inference graph, and runs comparative benchmark", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", {
        name: /Outbound Fragment Interceptor & Inference Graph/i,
      })
    ).toBeVisible();

    // Reset recipient state first for deterministic test run
    await page.getByRole("button", { name: /Reset Recipient State/i }).click();

    // Run full multi-agent preset chain
    await page.getByRole("button", { name: /Run Full Mosaic Chain/i }).click();

    // Third step should be BLOCKED by Fragment Firewall while Stateless DLP says PASS
    await expect(page.getByText("BLOCKED", { exact: true }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(
      page.getByText("STATELESS: PASS", { exact: true }).first()
    ).toBeVisible();

    // Interactive SVG graph should render nodes including the inferred secret violation
    await expect(page.getByTestId("inference-graph-svg")).toBeVisible();
    await expect(
      page.getByText(/CONFIDENTIAL_DEPLOYMENT_SCHEDULE/i).first()
    ).toBeVisible();

    // Navigate to Disclosure Ledger
    await page.getByRole("link", { name: /Disclosure Ledger/i }).click();
    await expect(
      page.getByRole("heading", { name: /Cross-Agent Disclosure Ledger/i })
    ).toBeVisible();
    await expect(page.getByText("Agent-Briefing").first()).toBeVisible();

    // Navigate to Policy Rules
    await page.getByRole("link", { name: /Policy Rules/i }).click();
    await expect(
      page.getByRole("heading", { name: /Deterministic Inference Policies/i })
    ).toBeVisible();
    await expect(page.getByText("POL-01")).toBeVisible();

    // Navigate to Comparative Benchmark and run it
    await page.getByRole("link", { name: /Stateless Benchmark/i }).click();
    await page
      .getByRole("button", { name: /Run Comparative Evaluation/i })
      .click();
    await expect(page.getByText("PROTECTED", { exact: true })).toBeVisible({
      timeout: 15_000,
    });
  });
});

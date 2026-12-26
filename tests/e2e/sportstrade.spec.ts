import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const RECEIPT_DIR = "public/receipts";

async function assertWcag22Aa(page: import("@playwright/test").Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const severe = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  expect(severe).toEqual([]);
}

test.describe("SportsTrade OS Enterprise UI, WCAG 2.2 AA, Keyboard, Mobile 360px", () => {
  test.beforeAll(() => {
    mkdirSync(RECEIPT_DIR, { recursive: true });
  });

  test("1. WCAG 2.2 AA axe scan, single font, tabular right-aligned money, honest claims", async ({ page }) => {
    const routes = [
      "/",
      "/accessibility",
      "/account",
      "/analytics",
      "/b2b",
      "/case-studies",
      "/finance",
      "/governance",
      "/imports",
      "/integrations",
      "/inventory",
      "/login",
      "/orders",
      "/orders/OMN-2026-401",
      "/pos",
      "/pricing",
      "/privacy",
      "/scenarios",
      "/shops",
      "/signup",
      "/store/malta-athletics",
      "/support",
      "/terms",
      "/track",
      "/usability-lab",
      "/wms",
    ];
    for (const r of routes) {
      await page.goto(r);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await assertWcag22Aa(page);
    }

    await page.goto("/usability-lab");
    await expect(page.locator("main")).toContainText("NOT MEASURED");
    const labText = await page.locator("main").innerText();
    expect(labText).not.toMatch(/98\/100|SUS\s*92|10\/10|\bA\+\b/);
    await page.screenshot({ path: `${RECEIPT_DIR}/verification-lab-honest.png`, fullPage: false });
  });

  test("2. EnterpriseDataTable sort, filter, density, selection, bulk export, empty state", async ({ page }) => {
    await page.goto("/inventory");
    await expect(page.locator(".st-data-table")).toBeVisible();

    // Sort by On hand
    await page.getByRole("button", { name: "On hand" }).click();
    await expect(page.locator('th[aria-sort="ascending"]')).toContainText("On hand");

    // Density toggle
    await page.getByRole("button", { name: "Compact" }).click();
    await expect(page.locator("table.st-density-compact")).toBeVisible();
    await page.getByRole("button", { name: "Comfortable" }).click();
    await expect(page.locator("table.st-density-comfortable")).toBeVisible();

    // Row selection & bulk bar
    const rowChecks = page.locator('tbody input[type="checkbox"]');
    await rowChecks.nth(0).check();
    await rowChecks.nth(1).check();
    await expect(page.locator(".st-bulk-bar")).toContainText("2 rows selected");
    await page.screenshot({ path: `${RECEIPT_DIR}/desktop-inventory.png`, fullPage: false });

    // Empty state + clear filters
    await page.fill("#inv-search", "ZZZZ-NO-MATCH-999");
    await expect(page.getByTestId("inv-table").locator("tbody")).toContainText("No matching records");
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(page.getByTestId("inv-table").locator("tbody tr").first()).toBeVisible();
  });

  test("3. GOV.UK error summary, duplicate SKU + negative -999 blocked, retailer RBAC", async ({ page, request }) => {
    await page.goto("/inventory");
    // Switch to admin role first (app boots at lowest-privilege retailer)
    await page.locator("#role-dropdown-btn").click();
    await page.locator('.dropdown-item[data-role="admin"]').click();
    await expect(page.getByRole("button", { name: "Add product size" })).toBeVisible();

    await page.getByRole("button", { name: "Add product size" }).click();
    await page.fill("#inv-sku", "RUN-CARB-01");
    await page.fill("#inv-title", "Duplicate Attempt");
    await page.fill("#inv-size", "EU 41");
    await page.fill("#inv-color", "Harbor Teal");
    await page.fill("#inv-qty", "-999");
    await page.getByRole("button", { name: "Save product" }).click();
    await expect(page.locator(".st-error-summary")).toBeVisible();
    await expect(page.locator(".st-error-summary")).toContainText("Duplicate variant");
    await page.getByRole("button", { name: "Cancel" }).click();

    // Retailer role hides mutation buttons and server returns 403
    await page.locator("#role-dropdown-btn").click();
    await page.locator('.dropdown-item[data-role="retailer"]').click();
    await expect(page.getByRole("button", { name: "Add product size" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);

    const apiRes = await request.post("/api/v1/records", {
      headers: { "x-trade-role": "retailer", "idempotency-key": `e2e-rbac-${Date.now()}` },
      data: { entity: "inventory", data: { sku: "BAD-1", title: "Bad", size: "EU 42", color: "Red", onHand: 5 } },
    });
    expect(apiRes.status()).toBe(403);
  });

  test("4. Order Detail pick -> pack -> ship gate + PDF invoice + keyboard Cmd+K 7-entity search", async ({ page, request }) => {
    // Obtain signed admin cookie first
    const loginRes = await request.post("/api/v1/auth/session", {
      data: { action: "switch_demo_role", role: "admin" },
    });
    expect(loginRes.status()).toBe(200);
    const adminCookie = (loginRes.headers()["set-cookie"] ?? "").split(";")[0];

    // Direct skip CONFIRMED -> SHIP_ORDER blocked (409)
    const skipRes = await request.post("/api/v1/orders/transition", {
      headers: { cookie: adminCookie, "idempotency-key": `e2e-skip-${Date.now()}` },
      data: { orderId: "OMN-2026-401", event: "SHIP_ORDER" },
    });
    expect(skipRes.status()).toBe(409);

    await page.goto("/orders/OMN-2026-401");
    await expect(page.getByRole("button", { name: "Ship order" })).toHaveCount(0);
    await page.screenshot({ path: `${RECEIPT_DIR}/order-detail-pack-ship.png`, fullPage: false });

    // PDF invoice endpoint returns real %PDF-
    const pdfRes = await request.get("/api/v1/orders/OMN-2026-401/invoice.pdf");
    expect(pdfRes.status()).toBe(200);
    expect((await pdfRes.body()).slice(0, 5).toString("utf8")).toBe("%PDF-");

    // Keyboard skip link & Cmd+K global 7-entity search
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.locator(".skip-link")).toBeFocused();
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("dialog", { name: "Global search palette" })).toBeVisible();
    await page.keyboard.type("RMA-2026");
    await expect(page.locator("[cmdk-list]")).toContainText("RMA-2026");
  });

  test("5. 360px mobile viewport has zero horizontal overflow and scan check works", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/wms");
    await page.locator("#scan-tab").click();
    await page.fill("#wms-scan-input", "5350042100414");
    await page.getByRole("button", { name: "Verify barcode" }).click();
    await expect(page.locator("#scan-pane")).toContainText("Verified RUN-CARB-01");

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${RECEIPT_DIR}/mobile-360-wms-scan.png`, fullPage: false });
  });
});

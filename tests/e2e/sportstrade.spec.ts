import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function assertWcagClean(page: import("@playwright/test").Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const severe = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  expect(severe).toEqual([]);
}

test("SportsTrade OS multi-page ERP E2E and WCAG 2.2 AA check", async ({ page }) => {
  // 1. Overview dashboard
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Import, B2B, B2C & WMS");
  await assertWcagClean(page);
  await page.getByRole("button", { name: /Get Started: Verify Audit Chain/i }).click();
  await expect(page.locator("pre.receipt")).toContainText('"valid": true');

  // 2. Imports & Customs page
  await page.locator("aside.erp-sidebar").getByRole("link", { name: /Import & Customs/i }).click();
  await expect(page).toHaveURL(/\/imports/);
  await assertWcagClean(page);
  await page.selectOption("#role-switcher", "buyer");
  await page.getByRole("button", { name: /Test Gate \(Expect 422 ST-2001\)/i }).click();
  await expect(page.locator("pre.receipt")).toContainText("ST-2001");

  // 3. B2B Credit & Margin page (RBAC 403 -> admin approve)
  await page.locator("aside.erp-sidebar").getByRole("link", { name: /B2B Credit & Margin/i }).click();
  await expect(page).toHaveURL(/\/b2b/);
  await assertWcagClean(page);
  await page.selectOption("#role-switcher", "retailer");
  await page.getByRole("button", { name: /Approve QT-2026-101/i }).click();
  await expect(page.locator("pre.receipt")).toContainText("ST-1013");

  // 4. Inventory & Replenishment page
  await page.locator("aside.erp-sidebar").getByRole("link", { name: /Ledger & Replenish/i }).click();
  await expect(page).toHaveURL(/\/inventory/);
  await assertWcagClean(page);
  await page.getByRole("button", { name: /Reserve 5x EU 42/i }).click();
  await expect(page.locator("pre.receipt")).toContainText('"replayed"');

  // 5. Hal Far WMS page
  await page.locator("aside.erp-sidebar").getByRole("link", { name: /Hal Far WMS/i }).click();
  await expect(page).toHaveURL(/\/wms/);
  await assertWcagClean(page);

  // 6. Governance & Audit page
  await page.locator("aside.erp-sidebar").getByRole("link", { name: /Fraud, Flags & Audit/i }).click();
  await expect(page).toHaveURL(/\/governance/);
  await assertWcagClean(page);
  await page.getByRole("button", { name: /Screen Risk Order \(BLOCK\)/i }).click();
  await expect(page.locator("pre.receipt")).toContainText("BLOCK_HOLD");
});

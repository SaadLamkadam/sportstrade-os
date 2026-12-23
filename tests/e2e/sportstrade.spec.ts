import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function assertWcagClean(page: import("@playwright/test").Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const severe = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  expect(severe).toEqual([]);
}

test("SportsTrade OS single-font semi-dark CRUD E2E and WCAG 2.2 AA check", async ({ page }) => {
  // 1. Overview dashboard
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Malta Sports Trade Hub");
  await assertWcagClean(page);

  // Verify single unified font family (IBM Plex Sans) across h1, body, and tabular numerals
  const fonts = await page.evaluate(() => ({
    h1: getComputedStyle(document.querySelector("h1")!).fontFamily,
    body: getComputedStyle(document.body).fontFamily,
    num: getComputedStyle(document.querySelector(".num")!).fontFamily,
  }));
  expect(fonts.h1).toContain("IBM Plex Sans");
  expect(fonts.body).toContain("IBM Plex Sans");
  expect(fonts.num).toContain("IBM Plex Sans");

  await page.getByRole("button", { name: /Check Activity Log/i }).click();
  await expect(page.locator("main").getByRole("status")).toContainText("All clear");

  // 2. Incoming Ships (/imports)
  await page.locator("aside.st-sidebar").getByRole("link", { name: /Incoming Ships/i }).click();
  await expect(page).toHaveURL(/\/imports/);
  await assertWcagClean(page);
  await page.getByRole("button", { name: /Check Missing Papers/i }).click();
  await expect(page.locator("main").getByRole("status")).toContainText("Paused");
  await page.getByRole("button", { name: /Complete Papers & Release/i }).click();
  await expect(page.locator("main").getByRole("status")).toContainText("cleared");

  // 3. Wholesale & Credit (/b2b) - Bootstrap Popper dropdown role switch
  await page.locator("aside.st-sidebar").getByRole("link", { name: /Wholesale & Credit/i }).click();
  await expect(page).toHaveURL(/\/b2b/);
  await assertWcagClean(page);
  await page.locator("#role-dropdown-btn").click();
  await page.locator('.dropdown-item[data-role="retailer"]').click();
  await page.getByRole("button", { name: "Approve", exact: true }).first().click();
  await expect(page.locator("main").getByRole("status")).toContainText("Manager (Admin)");

  // Switch back to admin for inventory CRUD
  await page.locator("#role-dropdown-btn").click();
  await page.locator('.dropdown-item[data-role="admin"]').click();

  // 4. Stock by Size (/inventory) - Full CRUD lifecycle
  await page.locator("aside.st-sidebar").getByRole("link", { name: /Stock by Size/i }).click();
  await expect(page).toHaveURL(/\/inventory/);
  await assertWcagClean(page);

  await page.getByRole("button", { name: /Add Product Size/i }).click();
  await page.fill("#inv-sku", "TEST-SHOE-99");
  await page.fill("#inv-title", "E2E Tempo Runner");
  await page.fill("#inv-size", "EU 44");
  await page.fill("#inv-color", "Cobalt");
  await page.fill("#inv-qty", "25");
  await page.getByRole("button", { name: /Save Product/i }).click();
  await expect(page.locator("main").getByRole("status")).toContainText("TEST-SHOE-99");

  await page.fill("#sku-filter", "TEST-SHOE-99");
  await expect(page.locator("#stock-pane tbody")).toContainText("TEST-SHOE-99");
  await page.getByRole("button", { name: "Delete", exact: true }).first().click();
  await expect(page.locator("main").getByRole("status")).toContainText("Removed TEST-SHOE-99");

  // 5. Picking & Returns (/wms)
  await page.locator("aside.st-sidebar").getByRole("link", { name: /Picking & Returns/i }).click();
  await expect(page).toHaveURL(/\/wms/);
  await assertWcagClean(page);

  // 6. Store Safety & Log (/governance)
  await page.locator("aside.st-sidebar").getByRole("link", { name: /Order Safety & Log/i }).click();
  await expect(page).toHaveURL(/\/governance/);
  await assertWcagClean(page);
  await page.getByRole("button", { name: /Check Suspicious Bulk Order/i }).click();
  await expect(page.locator("main").getByRole("status")).toContainText("Held for review");
});

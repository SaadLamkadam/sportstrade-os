import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function assertWcagClean(page: import("@playwright/test").Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const severe = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  expect(severe).toEqual([]);
}

test("SportsTrade OS Vuexy intern-friendly multi-page E2E and WCAG 2.2 AA check", async ({ page }) => {
  // 1. Overview dashboard
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Malta Sports Trade Hub");
  await assertWcagClean(page);
  await page.getByRole("button", { name: /Check Activity Log/i }).click();
  await expect(page.getByRole("status")).toContainText("All clear");

  // 2. Incoming Ships (/imports)
  await page.locator("aside.vx-sidebar").getByRole("link", { name: /Incoming Ships/i }).click();
  await expect(page).toHaveURL(/\/imports/);
  await assertWcagClean(page);
  await page.getByRole("button", { name: /Check Missing Papers/i }).click();
  await expect(page.getByRole("status")).toContainText("Paused");
  await page.getByRole("button", { name: /Complete Papers & Release/i }).click();
  await expect(page.getByRole("status")).toContainText("cleared");

  // 3. Wholesale & Credit (/b2b)
  await page.locator("aside.vx-sidebar").getByRole("link", { name: /Wholesale & Credit/i }).click();
  await expect(page).toHaveURL(/\/b2b/);
  await assertWcagClean(page);
  await page.selectOption("#role-switcher", "retailer");
  await page.getByRole("button", { name: "Approve", exact: true }).first().click();
  await expect(page.getByRole("status")).toContainText("Manager (Admin)");

  // 4. Stock by Size (/inventory)
  await page.locator("aside.vx-sidebar").getByRole("link", { name: /Stock by Size/i }).click();
  await expect(page).toHaveURL(/\/inventory/);
  await assertWcagClean(page);
  await page.getByRole("button", { name: /Reserve 5 Pairs/i }).click();
  await expect(page.getByRole("status")).toContainText(/Reserved|Already reserved/i);

  // 5. Picking & Returns (/wms)
  await page.locator("aside.vx-sidebar").getByRole("link", { name: /Picking & Returns/i }).click();
  await expect(page).toHaveURL(/\/wms/);
  await assertWcagClean(page);

  // 6. Store Safety & Log (/governance)
  await page.locator("aside.vx-sidebar").getByRole("link", { name: /Order Safety & Log/i }).click();
  await expect(page).toHaveURL(/\/governance/);
  await assertWcagClean(page);
  await page.getByRole("button", { name: /Check Suspicious Bulk Order/i }).click();
  await expect(page.getByRole("status")).toContainText("Held for review");
});

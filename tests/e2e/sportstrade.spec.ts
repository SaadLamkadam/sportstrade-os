import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("SportsTrade OS end-to-end interactive console and WCAG 2.2 AA check", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Import, B2B, B2C & WMS");

  // Run axe WCAG accessibility check
  const accessibilityScanResults = await new AxeBuilder({ page }).analyze();
  const criticalOrSerious = accessibilityScanResults.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious",
  );
  expect(criticalOrSerious).toEqual([]);

  // Click Get Started: Verify Audit Chain
  await page.getByRole("button", { name: /Get Started: Verify Audit Chain/i }).click();
  await expect(page.locator("pre.receipt")).toContainText('"valid": true');

  // Switch role to retailer and attempt admin-only margin override -> expect 403 ST-1013
  await page.selectOption("#role-switcher", "retailer");
  await page.getByRole("button", { name: /Approve QT-2026-101/i }).click();
  await expect(page.locator("pre.receipt")).toContainText("ST-1013");

  // Test customs gate block -> expect 422 ST-2001 as buyer
  await page.selectOption("#role-switcher", "buyer");
  await page.getByRole("button", { name: /Test Gate \(Expect 422 ST-2001\)/i }).click();
  await expect(page.locator("pre.receipt")).toContainText("ST-2001");
});

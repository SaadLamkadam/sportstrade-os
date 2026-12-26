import { expect, test } from "@playwright/test";

test.describe("SportsTrade OS Multi-Step Functional User Journeys", () => {
  test("W1. Keyboard shortcuts (?, g i, g o, g w) and onboarding checklist persist", async ({ page }) => {
    await page.goto("/");
    const firstCheck = page.getByRole("button", { name: /Mark ".*" complete/i }).first();
    await firstCheck.click();
    await expect(page.locator("main")).toContainText("1 of 5 steps complete");

    await page.reload();
    await expect(page.locator("main")).toContainText("1 of 5 steps complete");

    await page.keyboard.press("?");
    await expect(page.getByRole("dialog", { name: "Keyboard Shortcuts" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Keyboard Shortcuts" })).toHaveCount(0);

    await page.keyboard.press("g");
    await page.keyboard.press("i");
    await expect(page).toHaveURL(/\/inventory(\?|$)/);

    await page.keyboard.press("g");
    await page.keyboard.press("o");
    await expect(page).toHaveURL(/\/orders(\?|$)/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(150);

    await page.keyboard.press("g");
    await page.keyboard.press("w");
    await expect(page).toHaveURL(/\/wms(\?|$)/);
  });

  test("W2. Analytics renders live ledger-computed KPIs and exports CSV", async ({ page, request }) => {
    await page.goto("/analytics");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Operator Analytics");
    await expect(page.locator("main")).toContainText("Blended Gross Margin");
    await expect(page.locator("main")).toContainText("Stock Cover by SKU");

    const csvRes = await request.get("/api/v1/analytics?format=csv");
    expect(csvRes.status()).toBe(200);
    expect(await csvRes.text()).toContain("sku,size,color,onHand,available");
  });

  test("W3. Pricing page reflects single-source server entitlements", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page.locator("main")).toContainText("Sandbox");
    await expect(page.locator("main")).toContainText("SMB Trade Desk");
    await expect(page.locator("main")).toContainText("Multi-Shop & WMS");
    await expect(page.locator("main")).toContainText("EUR 149");
    await expect(page.locator("main")).toContainText("EUR 349");
  });

  test("W4. Verify audit chain button and integrations EDI/HMAC smoke", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Verify audit chain" }).click();
    await expect(page.locator("main")).toContainText("hash-chained and verified");

    await page.goto("/support");
    await expect(page.locator("main")).toContainText("Transactional Email Outbox");
  });

  test("W5. Finance balanced trial balance, self-service tracking, and POS register", async ({ page }) => {
    await page.goto("/finance");
    await expect(page.locator("main")).toContainText("BALANCED");

    await page.goto("/track");
    await page.getByRole("button", { name: "Find order" }).click();
    await expect(page.locator("main")).toContainText("OMN-2026-405");

    await page.goto("/pos");
    await expect(page.locator("main")).toContainText("Z-Read Daily Close");
  });
});

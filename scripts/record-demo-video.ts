import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const BASE_URL = process.env.DEMO_BASE_URL || "https://sportstrade-os.vercel.app";
const OUT_DIR = join(process.cwd(), "public/demo");
const FRAMES_DIR = join(process.cwd(), ".tmp-demo-frames");
const OUTPUT_MP4 = join(OUT_DIR, "sportstrade-os-90s-demo.mp4");

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  rmSync(FRAMES_DIR, { recursive: true, force: true });
  mkdirSync(FRAMES_DIR, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(BASE_URL, { waitUntil: "networkidle" });

  // Inject compact blueprint chapter HUD overlay
  await page.evaluate(() => {
    const hud = document.createElement("div");
    hud.id = "demo-hud";
    hud.style.cssText =
      "position:fixed;bottom:16px;right:16px;z-index:9999;background:#0b1d22;color:#f1f5f4;border:2px solid #0b6e6a;padding:10px 14px;font-family:monospace;font-size:13px;border-radius:3px;max-width:420px;";
    hud.textContent = "SPORTSTRADE OS // 1 OF 6: FREEPORT BLUEPRINT & TELEMETRY";
    document.body.appendChild(hud);
  });

  const setHud = async (text: string) => {
    await page.evaluate((t) => {
      const el = document.getElementById("demo-hud");
      if (el) el.textContent = t;
    }, text);
  };

  const frames: Array<{ file: string; seconds: number }> = [];
  const snap = async (name: string, seconds: number) => {
    const file = join(FRAMES_DIR, `${name}.png`);
    await page.screenshot({ path: file, fullPage: false });
    frames.push({ file, seconds });
  };

  // Chapter 1 (0-15s): Hero & Verify SHA-256 Audit Chain
  await setHud("CHAPTER 1/6 (0:00-0:15): FREEPORT TELEMETRY & AUDIT CHAIN");
  await snap("01-hero", 7.5);
  await page.getByRole("button", { name: /Get Started: Verify Audit Chain/i }).click();
  await page.waitForTimeout(600);
  await snap("02-audit-verified", 7.5);

  // Chapter 2 (15-30s): Landed Cost Engine FX Stress & EUR.1 FTA
  await page.locator("#trade-customs").scrollIntoViewIfNeeded();
  await setHud("CHAPTER 2/6 (0:15-0:30): LANDED COST FX & EUR.1 FTA ENGINE");
  await page.selectOption("#fx-select", "USD_SPIKE_100");
  await page.getByRole("button", { name: /Run Landed Cost Calculation/i }).click();
  await page.waitForTimeout(600);
  await snap("03-landed-cost-usd", 7.5);
  await page.locator('#trade-customs input[type="checkbox"]').check();
  await page.getByRole("button", { name: /Run Landed Cost Calculation/i }).click();
  await page.waitForTimeout(600);
  await snap("04-landed-cost-fta", 7.5);

  // Chapter 3 (30-45s): Customs Gate 422 Hold -> Verified Release
  await setHud("CHAPTER 3/6 (0:30-0:45): MALTA FREEPORT CUSTOMS GATE");
  await page.getByRole("button", { name: /Test Gate \(Expect 422 ST-2001\)/i }).click();
  await page.waitForTimeout(600);
  await snap("05-customs-hold", 7.5);
  await page.getByRole("button", { name: /Verify EUR\.1\/SAD & Clear/i }).click();
  await page.waitForTimeout(600);
  await snap("06-customs-cleared", 7.5);

  // Chapter 4 (45-60s): B2B Credit Hold & RBAC Margin Approval
  await page.locator("#b2b-pricing").scrollIntoViewIfNeeded();
  await setHud("CHAPTER 4/6 (0:45-1:00): B2B CREDIT & RBAC 403 -> ADMIN");
  await page.selectOption("#role-switcher", "retailer");
  await page.getByRole("button", { name: /Approve QT-2026-101/i }).click();
  await page.waitForTimeout(600);
  await snap("07-rbac-403", 7.5);
  await page.selectOption("#role-switcher", "admin");
  await page.getByRole("button", { name: /Approve QT-2026-101/i }).click();
  await page.waitForTimeout(600);
  await snap("08-admin-approved", 7.5);

  // Chapter 5 (60-75s): Event-Sourced Ledger & Serpentine WMS Wave
  await page.locator("#inventory-wms").scrollIntoViewIfNeeded();
  await setHud("CHAPTER 5/6 (1:00-1:15): LEDGER IDEMPOTENCY & WMS WAVE");
  await page.getByRole("button", { name: /Reserve 5x EU 42/i }).click();
  await page.waitForTimeout(600);
  await snap("09-ledger-reserve", 7.5);
  await page.getByRole("button", { name: /Release Wave & Log Audit/i }).click();
  await page.waitForTimeout(600);
  await snap("10-wms-wave", 7.5);

  // Chapter 6 (75-90s): B2C Fraud Block & Final Audit Chain Proof
  await page.locator("#governance").scrollIntoViewIfNeeded();
  await setHud("CHAPTER 6/6 (1:15-1:30): B2C FRAUD SHIELD & GOVERNANCE");
  await page.getByRole("button", { name: /Screen Risk Order \(BLOCK\)/i }).click();
  await page.waitForTimeout(600);
  await snap("11-fraud-block", 7.5);
  await page.locator("#case-studies").scrollIntoViewIfNeeded();
  await setHud("SPORTSTRADE OS // 90S WALKTHROUGH COMPLETE (SYNTHETIC)");
  await snap("12-case-studies", 7.5);

  await browser.close();

  const concatLines = frames.map((f) => `file '${f.file}'\nduration ${f.seconds}`).join("\n");
  const concatFile = join(FRAMES_DIR, "concat.txt");
  writeFileSync(concatFile, `${concatLines}\nfile '${frames[frames.length - 1].file}'\n`, "utf8");

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      concatFile,
      "-vf",
      "scale=1280:720,format=yuv420p",
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "24",
      "-movflags",
      "+faststart",
      OUTPUT_MP4,
    ],
    { stdio: "inherit" },
  );

  rmSync(FRAMES_DIR, { recursive: true, force: true });
  console.log(`Saved 90s demo video to ${OUTPUT_MP4}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const BASE_URL = process.env.DEMO_BASE_URL || "http://127.0.0.1:3125";
const OUT_DIR = join(process.cwd(), "public/demo");
const FRAMES_DIR = join(process.cwd(), ".tmp-demo-frames");
const OUTPUT_MP4 = join(OUT_DIR, "sportstrade-os-90s-demo.mp4");

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  rmSync(FRAMES_DIR, { recursive: true, force: true });
  mkdirSync(FRAMES_DIR, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

  const injectHud = async (text: string) => {
    await page.evaluate((t) => {
      let hud = document.getElementById("demo-hud");
      if (!hud) {
        hud = document.createElement("div");
        hud.id = "demo-hud";
        hud.style.cssText =
          "position:fixed;bottom:14px;right:14px;z-index:9999;background:#1e3a8a;color:#ffffff;border:2px solid #93c5fd;padding:9px 14px;font-family:monospace;font-size:12px;font-weight:700;border-radius:4px;box-shadow:0 4px 12px rgba(0,0,0,0.28);";
        document.body.appendChild(hud);
      }
      hud.textContent = t;
    }, text);
  };

  const frames: Array<{ file: string; seconds: number }> = [];
  const snap = async (name: string, seconds: number, hudText: string) => {
    await injectHud(hudText);
    const file = join(FRAMES_DIR, `${name}.png`);
    await page.screenshot({ path: file, fullPage: false });
    frames.push({ file, seconds });
  };

  // Chapter 1 (0-15s): Overview Dashboard & SHA-256 Audit
  await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
  await snap("01-overview", 7.5, "CHAPTER 1/6 (0:00-0:15): OVERVIEW DASHBOARD & KPI TILES");
  await page.getByRole("button", { name: /Get Started: Verify Audit Chain/i }).click();
  await page.waitForTimeout(500);
  await snap("02-audit-ok", 7.5, "CHAPTER 1/6: SHA-256 AUDIT CHAIN VERIFIED");

  // Chapter 2 (15-30s): /imports Landed Cost FX + EUR.1 FTA
  await page.goto(`${BASE_URL}/imports`, { waitUntil: "networkidle" });
  await page.selectOption("#fx-select", "USD_SPIKE_100");
  await page.getByRole("button", { name: /Run Landed Cost Calculation/i }).click();
  await page.waitForTimeout(500);
  await snap("03-imports-usd", 7.5, "CHAPTER 2/6 (0:15-0:30): /imports CIF LANDED COST (USD SPIKE)");
  await page.getByRole("button", { name: /Test Gate \(Expect 422 ST-2001\)/i }).click();
  await page.waitForTimeout(500);
  await snap("04-imports-gate", 7.5, "CHAPTER 2/6: CUSTOMS CHECKLIST GATE (422 ST-2001)");

  // Chapter 3 (30-45s): /b2b Credit Hold & RBAC Margin Approval
  await page.goto(`${BASE_URL}/b2b`, { waitUntil: "networkidle" });
  await page.selectOption("#role-switcher", "retailer");
  await page.getByRole("button", { name: /Approve QT-2026-101/i }).click();
  await page.waitForTimeout(500);
  await snap("05-b2b-403", 7.5, "CHAPTER 3/6 (0:30-0:45): /b2b RBAC BLOCK (403 ST-1013)");
  await page.selectOption("#role-switcher", "admin");
  await page.getByRole("button", { name: /Approve QT-2026-101/i }).click();
  await page.waitForTimeout(500);
  await snap("06-b2b-approved", 7.5, "CHAPTER 3/6: /b2b ADMIN MARGIN OVERRIDE APPROVED");

  // Chapter 4 (45-60s): /inventory Size-Color Ledger & Replenishment
  await page.goto(`${BASE_URL}/inventory`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Reserve 5x EU 42/i }).click();
  await page.waitForTimeout(500);
  await snap("07-inv-reserve", 7.5, "CHAPTER 4/6 (0:45-1:00): /inventory IDEMPOTENT RESERVE");
  await page.getByRole("button", { name: /Optimize Replenishment & MOQ/i }).click();
  await page.waitForTimeout(500);
  await snap("08-inv-moq", 7.5, "CHAPTER 4/6: EU 39-45 SIZE-CURVE MOQ OPTIMIZER");

  // Chapter 5 (60-75s): /wms Serpentine Wave & Returns Grading
  await page.goto(`${BASE_URL}/wms`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Release Wave & Log Audit/i }).click();
  await page.waitForTimeout(500);
  await snap("09-wms-wave", 7.5, "CHAPTER 5/6 (1:00-1:15): /wms SERPENTINE WAVE (-42.2%)");
  await page.getByRole("button", { name: /Grade C \(Defect Claim\)/i }).click();
  await page.waitForTimeout(500);
  await snap("10-wms-rma", 7.5, "CHAPTER 5/6: RMA GRADE C SUPPLIER DEFECT CLAIM");

  // Chapter 6 (75-90s): /governance Fraud Shield & /case-studies
  await page.goto(`${BASE_URL}/governance`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Screen Risk Order \(BLOCK\)/i }).click();
  await page.waitForTimeout(500);
  await snap("11-gov-fraud", 7.5, "CHAPTER 6/6 (1:15-1:30): /governance B2C FRAUD BLOCK");
  await page.goto(`${BASE_URL}/case-studies`, { waitUntil: "networkidle" });
  await snap("12-case-studies", 7.5, "SPORTSTRADE OS // 90S MULTI-PAGE WALKTHROUGH (SYNTHETIC)");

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

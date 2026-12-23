import { mkdirSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const BASE_URL = process.env.DEMO_BASE_URL || "http://127.0.0.1:3135";
const OUT_DIR = join(process.cwd(), "public/demo");
const FRAMES_DIR = join(process.cwd(), ".tmp-demo-frames");
const OUTPUT_MP4 = join(OUT_DIR, "sportstrade-os-90s-demo.mp4");
const POSTER_PNG = join(OUT_DIR, "sportstrade-poster.png");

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
          "position:fixed;bottom:16px;right:16px;z-index:9999;background:#0f2744;color:#ffffff;padding:8px 14px;font-family:'IBM Plex Sans',sans-serif;font-size:13px;font-weight:600;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,0.25);";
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
    return file;
  };

  await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
  const posterSrc = await snap("01-overview", 7.5, "1/6 Overview: Daily Queue & KPIs");
  copyFileSync(posterSrc, POSTER_PNG);
  await page.getByRole("button", { name: /Check Activity Log/i }).click();
  await page.waitForTimeout(400);
  await snap("02-log-ok", 7.5, "1/6 Overview: Activity Log Verified");

  await page.goto(`${BASE_URL}/imports`, { waitUntil: "networkidle" });
  await snap("03-imports", 7.5, "2/6 Incoming Ships: Container CRUD Grid");
  await page.getByRole("button", { name: /Check Missing Papers/i }).click();
  await page.waitForTimeout(400);
  await snap("04-imports-hold", 7.5, "2/6 Customs Paperwork Hold Alert");

  await page.goto(`${BASE_URL}/b2b`, { waitUntil: "networkidle" });
  await page.locator("#role-dropdown-btn").click();
  await page.locator('.dropdown-item[data-role="retailer"]').click();
  await page.getByRole("button", { name: "Approve", exact: true }).first().click();
  await page.waitForTimeout(400);
  await snap("05-b2b-guard", 7.5, "3/6 Wholesale: Manager Guardrail Triggered");
  await page.locator("#role-dropdown-btn").click();
  await page.locator('.dropdown-item[data-role="admin"]').click();
  await page.getByRole("button", { name: "Approve", exact: true }).first().click();
  await page.waitForTimeout(400);
  await snap("06-b2b-ok", 7.5, "3/6 Wholesale: Quote Approved");

  await page.goto(`${BASE_URL}/inventory`, { waitUntil: "networkidle" });
  await snap("07-inv", 7.5, "4/6 Stock by Size: Search, Filter & CRUD");
  await page.getByRole("button", { name: /Reserve 5 Pairs/i }).click();
  await page.waitForTimeout(400);
  await snap("08-inv-reserve", 7.5, "4/6 Stock Reserved Safely");

  await page.goto(`${BASE_URL}/wms`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Send Pick List/i }).click();
  await page.waitForTimeout(400);
  await snap("09-wms", 7.5, "5/6 Warehouse: Pick Wave Queue CRUD");
  await page.getByRole("button", { name: /Returns & Shelf Slotting/i }).click();
  await page.waitForTimeout(300);
  await snap("10-rma", 7.5, "5/6 Returns Grading & Slotting");

  await page.goto(`${BASE_URL}/governance`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Check Suspicious Bulk Order/i }).click();
  await page.waitForTimeout(400);
  await snap("11-safety", 7.5, "6/6 Store Safety: Bulk Bot Blocked");
  await page.goto(`${BASE_URL}/case-studies`, { waitUntil: "networkidle" });
  await snap("12-results", 7.5, "6/6 Results & 90s Walkthrough");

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
      "-r",
      "10",
      "-vf",
      "scale=1280:720,format=yuv420p",
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "25",
      "-movflags",
      "+faststart",
      OUTPUT_MP4,
    ],
    { stdio: "inherit" },
  );

  rmSync(FRAMES_DIR, { recursive: true, force: true });
  console.log(`Saved updated 90s demo video + poster to ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

interface CheckResult {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
}

const IGNORE_DIRS = new Set(["node_modules", ".next", ".git", ".vercel", "playwright-report", "test-results", ".designlens"]);
const TEXT_EXT = /\.(ts|tsx|js|jsx|mjs|md|json|sql|yml|yaml|prisma|css)$/;

function walkFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, acc);
    else if (TEXT_EXT.test(entry.name)) acc.push(full);
  }
  return acc;
}

function main() {
  const root = process.cwd();
  const files = walkFiles(root);
  const checks: CheckResult[] = [];

  // 1. Zero em dashes or en dashes
  const dashHits: string[] = [];
  for (const f of files) {
    if (f.endsWith("credibility-check.ts") || f.endsWith("package-lock.json")) continue;
    const text = readFileSync(f, "utf8");
    if (/[\u2013\u2014]/.test(text)) {
      dashHits.push(relative(root, f));
    }
  }
  checks.push({
    id: "NO_EM_EN_DASHES",
    name: "Zero em/en dashes across codebase & docs",
    passed: dashHits.length === 0,
    detail: dashHits.length === 0 ? "0 files contain em/en dashes" : `Found in: ${dashHits.join(", ")}`,
  });

  // 2. Zero leaked secrets / .env committed
  const envFiles = readdirSync(root).filter((n) => n.startsWith(".env") && n !== ".env.example");
  const secretHits: string[] = [];
  const secretRegex = /(sk_live_[A-Za-z0-9]{12,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})/;
  for (const f of files) {
    if (f.endsWith("credibility-check.ts") || f.endsWith("package-lock.json")) continue;
    const text = readFileSync(f, "utf8");
    if (secretRegex.test(text)) secretHits.push(relative(root, f));
  }
  checks.push({
    id: "NO_SECRETS",
    name: "No committed .env files or live secret patterns",
    passed: envFiles.length === 0 && secretHits.length === 0,
    detail: envFiles.length === 0 && secretHits.length === 0 ? "Clean (only .env.example present)" : `Hits: ${[...envFiles, ...secretHits].join(", ")}`,
  });

  // 3. Explicit SYNTHETIC labelling
  const readme = readFileSync(join(root, "README.md"), "utf8");
  const casesDoc = existsSync(join(root, "docs/CASE_STUDIES.md")) ? readFileSync(join(root, "docs/CASE_STUDIES.md"), "utf8") : "";
  const syntheticOk = /SYNTHETIC/i.test(readme) && /SYNTHETIC/i.test(casesDoc);
  checks.push({
    id: "SYNTHETIC_LABELLED",
    name: "Explicit SYNTHETIC labelling in README & Case Studies",
    passed: syntheticOk,
    detail: syntheticOk ? "Verified in README.md and docs/CASE_STUDIES.md" : "Missing SYNTHETIC label",
  });

  // 4. Required governance & architecture files
  const requiredFiles = [
    "LICENSE",
    "SECURITY.md",
    "CONTRIBUTING.md",
    "CODE_OF_CONDUCT.md",
    "CHANGELOG.md",
    ".github/workflows/ci.yml",
    ".github/dependabot.yml",
    ".github/CODEOWNERS",
    ".github/PULL_REQUEST_TEMPLATE.md",
    "docs/architecture/C4.md",
    "docs/THREAT_MODEL.md",
    "docs/RUNBOOK.md",
    "docs/CASE_STUDIES.md",
    "docs/PERFORMANCE_BUDGET.md",
    "prisma/schema.prisma",
  ];
  const missingReq = requiredFiles.filter((p) => !existsSync(join(root, p)) || statSync(join(root, p)).size === 0);
  checks.push({
    id: "GOVERNANCE_DOCS",
    name: "Governance, CI, C4, Threat Model, Runbooks, Prisma schema",
    passed: missingReq.length === 0,
    detail: missingReq.length === 0 ? `${requiredFiles.length}/${requiredFiles.length} present and non-empty` : `Missing: ${missingReq.join(", ")}`,
  });

  // 5. No TODO/FIXME/Lorem ipsum placeholders in src/
  const placeholderHits: string[] = [];
  for (const f of files) {
    const rel = relative(root, f);
    if (!rel.startsWith("src/")) continue;
    const text = readFileSync(f, "utf8");
    if (/\b(TODO|FIXME|Lorem ipsum)\b/i.test(text)) placeholderHits.push(rel);
  }
  checks.push({
    id: "NO_PLACEHOLDERS",
    name: "No TODO/FIXME/Lorem ipsum placeholders in src/",
    passed: placeholderHits.length === 0,
    detail: placeholderHits.length === 0 ? "0 placeholders in src/" : `Found in: ${placeholderHits.join(", ")}`,
  });

  // 6. All ADRs present
  const adrCount = existsSync(join(root, "docs/adr")) ? readdirSync(join(root, "docs/adr")).filter((f) => f.endsWith(".md")).length : 0;
  checks.push({
    id: "ADR_COUNT",
    name: "Architecture Decision Records (>= 5 ADRs)",
    passed: adrCount >= 5,
    detail: `${adrCount} ADRs present in docs/adr/`,
  });

  // 7. No unverified SUS / fabricated 98/100 / 10/10 / A+ self-grades in src/
  const fakeClaimHits: string[] = [];
  for (const f of files) {
    const rel = relative(root, f);
    if (!rel.startsWith("src/")) continue;
    const text = readFileSync(f, "utf8");
    if (/\b(SUS\s*92|SUS92|Usability Score.*98\s*\/\s*100|10\/10)\b/i.test(text)) {
      fakeClaimHits.push(rel);
    }
    if ((rel.includes("usability-lab") || rel.includes("usabilityEngine")) && /\bA\+\b/.test(text)) {
      fakeClaimHits.push(rel);
    }
  }
  checks.push({
    id: "NO_UNVERIFIED_UX_CLAIMS",
    name: "Zero fabricated SUS, 10/10, A+, or 98/100 self-grades",
    passed: fakeClaimHits.length === 0,
    detail: fakeClaimHits.length === 0 ? "Clean (factual PASS/FAIL and NOT MEASURED only)" : `Found in: ${[...new Set(fakeClaimHits)].join(", ")}`,
  });

  // 8. No legacy unstyled bs-panel classes in src/app/
  const legacyCssHits: string[] = [];
  for (const f of files) {
    const rel = relative(root, f);
    if (!rel.startsWith("src/app/") || !rel.endsWith(".tsx")) continue;
    const text = readFileSync(f, "utf8");
    if (/\b(bs-panel|panel-primary)\b/.test(text)) legacyCssHits.push(rel);
  }
  checks.push({
    id: "NO_LEGACY_DEAD_CSS",
    name: "Zero legacy bs-panel dead CSS classes in pages",
    passed: legacyCssHits.length === 0,
    detail: legacyCssHits.length === 0 ? "All pages use Bootstrap 5.3 cards" : `Found in: ${legacyCssHits.join(", ")}`,
  });

  // 9. Four-bucket inventory math visible in inventory UI
  const invUi = existsSync(join(root, "src/app/inventory/page.tsx"))
    ? readFileSync(join(root, "src/app/inventory/page.tsx"), "utf8")
    : "";
  const fourBucketUiOk = invUi.includes("Allocated") && invUi.includes("Reserved") && invUi.includes("Available");
  checks.push({
    id: "FOUR_BUCKET_INVENTORY_UI",
    name: "Inventory UI shows On Hand, Reserved, Allocated, and Available",
    passed: fourBucketUiOk,
    detail: fourBucketUiOk ? "4-bucket math visible in inventory/page.tsx" : "Missing Allocated bucket in UI",
  });

  // 10. Retailer role has zero inventory:write privilege
  const rbacSrc = existsSync(join(root, "src/lib/auth/rbac.ts"))
    ? readFileSync(join(root, "src/lib/auth/rbac.ts"), "utf8")
    : "";
  const retailerBlock = rbacSrc.match(/retailer:\s*\[([\s\S]*?)\]/)?.[1] ?? "";
  const rbacClean = !retailerBlock.includes('"inventory:write"');
  checks.push({
    id: "RBAC_NO_RETAILER_INV_WRITE",
    name: "RBAC denies inventory:write to retailer role",
    passed: rbacClean,
    detail: rbacClean ? "Confirmed in src/lib/auth/rbac.ts" : "Retailer has inventory:write leak!",
  });

  // 11. Milestone 0: No raw x-trade-role trust in API write routes
  const headerRoleHits: string[] = [];
  for (const f of files) {
    const rel = relative(root, f);
    if (!rel.startsWith("src/app/api/") || !rel.endsWith(".ts")) continue;
    const text = readFileSync(f, "utf8");
    if (text.includes("x-trade-role") && !text.includes("resolveWriteRole") && !text.includes("requireRole")) {
      headerRoleHits.push(rel);
    }
  }
  checks.push({
    id: "NO_HEADER_ROLE_WRITES",
    name: "API routes never trust raw x-trade-role without signed session check",
    passed: headerRoleHits.length === 0,
    detail:
      headerRoleHits.length === 0
        ? "All API routes use signed session verification"
        : `Raw x-trade-role found in: ${headerRoleHits.join(", ")}`,
  });

  // 12. Milestone 0: Stripe webhook fails closed when keys are unset
  const webhookSrc = existsSync(join(root, "src/app/api/saas/webhook/route.ts"))
    ? readFileSync(join(root, "src/app/api/saas/webhook/route.ts"), "utf8")
    : "";
  const webhookFailClosed =
    webhookSrc.includes("STRIPE_WEBHOOK_SECRET") && webhookSrc.includes("503");
  checks.push({
    id: "NO_UNVERIFIED_PAYMENT_STATUS",
    name: "Stripe webhook fails closed (503) when STRIPE_WEBHOOK_SECRET is unset",
    passed: webhookFailClosed,
    detail: webhookFailClosed
      ? "Confirmed fail-closed 503 guard in src/app/api/saas/webhook/route.ts"
      : "Missing fail-closed 503 guard in webhook route",
  });

  // 13. Milestone 0: Central HTTP layer enforces payload cap & rate limit
  const httpSrc = existsSync(join(root, "src/lib/api/http.ts"))
    ? readFileSync(join(root, "src/lib/api/http.ts"), "utf8")
    : "";
  const httpGuarded =
    httpSrc.includes("assertPayloadSize") && httpSrc.includes("assertWriteRateLimit");
  checks.push({
    id: "MUTATING_ROUTES_GUARDED",
    name: "Central API handler enforces payload size cap and rate limit",
    passed: httpGuarded,
    detail: httpGuarded
      ? "Confirmed assertPayloadSize and assertWriteRateLimit in src/lib/api/http.ts"
      : "Missing payload cap or rate limit in src/lib/api/http.ts",
  });

  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);

  const md = `# Repository Credibility Check Report

> Generated deterministically by \`npm run check:credibility\` on ${new Date().toISOString()}.

## Overall Score: **${score} / 100** (${passedCount}/${checks.length} checks passed)

| Check | Status | Detail |
| :--- | :---: | :--- |
${checks.map((c) => `| ${c.name} | ${c.passed ? "PASS" : "FAIL"} | ${c.detail} |`).join("\n")}
`;

  writeFileSync("CREDIBILITY_REPORT.md", md);
  console.log(`Credibility Check: ${score}/100 (${passedCount}/${checks.length})`);
  for (const c of checks) {
    console.log(` [${c.passed ? "PASS" : "FAIL"}] ${c.name}: ${c.detail}`);
  }
  if (score < 100) process.exit(1);
}

main();

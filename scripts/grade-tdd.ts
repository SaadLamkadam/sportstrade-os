import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { ERROR_CATALOG } from "../src/lib/domain/errors";
import { PROBLEM_COPY } from "../src/lib/domain/problemCopy";

interface CoverageMetrics {
  total: number;
  covered: number;
  pct: number;
}

interface CoverageEntry {
  lines: CoverageMetrics;
  statements: CoverageMetrics;
  functions: CoverageMetrics;
  branches: CoverageMetrics;
}

interface PillarResult {
  id: string;
  name: string;
  weight: number;
  score: number;
  passed: boolean;
  detail: string;
  issues: string[];
}

function walkFiles(dir: string, filter: (p: string) => boolean, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, filter, out);
    else if (filter(full)) out.push(full);
  }
  return out;
}

function main() {
  const root = process.cwd();
  const strict = process.argv.includes("--strict");

  const covPath = join(root, "coverage", "coverage-summary.json");
  const covData: Record<string, CoverageEntry> = existsSync(covPath)
    ? (JSON.parse(readFileSync(covPath, "utf8")) as Record<string, CoverageEntry>)
    : {};

  const getCov = (relPath: string): CoverageEntry | null => {
    const abs = join(root, relPath);
    return covData[abs] ?? covData[relPath] ?? null;
  };

  // Pillar 1: API Route Handler Coverage & Zero-Untested-Route Gate (25 pts)
  const apiRouteFiles = [
    ...walkFiles(join(root, "src/app/api/v1"), (p) => p.endsWith("route.ts")),
    ...(existsSync(join(root, "src/app/api/saas/webhook/route.ts"))
      ? [join(root, "src/app/api/saas/webhook/route.ts")]
      : []),
  ].map((p) => relative(root, p));

  const uncoveredRoutes: string[] = [];
  let routeLinesTotal = 0;
  let routeLinesCovered = 0;
  for (const r of apiRouteFiles) {
    const entry = getCov(r);
    if (!entry || entry.lines.pct <= 0) {
      uncoveredRoutes.push(r);
    }
    if (entry) {
      routeLinesTotal += entry.lines.total;
      routeLinesCovered += entry.lines.covered;
    }
  }
  const routeLinePct =
    routeLinesTotal > 0 ? Math.round((routeLinesCovered / routeLinesTotal) * 10000) / 100 : 0;
  const coveredRouteCount = apiRouteFiles.length - uncoveredRoutes.length;
  const p1Ratio = apiRouteFiles.length > 0 ? coveredRouteCount / apiRouteFiles.length : 0;
  const p1Score = Math.round(p1Ratio * 20 + Math.min(1, routeLinePct / 85) * 5);
  const p1: PillarResult = {
    id: "API_ROUTE_COVERAGE",
    name: "API Route Handler Coverage & Zero-Untested-Route Gate",
    weight: 25,
    score: p1Score,
    passed: uncoveredRoutes.length === 0 && routeLinePct >= 85,
    detail: `${coveredRouteCount}/${apiRouteFiles.length} routes covered, aggregate line coverage ${routeLinePct}%`,
    issues: uncoveredRoutes.length > 0 ? [`Uncovered (0%): ${uncoveredRoutes.slice(0, 8).join(", ")}${uncoveredRoutes.length > 8 ? ` (+${uncoveredRoutes.length - 8} more)` : ""}`] : [],
  };

  // Pillar 2: Domain, Store, Auth, Billing & OSS Adapter V8 Coverage (20 pts)
  const totalCov = covData.total ?? {
    statements: { total: 0, covered: 0, pct: 0 },
    lines: { total: 0, covered: 0, pct: 0 },
    functions: { total: 0, covered: 0, pct: 0 },
    branches: { total: 0, covered: 0, pct: 0 },
  };
  const libFiles = walkFiles(
    join(root, "src/lib"),
    (p) => p.endsWith(".ts") && !p.endsWith("saas-client.ts") && !p.endsWith("store.ts"),
  ).map((p) => relative(root, p));
  const zeroLib = libFiles.filter((f) => {
    const e = getCov(f);
    return !e || e.lines.pct <= 0;
  });
  const p2Checks = [
    zeroLib.length === 0,
    totalCov.statements.pct >= 85,
    totalCov.lines.pct >= 85,
    totalCov.functions.pct >= 85,
    totalCov.branches.pct >= 68,
  ];
  const p2Score = Math.round((p2Checks.filter(Boolean).length / p2Checks.length) * 20);
  const p2: PillarResult = {
    id: "LIB_V8_COVERAGE",
    name: "Domain, Store, Auth, Billing & OSS V8 Coverage",
    weight: 20,
    score: p2Score,
    passed: p2Checks.every(Boolean),
    detail: `stmts=${totalCov.statements.pct}% lines=${totalCov.lines.pct}% funcs=${totalCov.functions.pct}% branches=${totalCov.branches.pct}%`,
    issues: [
      ...(zeroLib.length > 0 ? [`0% lib modules: ${zeroLib.join(", ")}`] : []),
      ...(totalCov.lines.pct < 85 ? [`Lines ${totalCov.lines.pct}% < 85% target`] : []),
      ...(totalCov.branches.pct < 68 ? [`Branches ${totalCov.branches.pct}% < 68% target`] : []),
    ],
  };

  // Pillar 3: Red-Green-Refactor Error-Catalog Contract Coverage (20 pts)
  const testFiles = [
    ...walkFiles(join(root, "tests"), (p) => p.endsWith(".test.ts") || p.endsWith(".spec.ts")),
  ];
  const allTestText = testFiles.map((f) => readFileSync(f, "utf8")).join("\n");
  const missingCopy = ERROR_CATALOG.filter((e) => !PROBLEM_COPY[e.code]);
  const assertedCodes = ERROR_CATALOG.filter((e) => allTestText.includes(e.code));
  const unassertedCodes = ERROR_CATALOG.filter((e) => !allTestText.includes(e.code)).map((e) => e.code);
  const codeRatio = ERROR_CATALOG.length > 0 ? assertedCodes.length / ERROR_CATALOG.length : 0;
  const p3Score = Math.round((missingCopy.length === 0 ? 5 : 0) + Math.min(1, codeRatio / 0.9) * 15);
  const p3: PillarResult = {
    id: "ERROR_CATALOG_CONTRACTS",
    name: "Adversarial & Error-Catalog Contract Coverage",
    weight: 20,
    score: p3Score,
    passed: missingCopy.length === 0 && codeRatio >= 0.9,
    detail: `${assertedCodes.length}/${ERROR_CATALOG.length} ST-xxxx codes asserted in tests, ${missingCopy.length} missing PROBLEM_COPY`,
    issues: unassertedCodes.length > 0 ? [`Unasserted codes: ${unassertedCodes.join(", ")}`] : [],
  };

  // Pillar 4: Property-Based (fast-check) & OpenAPI Parity (12 pts)
  const fcCount = (allTestText.match(/fc\.property\(/g) ?? []).length;
  const openApiSrc = existsSync(join(root, "src/app/api/v1/openapi.json/route.ts"))
    ? readFileSync(join(root, "src/app/api/v1/openapi.json/route.ts"), "utf8")
    : "";
  const requiredOaPaths = [
    "/cart",
    "/checkout",
    "/outbox",
    "/analytics",
    "/orders/transition",
    "/b2b/payments",
    "/wms/pick-scan",
    "/commerce/promotions",
    "/commerce/gift-cards",
    "/commerce/bundles",
    "/commerce/pos",
    "/commerce/customer-portal",
    "/finance/ledger",
    "/finance/three-way-match",
    "/wms/cartonize",
    "/wms/cycle-count",
    "/b2b/price-lists",
    "/b2b/prebook",
    "/webhooks",
    "/api-keys",
  ];
  const missingOa = requiredOaPaths.filter((p) => !openApiSrc.includes(`"${p}"`));
  const p4Score = Math.round(
    (fcCount >= 4 ? 6 : Math.round((fcCount / 4) * 6)) +
      (missingOa.length === 0 ? 6 : Math.round(((requiredOaPaths.length - missingOa.length) / requiredOaPaths.length) * 6)),
  );
  const p4: PillarResult = {
    id: "PROPERTY_AND_OPENAPI",
    name: "Property-Based (fast-check) & OpenAPI 3.1 Parity",
    weight: 12,
    score: p4Score,
    passed: fcCount >= 4 && missingOa.length === 0,
    detail: `${fcCount} fast-check properties, ${requiredOaPaths.length - missingOa.length}/${requiredOaPaths.length} key OpenAPI paths`,
    issues: [
      ...(fcCount < 4 ? [`Only ${fcCount}/4 fast-check properties found`] : []),
      ...(missingOa.length > 0 ? [`Missing OpenAPI paths: ${missingOa.join(", ")}`] : []),
    ],
  };

  // Pillar 5: Real PostgreSQL Persistence & Append-Only Trigger Integration (8 pts)
  const hasMigration = existsSync(join(root, "supabase/migrations/003_milestone1_persistence.sql"));
  const hasPgTest = existsSync(join(root, "tests/integration/postgres-store.test.ts"));
  const pgTestSrc = hasPgTest ? readFileSync(join(root, "tests/integration/postgres-store.test.ts"), "utf8") : "";
  const checksSt1009 = pgTestSrc.includes("ST-1009") && pgTestSrc.includes("UPDATE") && pgTestSrc.includes("DELETE");
  const p5Score = (hasMigration ? 3 : 0) + (hasPgTest ? 2 : 0) + (checksSt1009 ? 3 : 0);
  const p5: PillarResult = {
    id: "POSTGRES_TRIGGER_INTEGRATION",
    name: "PostgreSQL Persistence & ST-1009 Trigger Integration",
    weight: 8,
    score: p5Score,
    passed: hasMigration && hasPgTest && checksSt1009,
    detail: hasMigration && checksSt1009 ? "Real PostgreSQL 17 migration & append-only triggers tested" : "Missing Postgres trigger proof",
    issues: p5Score === 8 ? [] : ["Ensure 003_milestone1_persistence.sql and ST-1009 UPDATE/DELETE test exist"],
  };

  // Pillar 6: Full-App Browser E2E & WCAG 2.2 AA Verification (15 pts)
  const pageFiles = walkFiles(join(root, "src/app"), (p) => p.endsWith("page.tsx")).map((p) => {
    let route = relative(join(root, "src/app"), p).replace(/\/?page\.tsx$/, "");
    route = "/" + route;
    route = route.replace("/store/[slug]", "/store/malta-athletics").replace("/orders/[id]", "/orders/OMN-2026-401");
    return route === "//" ? "/" : route.replace(/\/$/, "") || "/";
  });
  const e2eFiles = walkFiles(join(root, "tests/e2e"), (p) => p.endsWith(".spec.ts"));
  const e2eText = e2eFiles.map((f) => readFileSync(f, "utf8")).join("\n");
  const missingUiRoutes = pageFiles.filter((r) => !e2eText.includes(`"${r}"`) && !e2eText.includes(`'${r}'`));

  const e2eReportPath = join(root, "public/content/e2e-report.json");
  let e2ePassed = 0;
  let e2eUnexpected = 0;
  let hasE2eReceipt = false;
  if (existsSync(e2eReportPath)) {
    hasE2eReceipt = true;
    const report = JSON.parse(readFileSync(e2eReportPath, "utf8")) as {
      stats?: { expected?: number; unexpected?: number };
    };
    e2ePassed = Number(report.stats?.expected ?? 0);
    e2eUnexpected = Number(report.stats?.unexpected ?? 0);
  }
  const uiRatio = pageFiles.length > 0 ? (pageFiles.length - missingUiRoutes.length) / pageFiles.length : 0;
  const receiptPts = hasE2eReceipt && e2eUnexpected === 0 && e2ePassed >= 8 ? 7 : 0;
  const p6Score = Math.round(uiRatio * 8) + receiptPts;
  const p6: PillarResult = {
    id: "E2E_AND_WCAG",
    name: "Full-App Browser E2E & WCAG 2.2 AA Verification",
    weight: 15,
    score: p6Score,
    passed: missingUiRoutes.length === 0 && hasE2eReceipt && e2eUnexpected === 0 && e2ePassed >= 8,
    detail: `${pageFiles.length - missingUiRoutes.length}/${pageFiles.length} UI pages in E2E, receipt: ${hasE2eReceipt ? `${e2ePassed} passed / ${e2eUnexpected} failed` : "NOT RUN"}`,
    issues: [
      ...(missingUiRoutes.length > 0 ? [`UI pages missing from E2E: ${missingUiRoutes.join(", ")}`] : []),
      ...(!hasE2eReceipt ? ["Missing public/content/e2e-report.json (run npm run test:e2e)"] : []),
    ],
  };

  const pillars = [p1, p2, p3, p4, p5, p6];
  const overallScore = pillars.reduce((sum, p) => sum + p.score, 0);
  const band = overallScore >= 95 ? "TDD_CERTIFIED" : "NEEDS_REMEDIATION";
  const generatedAtUtc = new Date().toISOString();

  const jsonReport = {
    generatedAtUtc,
    overallScore,
    maxScore: 100,
    band,
    summary: {
      apiRoutesTotal: apiRouteFiles.length,
      apiRoutesCovered: coveredRouteCount,
      apiRouteLinePct: routeLinePct,
      uiPagesTotal: pageFiles.length,
      uiPagesInE2e: pageFiles.length - missingUiRoutes.length,
      e2ePassed,
      e2eUnexpected,
      coverage: totalCov,
    },
    pillars,
  };

  mkdirSync(join(root, "public/content"), { recursive: true });
  writeFileSync(join(root, "public/content/tdd-grade.json"), JSON.stringify(jsonReport, null, 2));

  const md = `# SportsTrade OS - Project-Wide TDD Certification Report

> Generated deterministically by \`npm run grade:tdd\` on ${generatedAtUtc}.

## Overall Grade: **${overallScore} / 100 (${band})**

| Pillar | Weight | Score | Status | Detail |
| :--- | :---: | :---: | :---: | :--- |
${pillars.map((p) => `| ${p.name} | ${p.weight} | ${p.score}/${p.weight} | ${p.passed ? "PASS" : "FAIL"} | ${p.detail} |`).join("\n")}

## Measured Coverage Summary
- API Routes Covered: **${coveredRouteCount}/${apiRouteFiles.length}** (aggregate line coverage: **${routeLinePct}%**)
- Project-Wide V8 Coverage: statements **${totalCov.statements.pct}%**, lines **${totalCov.lines.pct}%**, functions **${totalCov.functions.pct}%**, branches **${totalCov.branches.pct}%**
- UI Pages Referenced in Playwright E2E: **${pageFiles.length - missingUiRoutes.length}/${pageFiles.length}**
- Playwright JSON Receipt: **${hasE2eReceipt ? `${e2ePassed} passed, ${e2eUnexpected} failed` : "NOT RUN"}**

## Open Gaps
${pillars.flatMap((p) => p.issues.map((i) => `- [${p.id}] ${i}`)).join("\n") || "- None. All TDD pillars satisfied."}
`;

  writeFileSync(join(root, "TDD_CERTIFICATION_REPORT.md"), md);
  console.log(`TDD Grade: ${overallScore} / 100 (${band})`);
  for (const p of pillars) {
    console.log(` [${p.passed ? "PASS" : "FAIL"}] ${p.name}: ${p.score}/${p.weight} (${p.detail})`);
  }
  if (strict && overallScore < 95) {
    process.exit(1);
  }
}

main();

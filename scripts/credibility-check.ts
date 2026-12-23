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

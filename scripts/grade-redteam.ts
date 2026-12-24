import { mkdirSync, writeFileSync } from "node:fs";
import { getTradeState } from "../src/lib/store/tradeStore";
import { evaluateRedTeamAudit } from "../src/lib/domain/usabilityEngine";
import { runCounterfactualScenario } from "../src/lib/domain/scenarioEngine";

async function main() {
  const state = getTradeState();
  const audit = await evaluateRedTeamAudit(state);
  const scenario = await runCounterfactualScenario({
    name: "CI Red-Team Stress Run",
    seed: 20261224,
    horizonDays: 30,
    demandSurgePct: 30,
    fxShockMode: "USD_SPIKE_100",
    containerDelayDays: 14,
    botAttackRatePct: 15,
    overdueB2bOrderCount: 2,
    returnRatePct: 10,
  });

  mkdirSync("public/content", { recursive: true });
  writeFileSync("public/content/redteam-grade.json", JSON.stringify({ audit, scenarioProbes: scenario.redTeamProbes }, null, 2));

  const md = `# SportsTrade OS - Automated Invariant Verification Report

> Generated deterministically by \`npm run grade:redteam\` on ${audit.generatedAtUtc}.

## Verification Scope Summary (${audit.totalProbesPassed}/${audit.totalProbes} Automated Probes PASS)

| Scope | Status | Basis |
| :--- | :---: | :--- |
${audit.verificationScopes.map((t) => `| ${t.scope} | ${t.status} | ${t.basis} |`).join("\n")}

## Domain & Validation Probes (${audit.p0Passed}/${audit.p0Total} PASS)

| ID | Check | Status | Evidence |
| :--- | :--- | :---: | :--- |
${audit.p0Probes.map((p) => `| ${p.id} | ${p.label} | ${p.passed ? "PASS" : "FAIL"} | ${p.evidence} |`).join("\n")}

## OSS Protocol Probes

| ID | Check | Status | Evidence |
| :--- | :--- | :---: | :--- |
${audit.protocolProbes.map((p) => `| ${p.id} | ${p.label} | ${p.passed ? "PASS" : "FAIL"} | ${p.evidence} |`).join("\n")}

## Unmeasured & Out-of-Scope Disclosure

| Item | Status | Note |
| :--- | :---: | :--- |
${audit.unmeasuredItems.map((u) => `| ${u.item} | ${u.status} | ${u.detail} |`).join("\n")}
`;

  writeFileSync("REDTEAM_AUDIT_REPORT.md", md);
  console.log(`Automated Probes: ${audit.totalProbesPassed}/${audit.totalProbes} passed (Domain P0: ${audit.p0Passed}/${audit.p0Total})`);
  for (const t of audit.verificationScopes) {
    console.log(` - ${t.scope}: ${t.status}`);
  }
  if (audit.totalProbesPassed < audit.totalProbes) {
    for (const p of [...audit.p0Probes, ...audit.protocolProbes].filter((x) => !x.passed)) {
      console.log(` [FAIL] ${p.id}: ${p.evidence}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

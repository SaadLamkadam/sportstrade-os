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

  const md = `# SportsTrade OS - Red Team Grading Report

> Generated deterministically by \`npm run grade:redteam\` on ${audit.generatedAtUtc}.

## 4-Tier Software Benchmark Verdict (${audit.totalProbesPassed}/${audit.totalProbes} Probes PASS)

| Tier | Score | Grade | Basis |
| :--- | :---: | :---: | :--- |
${audit.tierVerdicts.map((t) => `| ${t.tier} | ${t.scoreOutOf10}/10 | ${t.grade} | ${t.basis} |`).join("\n")}

## 12 Executable P0 Probes (${audit.p0Passed}/${audit.p0Total} PASS)

| ID | Probe | Status | Evidence |
| :--- | :--- | :---: | :--- |
${audit.p0Probes.map((p) => `| ${p.id} | ${p.label} | ${p.passed ? "PASS" : "FAIL"} | ${p.evidence} |`).join("\n")}

## 6 OSS Protocol Probes

| ID | Probe | Status | Evidence |
| :--- | :--- | :---: | :--- |
${audit.protocolProbes.map((p) => `| ${p.id} | ${p.label} | ${p.passed ? "PASS" : "FAIL"} | ${p.evidence} |`).join("\n")}

## Disclosure
${audit.humanStudyDisclosure}
`;

  writeFileSync("REDTEAM_AUDIT_REPORT.md", md);
  console.log(`Red-Team Audit: ${audit.totalProbesPassed}/${audit.totalProbes} probes passed (P0: ${audit.p0Passed}/${audit.p0Total})`);
  for (const t of audit.tierVerdicts) {
    console.log(` - ${t.tier}: ${t.scoreOutOf10}/10 (${t.grade})`);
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

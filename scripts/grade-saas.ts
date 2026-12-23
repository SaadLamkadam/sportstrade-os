import { mkdirSync, writeFileSync } from "node:fs";
import { certifySaasBackbone } from "../packages/saas-backbone/src/certifier";

async function main() {
  const cert = await certifySaasBackbone(process.cwd());

  mkdirSync("public/content", { recursive: true });
  writeFileSync("public/content/saas-grade.json", JSON.stringify(cert, null, 2));

  const md = `# Multi-App SaaS Backbone -- Certification Report

> Generated deterministically by \`npm run grade:saas\` (\`scripts/grade-saas.ts\`) on ${cert.generatedAt}.

## Overall Grade: **${cert.overallScore.toFixed(1)} / 100 -- ${cert.band}**

## Pillar Breakdown

| Pillar | Weight | Score | Weighted | Issues |
| :--- | :---: | :---: | :---: | :--- |
${cert.pillars.map((p) => `| ${p.name} | ${p.weight}% | ${p.rawScore}/100 | ${p.weightedPoints}/${p.weight} | ${p.issues.length ? p.issues.join("; ") : "None"} |`).join("\n")}
`;

  writeFileSync("SAAS_CERTIFICATION.md", md);

  console.log(`SaaS Backbone Grade: ${cert.overallScore.toFixed(1)} / 100 (${cert.band})`);
  for (const p of cert.pillars) {
    console.log(` - ${p.name}: ${p.rawScore}/100 (${p.weightedPoints}/${p.weight})`);
    for (const issue of p.issues) console.log(`    ! ${issue}`);
  }

  if (cert.overallScore < 100) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

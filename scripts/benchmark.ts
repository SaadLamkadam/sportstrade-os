import { performance } from "node:perf_hooks";
import { writeFileSync } from "node:fs";
import { resolveShippingAndTax } from "../src/lib/domain/shippingTax";
import { resolveEffectiveDutyPct, DEFAULT_TARIC_RATES } from "../src/lib/domain/taricRates";
import { runSeasonalBacktest } from "../src/lib/domain/forecastBacktest";
import { verifyCustomsChecklist } from "../src/lib/domain/customsChecklist";

function bench(name: string, iterations: number, fn: () => void) {
  const start = performance.now();
  for (let i = 0; i < iterations; i++) fn();
  const elapsedMs = performance.now() - start;
  const opsPerSec = Math.round((iterations / elapsedMs) * 1000);
  return { name, iterations, elapsedMs: Number(elapsedMs.toFixed(2)), opsPerSec };
}

const results = [
  bench("resolveShippingAndTax (EU reverse charge)", 5000, () => {
    resolveShippingAndTax({
      destinationCountryIso: "IT",
      weightKg: 3.5,
      cbm: 0.02,
      subtotalExVatEur: "450.00",
      isB2b: true,
      validEuVatNumber: "IT12345678901",
    });
  }),
  bench("resolveEffectiveDutyPct (TARIC + EUR.1)", 10000, () => {
    resolveEffectiveDutyPct(DEFAULT_TARIC_RATES, "6402.99.98", "VN", true);
  }),
  bench("verifyCustomsChecklist (SHA-256 doc gate)", 2000, () => {
    verifyCustomsChecklist("MSCU1234567", "VN", true, [
      { docType: "COMMERCIAL_INVOICE", referenceNo: "INV-VN-1" },
      { docType: "PACKING_LIST", referenceNo: "PL-VN-1" },
      { docType: "BILL_OF_LADING", referenceNo: "BOL-VN-1" },
      { docType: "EUR1_CERTIFICATE", referenceNo: "EUR1-VN-99" },
      { docType: "CE_CONFORMITY", referenceNo: "CE-9506-1" },
    ]);
  }),
  bench("runSeasonalBacktest (12-period MAPE + PO snap)", 5000, () => {
    runSeasonalBacktest(
      "PAD-RKT-PRO",
      [42, 48, 65, 80, 92, 88, 70, 55, 60, 74, 85, 95],
      [0.65, 0.72, 0.95, 1.15, 1.32, 1.25, 1.0, 0.8, 0.88, 1.05, 1.22, 1.35],
      { onHand: 36, safetyStock: 20, moq: 50, cartonPack: 12 },
    );
  }),
];

const md = `# SportsTrade OS Reproducible Benchmarks

> Generated deterministically by \`npm run benchmark\` on ${new Date().toISOString()} (Node ${process.version}, platform ${process.platform}/${process.arch}).
> Synthetic CPU micro-benchmarks only; does not represent live network or database latency.

| Workload | Iterations | Total (ms) | Throughput (ops/s) |
| :--- | ---: | ---: | ---: |
${results.map((r) => `| ${r.name} | ${r.iterations} | ${r.elapsedMs.toFixed(2)} | ${r.opsPerSec.toLocaleString()} |`).join("\n")}
`;

writeFileSync("docs/BENCHMARKS.md", md);
console.log(md);

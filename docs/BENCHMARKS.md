# SportsTrade OS Reproducible Benchmarks

> Generated deterministically by `npm run benchmark` on 2026-12-26T06:55:53.404Z (Node v25.9.0, platform darwin/arm64).
> Synthetic CPU micro-benchmarks only; does not represent live network or database latency.

| Workload | Iterations | Total (ms) | Throughput (ops/s) |
| :--- | ---: | ---: | ---: |
| resolveShippingAndTax (EU reverse charge) | 5000 | 5.07 | 985,343 |
| resolveEffectiveDutyPct (TARIC + EUR.1) | 10000 | 0.62 | 16,177,958 |
| verifyCustomsChecklist (SHA-256 doc gate) | 2000 | 6.19 | 323,250 |
| runSeasonalBacktest (12-period MAPE + PO snap) | 5000 | 1.76 | 2,834,535 |

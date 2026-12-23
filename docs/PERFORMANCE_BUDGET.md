# Performance Budget

| Metric | Target Budget | Verification |
| :--- | :---: | :--- |
| First Contentful Paint (FCP) | `< 1.2s` | Playwright / Lighthouse |
| Cumulative Layout Shift (CLS) | `< 0.05` | DesignLens Pro / Playwright |
| API Route P95 Latency (local/edge) | `< 80ms` | `/api/v1/observability` trace spans |
| Production JS Dependencies | Zero dev/video tools bundled | `next build` output |

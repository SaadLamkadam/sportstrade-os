import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@saas/backbone": path.resolve(__dirname, "packages/saas-backbone/src"),
    },
  },
  test: {
    environment: "node",
    setupFiles: ["tests/setup/vitest.setup.ts"],
    include: [
      "tests/unit/**/*.test.ts",
      "tests/api/**/*.test.ts",
      "tests/integration/**/*.test.ts",
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary"],
      include: [
        "src/lib/**/*.ts",
        "src/app/api/v1/**/*.ts",
        "src/app/api/saas/webhook/route.ts",
      ],
      exclude: ["src/lib/store/store.ts"],
      thresholds: {
        statements: 75,
        lines: 75,
        functions: 75,
        branches: 60,
      },
    },
  },
});

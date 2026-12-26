import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    rules: {
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/incompatible-library": "off",
    },
  },
  {
    ignores: [".next/**", "node_modules/**", "packages/saas-backbone/**", "public/**", "playwright-report/**", "test-results/**"],
  },
];

export default eslintConfig;

import coreWebVitals from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

const eslintConfig = [
  {
    ignores: [".next/**", "node_modules/**", "test-results/**", "playwright-report/**", "tsconfig.tsbuildinfo"],
  },
  ...coreWebVitals,
  ...typescript,
];

export default eslintConfig;

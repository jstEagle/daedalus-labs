import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextVitals,
  ...nextTypescript,
  {
    ignores: [".next/**", "out/**", "cache/**", "broadcast/**", "test-results/**", "playwright-report/**"]
  }
];

export default eslintConfig;

import nextVitals from "eslint-config-next/core-web-vitals";
import tsParser from "@typescript-eslint/parser";

const eslintConfig = [
  ...nextVitals,
  {
    files: ["**/*.mts", "**/*.cts"],
    languageOptions: { parser: tsParser },
  },
  {
    ignores: [".next/**", "node_modules/**", "out/**"],
  },
];

export default eslintConfig;

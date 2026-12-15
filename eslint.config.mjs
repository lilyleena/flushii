import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Intentional patterns: "latest ref" for callbacks and fetch-on-mount hooks.
    rules: { "react-hooks/refs": "off", "react-hooks/set-state-in-effect": "off" },
  },
  globalIgnores([".next-e2e/**", ".data*/**", "playwright-report/**", "test-results/**"]),
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;

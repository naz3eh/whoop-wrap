import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // All output goes through src/lib/logger.ts, which allow-lists fields.
      "no-console": "error",
    },
  },
  {
    // Command-line scripts print their own progress.
    files: ["scripts/**/*.ts", "scripts/**/*.tsx", "scripts/**/*.mjs"],
    rules: { "no-console": "off" },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "fonts/**", "renders/**", "design/**"]),
]);

export default eslintConfig;

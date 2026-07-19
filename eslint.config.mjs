import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Plain-JS CommonJS modules moved verbatim from the original build,
    // run with Node directly (node lib/logic.test.js) — not lint targets.
    "lib/logic.js",
    "lib/logic.test.js",
    // Tooling config and any stray worktree build output, not app source.
    ".claude/**",
  ]),
]);

export default eslintConfig;

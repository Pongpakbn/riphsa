import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import wds from "@pongpakbn/eslint-plugin";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Workspace Design System: keep class names on tokens (no arbitrary values, raw colours, visual overrides).
  wds.configs.recommended,
  // components/ui/* is the adapter layer that maps the old local API onto @pongpakbn/ui; restyling the DS
  // components is its job, so the visual-override rule does not apply there.
  { files: ["components/ui/**"], rules: { "wds/no-visual-override": "off" } },
  // Tests build class names from token lists on purpose, to check cn() against every token.
  { files: ["**/*.test.ts", "**/*.test.tsx"], rules: { "wds/no-dynamic-classnames": "off" } },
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

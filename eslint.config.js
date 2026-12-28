import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/", "dist-demo/", "data/", "node_modules/", "tests/acceptance/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ["web/**/*.{ts,tsx}"], ...reactHooks.configs.flat["recommended-latest"], languageOptions: { globals: globals.browser } },
  { files: ["server/**", "scripts/**", "tests/unit/**", "*.ts", "*.js"], languageOptions: { globals: globals.node } },
  { files: ["web/public/*.js"], languageOptions: { globals: globals.browser, sourceType: "script" } },
);

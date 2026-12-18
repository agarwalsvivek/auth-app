// Shared ESLint building blocks. Each project's eslint.config.mjs combines them:
//
//   export default withBase(...reactApp, ...projectSpecificConfigs);
//
// The plugins are root devDependencies, so every project uses the same versions.
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import prettier from "eslint-config-prettier";

/**
 * Wraps a project's configs with the shared ignores and recommended rules, and
 * puts eslint-config-prettier last so it can turn off rules that clash with
 * Prettier.
 */
export function withBase(...configs) {
  return [
    { ignores: ["**/dist/**", "**/node_modules/**"] },
    js.configs.recommended,
    ...configs,
    prettier,
  ];
}

/** TypeScript + React (hooks, fast refresh) rules for a Vite front end. */
export const reactApp = [
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": "warn",
    },
  },
  {
    files: ["vite.config.ts"],
    languageOptions: { globals: globals.node },
  },
];

/** TypeScript rules for a Node project. */
export const nodeApp = [
  ...tseslint.configs.recommended,
  {
    files: ["**/*.ts"],
    languageOptions: { globals: globals.node },
  },
];

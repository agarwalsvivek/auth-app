import { reactApp, withBase } from "../../eslint.config.base.mjs";

export default withBase({ ignores: ["src/routeTree.gen.ts"] }, ...reactApp, {
  // Route files export `Route`, not components. TanStack's autoCodeSplitting
  // moves their components into separate chunks, so fast refresh still works.
  files: ["src/routes/**/*.tsx"],
  rules: { "react-refresh/only-export-components": "off" },
});

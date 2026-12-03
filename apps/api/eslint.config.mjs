import { globals, withBase } from "../../eslint.config.base.mjs";

// The API server is CommonJS Node code.
export default withBase({
  files: ["**/*.js"],
  languageOptions: { sourceType: "commonjs", globals: globals.node },
});

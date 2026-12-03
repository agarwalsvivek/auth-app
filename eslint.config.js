const js = require("@eslint/js");
const globals = require("globals");
const prettier = require("eslint-config-prettier");

// Server config only. Each React front end has its own eslint.config.js.
module.exports = [
  { ignores: ["node_modules/**", "react-router/**", "tanstack-router/**"] },
  js.configs.recommended,
  {
    files: ["server.js", "eslint.config.js"],
    languageOptions: { sourceType: "commonjs", globals: globals.node },
  },
  prettier,
];

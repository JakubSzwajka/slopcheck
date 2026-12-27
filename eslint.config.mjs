import markdown from "@eslint/markdown";
import tsParser from "@typescript-eslint/parser";
import { repoRules } from "./scripts/rules/eslint-plugin.mjs";

export default [
  { ignores: ["node_modules/**", "coverage/**", "dist/**", ".scratch/**"] },
  {
    files: ["src/**/*.ts", "test/**/*.ts", "scripts/**/*.mjs", "*.mjs"],
    linterOptions: { reportUnusedDisableDirectives: "off" },
    languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { repo: repoRules },
    rules: { "repo/comment-discipline": "error" },
  },
  {
    files: ["**/*.md"],
    plugins: { markdown, repo: repoRules },
    language: "markdown/gfm",
    languageOptions: { frontmatter: "yaml" },
    rules: { "repo/no-broken-relative-links": "error" },
  },
];

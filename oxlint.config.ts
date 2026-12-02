import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: [
    ...cloudflare.ignorePatterns,
    // Agent tooling folders hold state, not project source.
    ".beads/**",
    ".archon/**",
    ".gitnexus/**",
    // Vendored anti-slop code keeps upstream's style, so this repo's rules do not lint it.
    "tools/oxlint/anti-slop/**",
  ],
  jsPlugins: [{ name: "anti-slop", specifier: "./tools/oxlint/anti-slop/index.ts" }],
  rules: {
    "anti-slop/no-module-mocking": "error",
    "anti-slop/no-runtime-typeof": "error",
    "anti-slop/no-shape-in-symbol-names": "error",
    "anti-slop/no-unknown-parameters": "error",
    "anti-slop/require-readable-spacing": "error",
    "anti-slop/require-safety-comment-for-type-assertion": "error",
  },
  overrides: [
    {
      // node:test's top-level test() returns a promise that the runner tracks itself, so awaiting or voiding each call adds nothing.
      files: ["test/**/*.test.ts"],
      rules: { "typescript/no-floating-promises": "off" },
    },
  ],
});

# anti-slop: what is vendored and what the preset already covers

This folder holds the six generic anti-slop rules that `@cloudflare/oxlint-config` does not enable, plus the helpers they import. The rest of the anti-slop rule set is covered by rules the preset already enables, so it is not copied here.

- Upstream: https://github.com/dmmulroy/anti-slop
- Upstream commit the vendored files were copied from: `63dbb09f73438e550a6991dc6d778f979ffbf183` (`docs: recommend cloudflare/oxlint-config over anti-slop`)
- Preset: `@cloudflare/oxlint-config@0.2.0`, which spreads `@nkzw/oxlint-config@4.1.0`. Its `quality/` rules are a vendored copy of anti-slop at commit `13909c9e07590f5a85d93c62712259fe14a883f7`, an older snapshot than the one above.

## Rule comparison

One line per generic rule in anti-slop's README. "Covered" means the preset enables a rule with the same `messageId` as anti-slop's rule. Logic was not diffed line by line between the two snapshots.

- `no-array-filter-map`: covered by `quality/no-array-filter-map`.
- `no-reduce-accumulator-copy`: covered by `quality/no-reduce-accumulator-copy`. The preset also enables `oxc/no-accumulating-spread`, which anti-slop's README pairs with it.
- `no-chained-type-assertions`: covered by `quality/no-chained-type-assertions`.
- `no-conditional-empty-object-spread`: covered by `quality/no-conditional-empty-object-spread`.
- `no-known-value-widening`: covered by `quality/no-known-value-widening`.
- `no-module-mocking`: vendored. The preset enables no rule that reports `vi.mock(...)`, `vi.doMock(...)` or `unstable_mockModule(...)` calls; its one vitest rule is `vitest/require-awaited-expect-poll`.
- `no-object-parameters`: covered by `quality/no-object-parameters`.
- `no-reflect-apply`: covered by `quality/no-reflect-apply`.
- `no-reflect-get`: covered by `quality/no-reflect-get`.
- `no-runtime-typeof`: vendored. The preset's `unicorn/no-typeof-undefined` only flags `typeof x === "undefined"`, not `typeof` narrowing.
- `no-shape-in-symbol-names`: vendored. No preset rule checks symbol names.
- `no-unknown-parameters`: vendored. The preset has no rule for `unknown` parameters; `quality/no-object-parameters` covers `object` only.
- `no-unknown-returns`: covered by `quality/no-unknown-returns`.
- `no-unknown-type-aliases`: covered by `quality/no-unknown-type-aliases`.
- `no-unsafe-dictionary-type`: covered by `quality/no-unsafe-dictionary-type`.
- `no-widen-then-assert`: covered by `quality/no-widen-then-assert`.
- `require-readable-spacing`: vendored. The preset has no padding-line rule. The rule needs the vendored ESLint Stylistic engine in `vendor/eslint-stylistic/`.
- `require-safety-comment-for-type-assertion`: vendored. `typescript/no-unsafe-type-assertion` checks whether an assertion is type-unsafe, not whether it has a justification comment.

## Files

- `index.ts`: plugin entry. Registers only the six vendored rules; upstream's entry also registers the covered ones.
- `rules/`: the six vendored rules, copied unchanged from upstream commit `63dbb09`.
- `shared/`: `scope.ts` and `function-parameters.ts`, which the vendored rules import.
- `vendor/eslint-stylistic/`: the padding-line engine that `require-readable-spacing` imports. Its `UPSTREAM.md` and `LICENSE` come from ESLint Stylistic, commit `435c3ea0fd26a5fef9042c4b36b6e165fbbf8d08`.
- `LICENSE`: anti-slop's MIT license, copied from the upstream root.

Upstream tests are not copied. The plugin was checked once by linting a temporary fixture with one pattern per vendored rule. No fixture is committed, so an update needs a new check.

## Updating

Copy the listed files again from a newer upstream commit, then update the commit hash above. Keep `@oxlint/plugins` pinned to the same version as `oxlint` in `package.json`.

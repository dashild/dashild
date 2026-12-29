# Changelog

## 0.1.0 — 2026-12-29

> First stable release in the `0.x` line, **published and promoted to `latest`**
> on 2026-12-29 across the five packages (`@dashild/core`, `@dashild/prisma`,
> `@dashild/admin`, `@dashild/cli`, `create-dashild`), from Git tag `v0.1.0` on
> commit `812e249` (`812e249b9488026acd0afc9e66bd8b8530d7fd00`). CI was green on
> that commit (`ci.yml` run `52587841449`, **18/18 jobs in success**: `check`,
> `hydration`, `integration-db`, `opennext`, `upgrade` from
> `0.1.0-alpha.29`/`0.1.0-beta.1` and 12 `scaffold`; 334/334 package tests,
> release tooling 3/3, `api:surface` OK, `pnpm audit --prod` and full
> `pnpm audit` 0 advisories, docs/Pagefind). `publish.yml` (run `52588555067`,
> `tag=v0.1.0`, `channel=stable`, `provenance=true`) passed `preflight`, `build`
> (no OIDC or secrets), `publish` (OIDC) and `smoke`: tarballs verified 5/5 in
> `staging-0-1-0`, `verify-release --version 0.1.0 --tag staging-0-1-0` returned
> 5/5, `npx create-dashild@0.1.0 --version` returned `0.1.0`, and SLSA v1
> provenance is present on the five packages with `gitCommit` `812e249...` and
> workflow `.github/workflows/publish.yml`. `release-matrix.yml` (run
> `52589561164`, executed **before** promotion with `version=0.1.0` and
> `tag=staging-0-1-0`) completed **60/60 jobs in success**: 48 scaffolds from the
> exact npm version, 10 upgrades (`0.1.0-alpha.29`, `0.1.0-beta.1`,
> `0.1.0-rc.1`, `0.1.0-rc.2`, `0.1.0-rc.3` with npm and pnpm, including
> `0.1.0-rc.3 → 0.1.0`), `verify` and `declare`. The separate `promote.yml` (run
> `52590728838`, `version=0.1.0`, `tag=latest`, literal confirmation, `npm-latest`
> environment approved by reviewer `daljo25` after verifying the gates) passed
> `verify` and `promote`. Channels after promotion: **`latest`=`0.1.0`**,
> `rc`=`0.1.0-rc.3`, `beta`=`0.1.0-beta.1`, `alpha`=`0.1.0-alpha.29`;
> `verify-release --version 0.1.0 --tag latest` returned 5/5 and
> `npx create-dashild@latest --version` returned `0.1.0`. Clean install from
> `latest`:
> `npx --yes create-dashild@latest app-stable --template demo --database sqlite --pm npm --no-git --yes`
> succeeded with `dashild.json` `stackVersion: 0.1.0`, `@dashild/*: 0.1.0`
> dependencies and overrides, `npm run dashild -- doctor` reported 0 errors / 0
> warnings on the three demo resources, and `npm run build` succeeded. Removing
> the temporary staging tags returned 403 with the CI token and remains pending
> manual removal with 2FA/OTP for `staging-0-1-0`, `staging-0-1-0-rc-3`,
> `staging-0-1-0-rc-2`, `staging-0-1-0-rc-1` and `staging-0-1-0-beta-1`; it does
> not affect channels. R3-09 is closed: `latest` no longer points to
> `0.1.0-alpha.28`. `0.1.0-alpha.28` remains historical only. BookingCore
> integrated `0.1.0-rc.3` in `origin/develop` `1985ed7` (`5131536`, `42d60a4`
> gate auth propia, `d0fbbeb` upgrade rc.3, `6659aca` BC-OPT-01 integrated) with
> local validation and CI `52582405949` green (unit 256/256, integration
> 143/143, E2E 53 passed / 2 skipped, cross-browser 2/2, reference-node,
> builds), `dashild doctor` 0/0, with no incompatibilities, local patches or
> defects attributable to Dashild; Daljomar and Álex accepted and authorized
> `0.1.0`. Policy confirmed by Daljomar: Dashild remains in the `0.x` series
> until there is enough maturity for `1.0`; `0.1.0` is the first stable release
> and does not close the architecture definitively; BookingCore is the reference
> consumer app. `0.1.x` carries fixes, security and compatible maintenance;
> relevant new features go in later minors; incompatible changes are documented
> with an upgrade guide; no new functional roadmap starts without authorization
> and BookingCore issues are evaluated by impact and priority.

- **Stable base:** functionally identical to `0.1.0-rc.3` (no runtime, public
  API, schema or migration changes since that candidate; only version metadata
  at `0.1.0`, changelog and release documentation).
- **Included stabilization (from the alpha/beta/RC line):**
  - Native form hydration safety on `ResourceForm`, `PageForm`, `ActionForm`
    and `RelationEditor` creation/edition (disabled fieldset + accessible
    status until hydration, `useSyncExternalStore`, `method="post"` defense in
    depth), plus the same gate in generated authentication templates and
    repository examples; no credentials or form values leak into URLs before
    hydration.
  - `dashild doctor` project diagnostics for Prisma 7 transitive overrides
    (`effect >= 3.22.1`, `mysql2 >= 3.24.7`; warning-only, additive
    `diagnostics` JSON field) and the additive `form.label`/`form.loading`/
    `form.ready` message keys.
  - Docs toolchain Astro 7.5.4 / Starlight 0.43.4 and dependency overrides,
    closing all 21 static-docs advisories: `pnpm audit --prod` and full
    `pnpm audit` report 0 advisories.
  - Release tooling: staging/provenance publication separated from promotion,
    protected `npm-latest` environment, full npm compatibility matrix and
    upgrade coverage, and BookingCore RC.1/RC.2/RC.3 integration evidence.
- **Compatibility:** no incompatible public API changes and no migrations from
  `0.1.0-rc.3`; source and public contracts match the RC.3 candidate. Known
  limitations remain as documented in the RC.3 release notes (autofill delay
  while the hydration gate is active, JavaScript-dependent forms disabled
  without JS/hydration, minor status layout shift, apps generated before RC.3
  keeping their old auth form source).

## 0.1.0-rc.3 — 2026-12-29

> Release candidate published in the npm `rc` channel on 2026-12-29 across the
> five packages (`@dashild/core`, `@dashild/prisma`, `@dashild/admin`,
> `@dashild/cli`, `create-dashild`), from Git tag `v0.1.0-rc.3` on commit
> `17680c2` (`17680c271c55a773109bb7b567c5236f4bd4f31b`). CI was green on that
> commit (`ci.yml` run `52544832178`, all 18 jobs, including the new `hydration`
> job). `publish.yml` (run `52545602120`) passed `preflight`, `build`, `publish`
> and `smoke`; tarballs were verified 5/5 in `staging-0-1-0-rc-3`,
> `verify-release --version 0.1.0-rc.3 --tag rc` returned 5/5, SLSA v1
> provenance is present on the five packages with `gitCommit` `17680c2`, and
> `npx create-dashild@rc --version` returned `0.1.0-rc.3`. The separate
> `promote.yml` (run `52547250720`) passed `verify` and `promote`, validating
> the tag, green CI, tagged SHA checkout and exact-version npm smoke, logging
> the previous dist-tags and promoting `rc`. Channels: `rc`=`0.1.0-rc.3`,
> `beta`=`0.1.0-beta.1`, `alpha`=`0.1.0-alpha.29`; `latest` remains temporarily
> on `0.1.0-alpha.28` (R3-09) and was not touched. Removing the temporary
> staging tags returned 403 (npm restriction for tokens bypassing 2FA) and
> remains pending manual removal with 2FA/OTP for `staging-0-1-0-rc-3`,
> `staging-0-1-0-rc-2`, `staging-0-1-0-rc-1` and `staging-0-1-0-beta-1`; it
> does not affect `rc` or `beta`. `release-matrix.yml` (run `52547931971`)
> completed on `main` (`17680c2`) with `version=0.1.0-rc.3` and `tag=rc` as
> **58/58 jobs in success**: 48 scaffolds, 8 upgrades from `0.1.0-alpha.29`,
> `0.1.0-beta.1`, `0.1.0-rc.1` and `0.1.0-rc.2` with npm and pnpm, `verify` and
> `declare`. No new features and no public API surface breakage; `0.1.0`
> stable is not published and requires express approval.

- **Native form hydration safety:** `ResourceForm`, `PageForm`, `ActionForm`
  and the `RelationEditor` creation/edition forms now render inside a disabled
  `fieldset` labelled with an accessible name (`Form`/`Formulario`) until
  React completes hydration. Early typing, selection, deletion, button clicks
  and implicit/explicit submissions are blocked by the browser itself before
  hydration, preventing silent value loss, native GET navigations and form
  values/credentials appearing in URLs. The gate unlocks through
  `useSyncExternalStore` (no fixed waits, no React private properties);
  client-only mounts such as `ActionForm` start ready, SSR values and labels
  are preserved, intentional GET forms (filters, resource/relation search and
  dashboard filters) remain intact, and `WidgetPreferencesForm` keeps its
  existing action-based form behavior without the gate. The non-hydrated state
  uses legible 0.8 opacity, `method="post"` is added as defense in depth, and a
  visible/announced `form.loading`/`form.ready` status with a `Spinner` uses
  `role=status`, `aria-live=polite` and `aria-atomic=true`.
- **Generated auth forms:** `login`, `signup`, `forgot-password` and
  `reset-password` templates generated by `dashild init` now use the same
  hydration gate and `method="post"`, closing a pre-hydration credential leak
  into the URL query string. Existing apps generated before RC.3 keep their
  previous auth source until they regenerate or update it manually; the
  repository examples (`blog`, `shop`, `vet-clinic`) and `apps/playground` auth
  forms were updated in this release.
- **Accessibility/catalog additions:** new additive message keys `form.label`,
  `form.loading` and `form.ready` in EN/ES; disabled visual styles completed
  for native selects, checkboxes and the switch.
- **Tests/QA:** added SSR hydration tests for the gate and native forms,
  generated-auth template assertions, and `scripts/e2e-hydration.mjs` (Playwright
  Chromium with CPU throttling 4x and delayed JS chunks: 7/7 steps covering real
  keyboard/mouse interactions, pre/post-hydration submits, create/edit
  persistence and focus, PageForm select fixture, ActionForm dialog, auth URL
  checks and normal-network regression; the gate unlocks in 166 ms on a normal
  network). Unit tests are 334/334 (141 core + 83 cli + 42 create-dashild +
  61 admin + 7 prisma); `pnpm test:release-tooling` 3/3; the `api:surface`
  snapshot matches; `DOCS_PAGEFIND=false pnpm release:preflight` passed; and
  `pnpm audit --prod --json` and `pnpm audit --json` report 0 advisories. CI
  adds the `hydration` job (18/18 jobs green) and the release matrix includes
  `0.1.0-rc.2` as an upgrade source for `rc.2 → rc.3` with npm and pnpm (run
  `52547931971`: 58/58 success, including all 8 upgrade jobs). The existing
  `scripts/e2e-admin.mjs` regression also passed (23 passed, 0 failed, 6 skipped
  fixture-dependent checks, 4 observations).
- **Compatibility and limitations:** no incompatible public API changes and no
  migrations. Forms remain usable after hydration with the same field semantics
  for `null`, `false`, `0` and empty strings; `WidgetPreferencesForm` keeps its
  existing action-based submission behavior without the hydration gate, and
  native GET forms keep working without JavaScript. Because controls are
  disabled while hydrating, browser autofill/password managers may be delayed
  on the generated login form. Without JavaScript or if hydration fails, a
  JavaScript-dependent form stays disabled and shows “Preparing form…” /
  “Preparando el formulario…”. A minor layout shift (CLS) may occur when the
  status line changes to ready. Applications generated before RC.3 that use the
  old generated auth forms should regenerate or update them to get the gate and
  `method="post"`.

## 0.1.0-rc.2 — 2026-12-29

> Release candidate published in the npm `rc` channel on 2026-12-29 across the
> five packages (`@dashild/core`, `@dashild/prisma`, `@dashild/admin`,
> `@dashild/cli`, `create-dashild`), from Git tag `v0.1.0-rc.2` on commit
> `de0bd81`. CI was green on that commit (`ci.yml` run `52486508997`, all 17
> jobs: `check` with Astro 7/Pagefind docs, `integration-db`, `opennext`,
> `upgrade` from `0.1.0-alpha.29` and `0.1.0-beta.1`, and 12 `scaffold`; 329
> package tests plus 3 release tooling tests; public API surface check OK).
> `publish.yml` (run `52489097130`) passed `preflight`, `build` without OIDC or
> secrets, `publish` with OIDC to staging and `smoke`, with tarballs verified
> 5/5 in `staging-0-1-0-rc-2`, `verify-release --version 0.1.0-rc.2 --tag rc`
> 5/5 and `npx create-dashild@rc --version` returning `0.1.0-rc.2`. The
> separate `promote.yml` (run `52490622410`) validated the tag, green CI and
> checkout of the tagged SHA and the exact-version npm smoke with scaffold,
> logged the previous dist-tags and promoted `rc` after verifying it resolves
> to `0.1.0-rc.2` in the five packages. Removing the temporary staging tags
> returned 403 (npm restriction for tokens bypassing 2FA) and remains pending
> manual removal for `staging-0-1-0-rc-2`, `staging-0-1-0-rc-1` and
> `staging-0-1-0-beta-1`; it does not affect `rc` or `beta`. Channels:
> `rc`=`0.1.0-rc.2`, `beta`=`0.1.0-beta.1`, `alpha`=`0.1.0-alpha.29`; `latest`
> remains temporarily on `0.1.0-alpha.28` (R3-09) and was not touched. No new
> features and no public API surface breakage; `0.1.0` stable is not published
> and requires express approval.

- `dashild doctor`: added project diagnostics (warning-only; exit code is
  unchanged when resources have no errors) for missing or outdated Prisma 7
  transitive overrides: `effect` must resolve to >=3.22.1 and `mysql2` to
  >=3.24.7 in `overrides` (npm/Bun), `resolutions` (Yarn) or the pnpm workspace
  `overrides`/`pnpm.overrides`. The CLI prints a `Project:` section with a
  suggested fix (`effect: "^3.22.6"`, `mysql2: "^3.27.0"`) and
  `doctor --json` exposes the additive `diagnostics` array; `warnings` counts
  them. CLI README and reference docs EN/ES document the diagnostic.
- Docs toolchain and audit closure: upgraded to Astro 7.5.4, Starlight 0.43.4
  and `@astrojs/sitemap` 3.7.8, with workspace overrides for
  `css-select@7.0.0`, `css-what@8.1.0`, `domutils@4.1.2`, `effect@^3.22.6` and
  `mysql2@^3.27.0`. `pnpm audit --prod` and full `pnpm audit` now report **0
  advisories** (the 21 residual advisories in the static docs toolchain are
  closed). The docs build and Pagefind index were verified in CI and
  production Vercel on AVX2-capable runners; docs README documents the Astro 7
  requirement.
- Release/QA tooling: added the dispatchable `release-matrix.yml` workflow
  (full 48 scaffold combinations from npm across npm/pnpm × sqlite/postgresql/
  mysql × demo/blog/shop/saas × Node 22/26, plus four exact-version npm upgrade
  smoke jobs and tarball/channel verification). No functional features were
  added; public runtime behavior is otherwise unchanged from rc.1.
- Compatibility: no incompatible changes or migrations from `0.1.0-rc.1` to
  `0.1.0-rc.2`. Apps that already have the Prisma overrides present see no new
  `doctor` warnings; apps missing or with outdated overrides receive a warning
  with the suggested values. The docs toolchain change does not affect apps.
- Verification for this published candidate: `pnpm audit --prod --json` and
  `pnpm audit --json` report **0 advisories**; package unit tests (329) and
  release tooling tests (3) green in CI; docs build with Astro 7/Starlight 0.43
  and Pagefind in CI/Vercel; PostgreSQL integration, OpenNext, upgrade smokes
  from `0.1.0-alpha.29` and `0.1.0-beta.1` and 12 scaffold jobs green; the
  exact clean npm install smoke executed in the release workflows. The full
  48-combination `release-matrix.yml` workflow (run `52491128648`) completed
  **54/54 jobs in success**: 48 npm scaffolds (npm/pnpm × sqlite/postgresql/
  mysql × demo/blog/shop/saas × Node 22/26), four exact-version upgrades from
  `0.1.0-alpha.29` and `0.1.0-beta.1` (npm/pnpm), `verify` and `declare`. The
  workflow was then extended with `0.1.0-rc.1` as an upgrade source and a
  second execution (run `52493299873`) completed **56/56**, adding the exact
  `0.1.0-rc.1 → 0.1.0-rc.2` upgrade with npm and pnpm.
- BookingCore RC.1 integration closed: `0.1.0-rc.1` was integrated in
  BookingCore commit `143effd` (`origin/develop`, final documentation
  verification; commits `4a04f50` docs, `eb53b34` upgrade, `1e0502f` tokens,
  `63edd40` tests, `c63a0dd` demo fix). BookingCore docs/quality/upstream
  feedback record `0.1.0-rc.1` integrated, `pnpm dashild doctor` 0 errors / 0
  warnings, clean `pnpm audit`, 256/256 unit tests, 143/143 integration tests,
  51 E2E passed with 2 demo skips and 0 failures, builds OK, and no local
  Dashild patches.

## 0.1.0-rc.1 — 2026-12-28

> Release candidate published in the npm `rc` channel on 2026-12-28 across the
> five packages (`@dashild/core`, `@dashild/prisma`, `@dashild/admin`,
> `@dashild/cli`, `create-dashild`), from Git tag `v0.1.0-rc.1` on commit
> `f97aa4a`. CI was green on that commit (`ci.yml` run `52387109296`, all 17
> jobs: `check`, `integration-db`, `opennext`, `upgrade` from
> `0.1.0-alpha.29` and `0.1.0-beta.1`, and 12 `scaffold`); `publish.yml` (run
> `52387742472`) passed `preflight`, `build` without OIDC or secrets, `publish`
> with OIDC to staging and `smoke`, with tarballs verified in
> `staging-0-1-0-rc-1` (independent local verification 5/5 and the
> `create-dashild@0.1.0-rc.1 --version` smoke OK). The separate `promote.yml`
> (run `52389040435`) validated the tag, green CI and checkout of the tagged
> SHA and the exact-version npm smoke with scaffold, logged the previous
> dist-tags and promoted `rc` after verifying it resolves to `0.1.0-rc.1` in
> the five packages. Removing the temporary staging tag returned 403 (npm
> restriction for tokens bypassing 2FA) and is pending manual removal for
> `staging-0-1-0-rc-1` and `staging-0-1-0-beta-1`; it does not affect `rc` or
> `beta`. Channels: `rc`=`0.1.0-rc.1`, `beta`=`0.1.0-beta.1`,
> `alpha`=`0.1.0-alpha.29`; `latest` remains temporarily on `0.1.0-alpha.28`
> (R3-09) and was not touched. No new features and no public API surface
> changes; `0.1.0` stable is not published and requires express approval.

- Accessibility fixes in `@dashild/admin` (feature-frozen stabilization; no
  public contract changes): **A6** table captions/localized names, scoped
  headers and `aria-sort` in resource tables, plus labelled RelationManager
  sections with captions/scope; **A7** relation deletion confirmations use the
  accessible `AlertDialog` and inline relation editing exposes
  `aria-expanded`/`aria-controls` with focus entry/restoration; **A9**
  RelationMultiSelect, PhoneField and ColorField are named by their field
  labels and list search exposes a localized `search` landmark; **A10** the
  admin shell applies the resolved locale to its container and synchronizes
  `documentElement.lang`; **A12** chart tokens (`--chart-1..5`) meet 3:1
  contrast with distinct hues in light/dark across scaffold, playground and
  examples; **A13** action success toast uses `shell.actionDone` and the
  current breadcrumb is plain text with `aria-current="page"`. Regression
  tests added; A8/A11 and the remaining A13 points stay as post-0.1.0 debt;
  R1–R8 remain unmeasured and out of scope.
- Release engineering for RC and stable: `.github/workflows/publish.yml`
  supports a stable version only through `channel=stable` and always publishes
  to a temporary staging dist-tag; the no-OIDC `build` job (with
  `api:surface` and `docs:build`) is separated from the OIDC/`publish` job;
  `promote.yml` validates the release tag and green CI for the tagged SHA,
  checks out that exact SHA, logs prior dist-tags and uses the
  `npm-release`/`npm-latest` environments (with review required for
  `npm-latest`); CI runs `test:release-tooling` and upgrades from both
  `0.1.0-alpha.29` and `0.1.0-beta.1`; `bump-version` preserves historical
  README/channel statements; `smoke-matrix` accepts `rc`/`stable` profiles and
  defaults to `alpha.29`/`beta.1` upgrade sources; `release:stable` added.
- Verification for this candidate: 320 unit tests (320/320), release tooling
  tests (3/3), typecheck, build, public API surface snapshot, local preflight
  and docs build, PostgreSQL integration (CI), OpenNext (CI), upgrade smoke
  from `0.1.0-alpha.29` and `0.1.0-beta.1`, E2E of the accessibility fixes on
  a generated app (demo EN 22 passed / 0 failed; demo ES×dark 25 passed /
  0 failed; relation fixture with RelationEditor/PhoneField/ColorField 6
  passed / 0 failed; documented limits: no axe-core, screen reader,
  WebKit/Firefox, zoom/reflow, 320/430 px, or A12 on a real chart), and the
  clean install smoke from npm on the exact published version, executed and
  passed in the release workflows (`publish.yml` smoke, `promote.yml`
  exact-version smoke with scaffold, and `create-dashild@0.1.0-rc.1
  --version`). The 21 `docs` toolchain audit warnings are unchanged and remain
  pending express approval for RC.1/0.1.0; the full 48-combination matrix was
  not executed and remains a documented limit/gate for the stable release.
- BookingCore integration: the joint validation of `0.1.0-beta.1` was closed
  in BookingCore commit `8eaabd2` (`origin/develop`), with BC-02 to BC-06
  closed with evidence (256 unit tests, 142 integration tests, 50 E2E passed
  with 2 skipped, `dashild doctor` 0 errors / 0 warnings, both builds
  successful, clean `pnpm audit --audit-level high`, no local patches). No new
  beta.1 integration is required for RC.1; see
  `internal/reunion3/rc1-cierre-bookingcore.md`.

## 0.1.0-beta.1 — 2026-12-28

> Stabilization prerelease published in the npm `beta` channel on 2026-12-28
> across the five packages (`@dashild/core`, `@dashild/prisma`,
> `@dashild/admin`, `@dashild/cli`, `create-dashild`), from Git tag
> `v0.1.0-beta.1` on commit `88b9948`. CI was green on that commit across all
> jobs (check, integration-db, OpenNext, upgrade and 12 scaffolds); the publish
> workflow verified the staged tarballs and ran its smoke tests; the separate
> promotion workflow verified the published version with an exact-version npm
> smoke test including scaffold before promoting `beta`. It contains no new
> features or contract expansions. `0.1.0-alpha.29` remains available in the
> `alpha` channel, and `latest` remains temporarily on `0.1.0-alpha.28` under
> the documented exception (R3-09).

- Prisma 7 compatibility fixes in `@dashild/core/server`: `relationEditor` no
  longer filters a required child foreign key with `not: null` (which Prisma 7
  rejects); `relationMutation` `update`, `delete` and `reorder` keep the unique
  pivot id at the top level of `WhereUniqueInput` while applying a non-empty
  `policy.where` scope inside `AND`; missing required fields now report
  localized `validation.required` / `validation.select` messages on create and
  update (`es`/`en`). Covered by new unit regression tests and the real
  PostgreSQL integration suite.
- Security: `ThemeScript` escapes `<`, `>`, `&`, U+2028 and U+2029 when
  serializing inline script values, with a regression test. Release workflows
  pin GitHub Actions to full commit SHAs, check out the validated commit SHA,
  publish prerelease tarballs under a temporary `staging-*` dist-tag and assign
  the requested channel only through the separate promotion workflow after
  verification and smoke tests.
- Scaffolder: generated apps pin patched transitive Prisma 7 dependencies
  (`effect` and `mysql2`) through `overrides`/`resolutions` (or
  `pnpm-workspace.yaml` overrides for pnpm) and move `shadcn` to `^4.24.1`.
  Lockfile resolution and audit checks for npm and pnpm of the generated app
  reported zero findings; yarn and bun resolution also selected the patched
  versions. The clean npm smoke test for the published version was executed in
  the release workflows and passed. New tests cover the generated manifests.
  Existing apps upgraded to beta.1 should add the same overrides; the Upgrading
  guide documents it.
- Testing and release tooling: added a real PostgreSQL integration suite
  (`pnpm --filter playground db:integration`) and the CI `integration-db` job;
  added the `scripts/verify-api-surface.mjs` public export snapshot check and a
  CI step for it; expanded the upgrade smoke (`scripts/smoke-upgrade.mjs`) and
  scaffold/upgrade matrix (`scripts/smoke-matrix.mjs`, 48-combination `beta`
  profile and upgrade matrix from `0.1.0-alpha.29`/`0.1.0-alpha.28` to an exact
  target); added the Playwright admin E2E harness (`scripts/e2e-admin.mjs`).
  The E2E matrix passed on a generated app in English and Spanish, light and
  dark (22 passed, 0 failed per combination; 2 justified skips and 4
  observations per combination are documented). The upgrade smoke verifies
  `dashild doctor` and `next build` from `0.1.0-alpha.29` to the target
  version; the local `alpha.29 → beta.1` upgrade passed with `dashild doctor`
  reporting 0 errors and `next build` succeeding, and the CI `upgrade` job was
  green. The full beta gate and the smoke tests of the published packages were
  executed on the tagged commit and passed.
- Accessibility: expanded `@dashild/admin` regression coverage (landmarks,
  localized labels, table semantics, form/field labeling, theme script and
  widget preferences). Fixed the beta.1 review findings A1 (focus/border/ring
  contrast above 3:1 in light and dark), A2/A3 (validation/alert and navigation
  semantics) and A4/A5 (remaining hardcoded labels moved to the EN/ES message
  catalog; contextual accessible names and `aria-current` on repeated controls).
  Remaining accessibility and performance findings A6-A12 and R1-R8 are tracked
  as post-beta.1 debt with priorities and validation criteria; no performance
  optimization is applied without prior measurement.
- Documentation: added EN/ES guidance for upgrading from `0.1.0-alpha.29` to
  `0.1.0-beta.1` and updated installation/README notes to reflect the beta
  channel and the temporary `latest` exception without rewriting historical
  `0.1.0-alpha.28` warnings.

## 0.1.0-alpha.29 — 2026-12-28

> Corrective prerelease. Published in the npm `alpha` channel on 2026-12-28 after CI green on the tagged commit (`v0.1.0-alpha.29`), registry integrity verification and a clean npm install smoke test. `latest` remains on `0.1.0-alpha.28` until a separate promotion decision; `alpha.29` is never promoted to `latest` automatically.

- Fixed the `alpha.28` scaffold type regression: generated Better Auth session, panel, runtime and server glue are explicitly typed with `CurrentUser`; the blog template's session override is typed too. `WidgetPreferencesAdapter`, `PanelDefinition.headerSlot` and `PageDefinition` callbacks use method signatures so source code generated by `alpha.28` keeps compiling against the corrected types, while extended `CurrentUser` types remain preserved for panels and pages. Added a compile-time admin regression fixture that mirrors the generated `alpha.28` shape.
- Security: `create-dashild` now depends on `tar@^8.2.3` and extracts GitHub template archives through a hardened helper (`strict`, `preservePaths: false`, rejects symlinks/hard links and non-file entries) with regression tests. `docs` direct `sharp` updated to `^0.35.6`; playground `cross-spawn`/`mysql2` updated to patched versions. Residual audit findings in the static docs toolchain and internal playground were triaged and documented; published runtime packages (`core`, `admin`, `cli`, `prisma`) have no production root findings in this audit.
- Release process reform: publication and channel promotion are separate workflows. `publish.yml` requires a Git tag on `main`, lockstep version/channel match, a green `ci.yml` run for the tagged commit, builds and verifies tarballs in CI, publishes with an explicit prerelease tag (and optional provenance) and never moves `latest`; the post-publish smoke tests install the exact version from npm. The new `promote.yml` requires exact confirmation, re-verifies and smokes the published version, and refuses `latest` for prereleases. Added `scripts/release.mjs`, stronger `scripts/verify-release.mjs` content/integrity checks and checksums, and removed the hardcoded `alpha` `publishConfig.tag` from packages.
- Release tooling: `release:bump` supports `alpha.N`, `beta.N`, `rc.N` and stable versions and updates example manifests/workspaces/READMEs without rewriting historical warnings in README/docs. `dashild upgrade --tag` accepts `latest`, `alpha`, `beta` and `rc` (exact `--to` remains supported). `smoke-scaffold.mjs`/`smoke-upgrade.mjs` support registry mode with exact published versions, configurable tarball directories and a `dashild doctor` step; `scripts/smoke-matrix.mjs` defines the bounded declared support matrix; CI scaffold coverage expands to 12 combinations including `saas`, both package managers per database and Node 26.
- Documentation: visible warnings for `0.1.0-alpha.28` in README, CHANGELOG and EN/ES installation/upgrading docs, plus the approved `alpha → beta → rc → 0.1.0` versioning policy (with explicit SemVer `0.x` scope and `latest` reserved for approved stable releases, temporary exception documented).

## 0.1.0-alpha.28 — 2026-12-27

> **Known defects (erratum) — not recommended for new installs.** Projects
> generated with `create-dashild@0.1.0-alpha.28` fail to compile because of a
> type regression in `AdminPage`/`WidgetPreferencesAdapter`, and
> `create-dashild` includes a vulnerable `tar` dependency. `latest` points to
> this release only temporarily until the corrective `0.1.0-alpha.29` passes the
> release gates; do not use it in production. See the `0.1.0-alpha.29` entry
> above and the
> [upgrading guide](https://github.com/dashild/dashild/blob/main/docs/src/content/docs/getting-started/upgrading.mdx)
> for the versioning policy.

- Widget preferences save contract: `widgetPreferencesAction` accepts
  `WidgetPreferencesSaveResult` (`{ ok, message? }`) or a legacy `void`; the
  dashboard customize form now renders accessible `status`/`alert` feedback and
  the generated `saveWidgetPreferences` returns a typed result with localized
  validation/save errors.
- Safe per-user preference persistence: `WidgetPreferencesAdapter` is generic
  over `TUser`; `runtime.loadWidgetPreferences` / `saveWidgetPreferences`
  execute the new `jsonFieldWidgetPreferences({ model, field, userField? })`
  descriptor with `where: { [userField]: user.id }` against the base Prisma
  client without exposing that client to adapters. Custom adapters keep their
  policy-scoped `db`; loaded preferences are sanitized by
  `normalizeWidgetPreferences` (with size limits), and generated actions ignore
  widget ids outside the panel catalogue.
- `ChartDataset.label` (and chart legends/accessibility tables) accepts
  `LocalizedText` and resolves with the active locale.
- `PageDefinition`, `PageRenderContext`, `PageAuthorizationContext`,
  `definePage<TUser>` and `defineFormPage<TUser>` preserve extended
  `CurrentUser` types.
- Accessibility: dashboard table widgets emit captions and scoped row/column
  headers; charts expose a localized `role="img"` summary plus a data-table
  alternative; dashboard dateRange `to` inputs are programmatically labeled;
  built-in primary palettes and widget semantic tones meet WCAG AA contrast in
  light/dark modes; `AdminShell` adds a localized skip link to the focusable
  main content.
- Tests, EN/ES docs, upgrading guide, agent skill and examples updated to
  alpha.28.

## 0.1.0-alpha.27 — 2026-12-25

- DSH-E optional improvements:
  - Dashboard-wide filters (`panel.dashboardFilters`, `WidgetContext.filters`) with normalized dateRange/text/select/boolean values and a shared GET filter bar.
  - Persistent per-user widget preferences (`panel.widgetPreferences` load/save adapter, stable widget `id`, `applyWidgetPreferences`, native customize form via `widgetPreferencesAction` / generated `saveWidgetPreferences`).
  - Generic server-rendered header slot (`panel.headerSlot`) for app components such as notification bells; no notification engine added.
  - Advanced authorization: async `scope`, global `policies.authorize` adapter, per-record `canRecord.view/update/delete` predicates and record-aware `canPerform`/`canPerformRecord`.
  - Relation scalability: o2m/m2m list relation filters (`some`), relation editor child candidate search support, widget polling via `refreshSeconds`.
  - Additional languages can register catalogs with `registerLocaleMessages(locale, catalog, formatLocale?)`.
- Tests for dashboard filters/widget preferences, async/record authorization, relation filters and locale registration; docs EN/ES updated.

## 0.1.0-alpha.26 — 2026-12-25

- Native relation editor for explicit intermediate entities: `ResourceDefinition.relations` declares pivot model, child relation, editable fields (nullable/tri-state), ordering, search/pagination, per-operation permissions and domain handler key. Supports create/update/reorder/delete and attach/detach semantics.
- Transactional mutation contract: `runtime.relationMutation` opens one Prisma interactive transaction, runs a configurable domain handler with shared `tx` and a validated/authorized transactional `writer`, revalidates final touched rows before commit, and forces rollback on `ok:false`, exceptions or authorization failure via a sentinel.
- `runtime.relationEditor` loads paginated/searchable rows, child candidates, localized field options and per-operation capabilities; parent, pivot and child policies are enforced; cross-tenant targets are rejected.
- `runtime.relationImportCsv` routes pivot CSV creation through the same mutation plan (all-or-nothing) instead of writing the pivot table directly.
- New admin `RelationEditor` with i18n, mobile-friendly layout, search, pagination, reorder and edit controls; wired through `relationMutationAction` in generated server actions/routes. Existing `RelationManager` remains for resources without native editors.
- Added core transactional/authorization/rollback/CSV tests and EN/ES relation editor guide + server API updates.

## 0.1.0-alpha.25 — 2026-12-25

- Per-request language: `CurrentUser.locale`, optional `AdminPage` `locale`/`formatLocale` props, precedence user preference → request locale → `panel.locale` → `en`, and `runtime.withLocale(locale, formatLocale?)` returning an isolated lightweight runtime view. Shared runtimes are never mutated; concurrent requests stay independent.
- Generated server actions resolve the current user's locale and run through `runtime.withLocale`, so validation and Prisma errors follow the request.
- Nullable boolean tri-state: `tristate: true` renders a `null` / `true` / `false` select with optional `nullLabel`, `trueLabel` and `falseLabel` (`LocalizedText`); forms and runtime preserve `null` vs `false` on edit.
- Docs EN/ES for request language, runtime `withLocale`, `CurrentUser.locale` and tri-state booleans; added dynamic-locale, concurrency and tri-state tests.

## 0.1.0-alpha.24 — 2026-12-25

- Internationalization: `LocalizedText` (`string | { en, es }`) and `resolveLocalized` with deterministic fallback are accepted across resource, form, filter, action, navigation, panel/home, page and widget labels.
- Enum selects and enum filters support `optionLabels` without changing the stored Prisma value; `dashild doctor` validates option label keys against the enum values.
- Separated regional formatting from interface language: `PanelDefinition.formatLocale`, `DashboardRuntimeOptions.formatLocale`, `formatLocale` in `WidgetContext`/`PageRenderContext`, and `formatCell`/common-field options using `Intl` with the regional locale. `timezone` and `currency` stay independent; existing `panel.locale` behavior is preserved.
- Updated form/page/widget contexts and admin components to resolve localized labels; documentation EN/ES for resources, widgets, customization, custom pages and server API.
- Added core/admin localization tests.

## 0.1.0-alpha.23 — 2026-12-25

- Forms now apply `default` only on create, preserve stored `null`/`0`/`false`/`""` on edit, send only changed fields (patch), keep `datetime` seconds and convert wall time with the panel timezone, and share the same value semantics between `ResourceForm` and `PageForm`.
- `save()` authorizes the final normalized values after hooks; `runAction()` validates/normalizes declared action forms before checking `requires`.
- Security hardening: scoped client fails closed for models without a resource/policy unless `allowUnmanagedModels: true`; scoped creates/`createMany`/`upsert` require explicit `can.create` on final Prisma data; no silent fallback to a plain client without `$extends`; runtime list/record/relation-manager includes are sanitized against the related policy; editable relations whose target lacks a resource/policy fail closed; relation/filter options load under the related policy.
- Examples/templates: blog and vet-clinic `.env.example` close public signup and require verification (seeds enable signup only for the seed process); demo starter scopes users/posts to their owner; `dashild init` appends secure auth defaults (`ALLOW_SIGNUP=false`, `REQUIRE_EMAIL_VERIFICATION=true`).
- Added security/form regression tests in core and admin.

## 0.1.0-alpha.22 — 2026-12-23

- Header theme menu: `SiteHeader` now renders an accessible dropdown with
  System, Light and Dark options (current mode marked) instead of a single
  toggling button. Choosing an option submits `mode` and `next` to the same
  `themeAction`, so apps can select a mode directly.
- New i18n keys `shell.theme`, `shell.themeSystem`, `shell.themeLight` and
  `shell.themeDark` (EN/ES); `shell.changeTheme` remains the trigger label.
- `dashild init`, examples and EN/ES docs persist the submitted `mode` while
  keeping the old cycling fallback for existing apps.

## 0.1.0-alpha.21 — 2026-12-23

- `color` field: native string field with uppercase hex normalization
  (optional `#`, `#RGB` → `#RRGGBB`, `#RRGGBBAA` with `allowAlpha`), preset
  swatches (`presets`), hex input and a modal color wheel with brightness and
  optional alpha sliders. Table `format: "color"` renders a swatch plus hex.
- `time` field: native time input storing strict `HH:mm` (or `HH:mm:ss` with
  `withSeconds`), optional `allowEndOfDay` (`24:00` / `24:00:00`), and exported
  `timeToMinutes` / `minutesToTime` helpers.
- `url` field: validates `http(s)` URLs, optionally allows same-origin paths
  with `allowRelative` (rejecting `//`, `javascript:` and control characters),
  shows a safe preview link, and supports table `format: "url"`.
- `currency` common field: ISO 4217 catalog (~178 codes) with localized names
  and symbols, `only`/`exclude`, uppercase normalization, server-generated
  options, CSV/action validation, and `dashild doctor` catalogue warnings.
- All three dedicated fields and `currency` share server/client validation and
  normalization across forms, action forms, `defineFormPage`, direct `save()`,
  and CSV import; `dashild doctor` warns about invalid color presets.
- Fix: single-value relation controls render as selects again (they no longer
  fall through to the phone control).
- Tests, EN/ES docs, agent skill and examples updated to alpha.21.

## 0.1.0-alpha.20 — 2026-12-23

- Accessibility: the sidebar content is wrapped in a labeled `<nav>` landmark
  (`shell.navigation`, localized) so navigation and active items are contained
  in a landmark; `CardTitle` accepts `asChild` and generated sign-in/sign-up/
  password pages render an `<h1>` heading.
- Common fields (`locale`, `timezone`, `country`, `phone`): native `FieldType`s
  for Prisma `String` columns with server-generated localized options
  (`Intl.DisplayNames`, IANA zones grouped by region, phone calling codes),
  `only`/`exclude` restrictions, `defaultCountry` for phones, and a composite
  phone control that stores E.164. Forms, action forms, `defineFormPage`,
  direct `save()` and CSV import share the same normalization and validation
  (BCP 47 locales, uppercase ISO alpha-2 countries, IANA timezones, E.164
  phones via `libphonenumber-js`); `dashild doctor` warns about catalog values
  outside the restrictions. Custom action/page forms receive generated common
  options automatically.
- Dashboard home and sidebar configuration without copying the shell:
  `panel.home` (`title`, `subtitle`, `resources` boolean or
  `{ title, showModel }`), `panel.navigation` (`dashboard` show/label/icon/
  group/order and `groups` order), `order` on resources/pages, and merged
  groups by label. `DashboardHome` accepts the same `home` prop and
  `PageRenderContext` includes `timezone`.
- Badges: `ColumnDefinition.labels` maps values to text or `{ en, es }`
  translations following `panel.locale`; `tone` adds semantic `info`,
  `success`, `warning`, `danger`, `neutral` while keeping `accent`/`green`/
  `muted`/`danger` aliases. Custom action `icon` resolution and built-in action
  icons are documented.
- Tests, CI type checks, EN/ES docs, the agent skill, and examples updated to
  alpha.20.

## 0.1.0-alpha.19 — 2026-12-19

- Date formatting respects `panel.timezone`: `formatCell`/`CellValue` accept a
  timezone, the shell provides it through context (default UTC), and built-in
  `date`/`datetime` cells pass `timeZone` to `Intl.DateTimeFormat`, eliminating
  server/browser hydration mismatches.
- Root layouts avoid the pre-paint light flash: added `ThemeScript` (blocking
  cookie/`prefers-color-scheme` initializer in `<head>`) plus `color-scheme`
  meta and `suppressHydrationWarning`; generated scaffold and examples updated
  and documented EN/ES.
- `ActionDefinition.form` values are now validated server-side in `runAction`
  with the same declarations/rules as the client (required, types, options,
  pattern/length, numeric bounds, unknown fields); exported
  `parseActionInput`, returning `fieldErrors` before handlers run. Action form
  submissions send only declared form values.
- `minorUnits` form rules are consistent: server `min`/`max` compare stored
  minor units against major-unit rules scaled by `10^scale`, matching client
  validation, with regression tests for Int cents and direct API values.
- Docs cleanup: removed outdated “custom widgets not supported” lines in
  EN/ES widgets guides and rewrote the CalendarKit Pro recipe against the real
  2.0.0 `Scheduler`/`CalendarEvent` exports and props.

## 0.1.0-alpha.18 — 2026-12-18

- Minor-unit currency: `ColumnDefinition` and `FieldDefinition` accept
  `minorUnits: true` or an explicit `scale`; cells/detail views divide by
  `10^scale`, while form controls edit major units and submit the stored
  integer/string minor units. Default behavior stays major units.
- Date filters: `FilterDefinition` supports `dateRange` (`fieldFrom`/`fieldTo`
  query params, `gte`/`lte`) and `presets` on `date` filters (`today`,
  `yesterday`, `week`, `month`, `last7`, `last30`, `last90`, etc.). DateTime
  date-only filters resolve to a day range in the configured panel timezone
  (`panel.timezone`, UTC default), with deterministic `now` support in query
  helpers; existing single-value filters remain unchanged.
- Action forms: `ActionDefinition.form` declares fields rendered in a validated
  dialog; collected values are passed as `values` to `runAction`/the handler.
  Confirmation-only actions keep their existing dialog.
- Write hooks: `createDashildRuntime({ hooks: { Model: { beforeSave, beforeDelete } } })`
  runs server-only hooks with the scoped `db`, user, values and mode
  (`create`/`update`/`import`/`delete`). `beforeSave` can normalize values or
  reject with `fieldErrors`/`message` for forms and CSV import; `beforeDelete`
  can block deletes.
- Custom dashboard widgets: `type: "custom"` supports server-rendered
  `render(context)` widgets or `component` + serializable `data()` registered
  with `registerWidget`, preserving `canView`, width and sort.
- Dashboard table widgets accept `mobileCards` using the shared resource card
  layout below `md`, with desktop tables and existing cell/empty behavior intact.
- Custom page forms: exported `PageForm` and `defineFormPage` from
  `@dashild/admin` reuse field definitions/validation, Server Action wiring,
  pending/error/success states and page authorization.
- Calendar recipe: added EN/ES guide with a typed optional CalendarKit Pro
  adapter, theme token bridging, server-side data loading and authorized
  drag-and-drop Server Action callbacks; core remains calendar-agnostic.
- Docs and agent skill updated for all new APIs; examples/lockfiles bumped to
  alpha.18.

## 0.1.0-alpha.17 — 2026-12-17

- Clearing nullable nonnumeric fields: the form schema now sends `null` for an
  empty optional control instead of dropping it as `undefined`. The runtime
  accepts blank strings and explicit `null` on optional updates (persisting SQL
  `NULL` or disconnecting an optional relation), while omitted fields remain
  unchanged. Required fields still reject blank values and explicit `null`.
  Create behavior, numeric coercion and relation disconnect semantics are
  unchanged. Unit tests cover text, textarea, email and required fields.

## 0.1.0-alpha.16 — 2026-12-17

- Numeric resource fields: the native form submits strings and the server now
  coerces them to `Int`/`Float` numbers before Prisma validation, while
  `Decimal`/`BigInt` keep their string mapping. Numeric `min`/`max` rules compare
  magnitude instead of string length, blank optional fields stay empty (`null`)
  rather than `0`, fractions are rejected for `Int`, and direct API submissions
  get the same validation. Regression tests cover both paths.
- Custom pages: `definePage` and `panel.pages` add server-rendered pages to the
  native shell and navigation. `canView` protects direct requests and hides
  unauthorized links, duplicate slugs across resources/pages fail fast, and
  pages can use their own authorized Server Actions. The vet clinic example
  ships a calendar and an admin-only singleton settings screen; docs EN/ES and
  the agent skill cover the extension.
- Mobile resource cards: `table.mobileCards` opts into a touch-friendly card
  list below `md` (`primary` heading and ordered `secondary` fields) while the
  sortable table remains on desktop. Cards share server-loaded rows, search,
  filters, pagination, empty states, cell renderers, permission-filtered row
  actions and confirmation dialogs, with 44 × 44 px primary touch targets.
- Cloudflare Workers / OpenNext: new `--deployment cloudflare-opennext` target
  for `create-dashild` (PostgreSQL + Better Auth) using Webpack,
  default-output `prisma-client-js` and the Dashild metadata generator in one
  schema, request-scoped Prisma (`PrismaPg`, `maxUses: 1`) and request-scoped
  Better Auth. Generated `.dev.vars` keeps local runtime values out of the
  Worker build, and OpenNext/Wrangler config plus a `smoke:opennext` Playwright
  test verify sign-in, Server Action creation and PostgreSQL reads in local
  `workerd`. Docs include the tested combination and runtime-variable rules.
- Fix: demo starter resources now declare their policy marker so their lists
  open under the demo policies instead of failing closed.
- Fix: the OpenNext scaffold's pnpm workspace allows the `workerd` build script.

## 0.1.0-alpha.15 — 2026-11-30

- Security follow-up: relation scope validation coerces `Int`/`BigInt` ids
  before querying, so Int-keyed relations are not falsely rejected.
- `create-dashild` detects a local/GitHub template named `shop` and applies the
  same staff-only env defaults as `--template shop`.
- Agent skill: guidance for relation writes, author attribution and staff
  allowlists.

## 0.1.0-alpha.14 — 2026-11-30

- Security: relation ids submitted to `save()`/CSV import are checked against
  the related resource's policy scope; attaching/detaching now validates both
  ends and requires child update permission.
- Security: CSV exports neutralize spreadsheet formulas (`=`, `@`, control
  characters, and non-numeric `+`/`-`).
- Security: the shop starter closes public signup, requires email verification,
  and restricts access to `DASHILD_STAFF_EMAILS`; the seed enables signup only
  inside its own process.
- Security: the blog starter only lets authors attribute posts to themselves,
  only admins create/edit comments in the panel, and non-admins only see their
  own staff row.
- Security: playground staff management is admin-only, so a USER cannot promote
  themselves or edit another user.
- Security: generated redirects reuse a `safeRedirectPath` helper that rejects
  backslashes, control characters, protocol-relative and external URLs.
- Tests for relation scope, CSV formulas, safe redirects and secure templates.

## 0.1.0-alpha.13 — 2026-11-28

- Docs: full step-by-step tutorials for the `shop` and `blog` examples, with
  screenshots of tables, forms, tenant switching, custom cells, relation
  managers, actions and CSV import.
- Docs: screenshots in the vet clinic tutorial.
- Docs: the site moved from `apps/docs` to `docs/`; Vercel's Root Directory is
  `docs` and the project is linked from the repository root.
- README: the Open Graph image is the repository header.
- Dashboard widgets: `defineWidget` with stats, chart and table types, scoped
  server data, widths/order, and role-based `canView`.
- `dashild make:widget <name>` with `--stats`/`--info`, `--chart [type]`,
  `--table`, `--width`, `--no-register` and `--dry-run`; one file per widget
  registered in `panel.widgets`.
- Dashboard home renders widgets above the resource cards; charts use Recharts.
- Docs: dashboard widgets guide (EN/ES), CLI reference, agent skill reference,
  and the shop example now ships stats, a doughnut chart and a latest-orders
  table.

## 0.1.0-alpha.12 — 2026-11-28

- `dashild upgrade`: updates the four `@dashild/*` packages from a dist-tag,
  installs them, runs `prisma generate`, and records the stack version in
  `dashild.json`. `--check` reports drift for CI; `--dry-run` previews. The
  `--to` flag pins an exact version.
- `upgrade` applies safe glue codemods: this release adds the CSV export/import
  actions and route props to apps generated by earlier alphas, and refreshes
  their version markers. A CI smoke scaffolds alpha.11 from npm and upgrades it
  to alpha.12.
- Generated glue carries `// dashild:generated <version>` and `upgrade` lists
  the marker of each file so older glue is visible.
- New `blog` starter: posts, categories, tags, comments, editorial workflow, and
  author-scoped policies.
- New `shop` starter and example: products, stock, suppliers, customers, orders,
  order items, decimal money, and status actions.
- CSV import/export on list pages: current view export, create-only import with
  validation, row caps, and scoped permissions.
- Templates can replace generated files listed in `overwrite` (the blog starter
  uses it for `session.ts` and `actions/index.ts`).
- Fix: relation form options were empty in single-tenant apps.
- Fix: successful row and form actions refresh the table without a reload.
- Agent skill for Dashild (`pnpm dashild skill install`) that teaches coding
  agents the resource/policy/action rules and the verification loop. Validated
  on a library app; the run fixed the metadata-after-migrate step, added a seed
  reference, and documented `db: unknown`, optional action ids and Decimal
  strings.
- `llms.txt` and generated `llms-full.txt` on the docs site.
- Docs: Upgrading guide, `dashild upgrade` reference, blog starter, and the AI
  assistant page.
- Landing SEO: Open Graph and Twitter images (English and Spanish), absolute
  URLs, canonical alternates, structured data, and `robots.txt`.

## 0.1.0-alpha.11 — 2026-11-27

- Filter bar: declared filters render as controls (enum, relation, boolean,
  text, number, date) and submit a GET form; options are resolved per user.
- Tenancy is a first-class option: `dashild init --tenancy` and
  `create-dashild --tenancy` add the Organization model, `User.organizationId`
  and `role`, an organization-aware session, the switch action, and the sidebar
  switcher.
- New `saas` starter: organizations, members, and projects isolated by tenant,
  with a seed for two organizations.
- Docs: Multi-tenancy guide and Server API reference (English and Spanish).
- SQLite smoke now opens the seeded `dev.db` to prove the Prisma CLI and the
  adapter resolved the same file.
- Multi-tenant veterinary clinic example in `examples/vet-clinic`: two clinics,
  roles, relations, actions, filters, and a custom cell, with a step-by-step
  tutorial in the docs.

## 0.1.0-alpha.10 — 2026-11-27

- Docs logo split into three assets: `logo.svg` (currentColor, inline),
  `logo-light.svg` and `logo-dark.svg` for `<img>` usage. The D is a cutout, so
  it always takes the background color.
- The panel renders `brand.logo` in the sidebar and falls back to the Dashild
  mark, which inherits the theme text color.

## 0.1.0-alpha.9 — 2026-11-26

Documentation audit fixes and the code gaps behind them.

- Docs (English and Spanish) corrected across all eight pages: valid
  `definePolicies` examples, `withDashildScope` import, `prisma generate`
  before `init`, registry casts, real scope coverage, `tone`/`format` values,
  no filter UI, `table.actions` replacing the built-ins, template reapplication
  and pinning semantics, conditional env keys, and complete CLI flags/exits.
- `dashild doctor` recognizes the `resourceActions.Model = { ... }`
  assignments that `dashild make:action` writes (no more false missing-handler
  error).
- `dashild init` generates a theme switch that works: the mount route reads the
  `dashild_theme` cookie and passes `toggleTheme`, which cycles
  light → dark → system.
- Client form validation follows the panel `locale`.
- `format: "number"` formats with the panel locale.
- `ui:add` prints the concrete registration call (`registerCell("avatar",
  AvatarCell)`) and skips unknown names.
- A template's `env` keys are appended to `.env.example`.
- Landing copy no longer promises migrated and seeded data.

## 0.1.0-alpha.8 — 2026-11-26

- Documentation site with Astro + Starlight: English primary, Spanish mirror,
  Pagefind search, language picker, edit links, sitemap, and a CI build.
- New product landing (monochrome, Geist/JetBrains Mono) and a monochrome docs
  theme with the same logo mark. Deployed at <https://dashild.vercel.app> and
  `/es`.
- All READMEs rewritten in English.
- MySQL 8.4 verified end-to-end (scaffold, migrate, seed, build) and added to the
  CI scaffold matrix.
- `dashild make:action <Model> <action>` appends a typed handler stub without
  touching the write-once resource.
- Scalar lists (`String[]`, `Int[]`...) are supported as JSON arrays in tables
  and forms.
- `format: "currency"` with an ISO code renders Decimal money correctly.
- `theme.defaultMode` accepts `system` and follows `prefers-color-scheme`.
- Save and delete show success toasts after the server redirect.
- `pnpm release:bump <version>` keeps package versions and `dashildPackages` in
  sync.

## 0.1.0-alpha.6 — 2026-11-26

- `@dashild/core`: `CurrentUser` acepta `organizationId` y `roles`; las
  políticas los usan cuando no hay `organizationOf`/`rolesOf`. Nuevo `hasRole`.
- `@dashild/cli`: `eject` implementado. `init --auth better-auth` añade rate
  limiting, cierre de signup con `ALLOW_SIGNUP`, verificación por entorno y
  reset de contraseña (`/forgot-password`, `/reset-password`) con un stub de
  email.
- `create-dashild` genera las nuevas páginas de auth y publica el stack
  `0.1.0-alpha.6`.
- CI: scaffold smoke con npm/pnpm y SQLite/PostgreSQL hasta `next build`;
  `release:verify` comprueba los tarballs publicados.
- READMEs y guía de instalación actualizados en español.


## 0.1.0-alpha.5 — 2026-11-25

- `create-dashild` instala dependencias con el Node que ejecuta el CLI y con
  `npm_config_target`, para que `better-sqlite3` reciba el binario correcto
  también con pnpm (que no incluye `node-gyp`). Las apps generadas siguen
  fijando el stack `0.1.0-alpha.4`.
- Usa una pila de fuentes del sistema en `--font-sans`; la variable
  autoreferenciada dejaba la app en Times New Roman.
- `next.config.ts` incluye `allowedDevOrigins` para que `127.0.0.1` también
  hidrate en desarrollo.
- `create-dashild` solo anuncia los pasos que realmente ejecuta.

## 0.1.0-alpha.4 — 2026-11-25

- Reemplaza a `0.1.0-alpha.3`: su publicación quedó incompleta (falta el
  tarball de `@dashild/core`).
- Nuevo `create-dashild` (`npm create dashild`): scaffold interactivo o por
  flags sobre `create-next-app`, starters `basic`/`demo`, Better Auth y
  PostgreSQL, MySQL o SQLite, con migración y seed opcionales.
- `@dashild/cli` expone `./init` y `./register` para planificar el scaffold
  antes de `prisma generate`.
- El registro de recursos conserva la indentación y ya no deja huecos en
  `resources`.
- `make:resource` registra el recurso en `panel.ts` y una política fail-closed
  en `policies.ts`; `--no-register` lo desactiva.
- `doctor` comprueba la entrada del modelo en `policies.ts`, los handlers de
  acciones y los predicados `requires`.
- `withDashildScope` aplica el ámbito a consultas directas de Prisma; el runtime
  usa el cliente extendido y expone `runtime.client(user)`.
- `registerCell`/`registerField` con `RegistryProvider`: celdas y campos propios
  en cliente, referenciados desde el recurso con `cell` y `component`.
- `ui:add` copia plantillas de celda/campo.
- Tabla con TanStack Table (paginación, ordenación y filtros siguen en servidor).
- Escritura de `Bytes` mediante base64 y selector de archivo.
- Relation manager o2m/m2m en el detalle: crear/editar/eliminar,
  asociar/desasociar (solo si la FK es opcional) y attach/detach.

## 0.1.0-alpha.2 — 2026-11-25

- `dashild init --auth better-auth` genera login, signup, API handler, sesión y adaptador del panel.
- Añade los modelos de Better Auth al schema si no existen y avisa si ya hay autenticación.
- Añade `better-auth` a `package.json` y las claves de entorno a `.env.example`.
- Si el schema ya tiene `User`/`Session`/`Account`/`Verification`, no lo modifica.

## 0.1.0-alpha.1 — 2026-11-25

- El generador de Prisma informa de su versión real (`pkg.version`) en lugar de `0.0.0`.

## 0.1.0-alpha.0 — 2026-11-25

Primera alpha pública.

- `@dashild/core`: declaraciones, mapeo Prisma, políticas y runtime de datos en `./server`.
- `@dashild/admin`: shell, tabla, formulario, detalles, acciones, iconos y primitivas shadcn.
- `@dashild/prisma`: generador `dashild-prisma-generator`.
- `@dashild/cli`: `init`, `make:resource` y `doctor`.
- Aislamiento por ámbito y permisos con fallo cerrado.
- Instalación desde tarballs verificada en `examples/existing-next-app`.

Limitaciones conocidas:

- `create-dashild` no está publicado.
- `make:resource` no registra el recurso en `panel.ts` ni en `policies.ts`.
- El ámbito se aplica en el runtime, no todavía en una extensión `$extends` de Prisma.

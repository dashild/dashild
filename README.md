<p align="center">
  <img src="docs/public/og.png" alt="Dashild — The application admin layer for Next.js" width="100%">
</p>

# Dashild

**The application admin layer for Next.js.**

> Build products, not dashboards.

An admin resource costs one file:

```bash
pnpm dashild make:resource User
```

```text
src/dashild/resources/user.ts
```

That file describes the table, form, filters, and actions. There are no pages to
generate and no files to keep in sync. Security (authorization and data
isolation) does not live there: the server enforces it.

**Status: pre-stable release candidate.** Dashild is not stable yet; public
APIs are frozen for the `rc` phase, with only blocking fixes before `0.1.0`.
`0.1.0-rc.3` is published in the `rc` channel; `0.1.0-beta.1` remains in the
`beta` channel and `0.1.0-alpha.29` in the `alpha` channel. The stable `0.1.0`
is not published and requires express approval.

> [!WARNING]
> **`0.1.0-alpha.28` has known defects.** Projects generated with
> `create-dashild@0.1.0-alpha.28` fail to compile because of a type regression
> in `AdminPage`/`WidgetPreferencesAdapter`, and `create-dashild` includes a
> vulnerable `tar` dependency. New installs with `alpha.28` are not recommended.
> The corrective `0.1.0-alpha.29` is published in the npm `alpha` channel and
> passed CI and the clean npm install smoke test. The `latest` dist-tag still
> points to `0.1.0-alpha.28` temporarily; install `0.1.0-alpha.29` explicitly
> (`@alpha` resolves to it) until `latest` is updated. Do not use `alpha.28` in
> production.

> [!NOTE]
> **`0.1.0-rc.3` is published in the `rc` channel.** It is the release
> candidate with frozen public contracts: no new features and no incompatible
> changes since `0.1.0-rc.2`, only the native form hydration safety fix (gate,
> `method="post"` and generated auth form templates) and its tests/tooling.
> Use `@rc` or pin `0.1.0-rc.3` for a reproducible install; `@beta` still
> resolves to `0.1.0-beta.1`, `@alpha` to `0.1.0-alpha.29`, and `latest`
> remains temporarily on `0.1.0-alpha.28`. The stable `0.1.0` is not published
> and is pending express approval.

## Create an app

> `latest` still resolves to `0.1.0-alpha.28`; use an explicit prerelease
> channel while Dashild is pre-stable. `0.1.0-rc.3` is a release candidate
> published in the `rc` channel; `@beta` still resolves to `0.1.0-beta.1` and
> `@alpha` to `0.1.0-alpha.29`:

```bash
# current release candidate (0.1.0-rc.3)
pnpm create dashild@rc my-app

# previous prerelease channels (0.1.0-beta.1 / 0.1.0-alpha.29)
pnpm create dashild@beta my-app
pnpm create dashild@alpha my-app
```

It asks for the starter (`basic` or `demo`), authentication, database, and
whether to migrate and seed. For CI it accepts flags and `--yes`:

```bash
npx create-dashild@rc my-app \
  --template demo \
  --database postgresql \
  --database-url "$DATABASE_URL" \
  --pm pnpm \
  --yes
```

Replace `@rc` with `@beta` for `0.1.0-beta.1`, with `@alpha` for
`0.1.0-alpha.29`, or pin the exact version `0.1.0-rc.3` for a reproducible
install.

Add `--dry-run` to print the plan without writing anything, and
`--list-templates` to list the bundled starters. The full documentation is on
the docs site and in [`docs`](docs).

## Documentation

The site lives in `docs` (Astro + Starlight):

- **English (primary)**: <https://dashild.vercel.app>
- **Spanish (mirror)**: <https://dashild.vercel.app/es>

```bash
pnpm docs:dev      # local server
pnpm docs:build    # static build in docs/dist
```

It is ready for Vercel (Root Directory: `docs`). Without a custom domain it
uses the `*.vercel.app` subdomain; when you have one, set `SITE_URL` in Vercel for
canonical URLs, hreflang, and the sitemap.

Content lives in `docs/src/content/docs` (English) and
`docs/src/content/docs/es` (Spanish).

## Manual installation

Manual installs use a prerelease tag while Dashild is pre-stable (`rc` for the
`0.1.0-rc.3` release candidate; `beta` still resolves to `0.1.0-beta.1` and
`alpha` to `0.1.0-alpha.29`); `latest` is reserved for stable releases (apart
from the temporary `0.1.0-alpha.28` exception above).

> **Do not start a new install on `0.1.0-alpha.28`.** The `@alpha` tag resolves
> to the corrective `0.1.0-alpha.29`; pin the exact version `0.1.0-alpha.29` if
> you want a reproducible install.

```bash
pnpm add @dashild/core@rc @dashild/admin@rc @dashild/prisma@rc
pnpm add -D @dashild/cli@rc
```

Pin `0.1.0-rc.3` for a reproducible install, or use `@beta` for
`0.1.0-beta.1` and `@alpha` for `0.1.0-alpha.29`.

Then:

```bash
pnpm dashild init --auth better-auth
pnpm dashild make:resource User
```

If the app already has its own auth, use `dashild init --auth none` and connect
the adapter in `src/dashild/panel.ts`.

## What it includes

- **Resources as data**: columns, form, search, filters, and actions in one file.
- **Dashboard widgets**: stats, charts and tables, one file per widget, with
  scoped data and `make:widget`.
- **Custom pages**: `definePage` + `panel.pages` render authorized server
  pages (calendars, settings singletons) inside the native shell, with their
  own Server Actions and navigation groups.
- **Mobile card layouts**: `table.mobileCards` shows touch-friendly cards on
  phones while keeping the sortable table on desktop.
- **Cloudflare Workers / OpenNext**: generate a PostgreSQL app with
  `--deployment cloudflare-opennext`, request-scoped Prisma/Better Auth, a
  single `prisma-client-js` + Dashild schema, and a workerd smoke test.
- **Relations**: o2m/m2m managers in the detail page (create, edit, delete,
  associate/detach, and attach/detach).
- **TanStack table**: server-side pagination, sorting, and filters.
- **Custom cells and fields**: `registerCell`/`registerField` and
  `dashild ui:add` to copy templates into the project.
- **Bytes**: base64 writes with a file picker.
- **Server policies**: `scope` (isolation), per-action `can`, roles with
  `hasRole`, and the active organization.
- **Better Auth**: login and signup, rate limiting, public signup gate, email
  verification, and password reset (with your email provider).
- **CLI**: `init`, `make:resource`, `make:widget`, `doctor`, `ui:add`, and
  `eject`.
- **Databases**: PostgreSQL, MySQL/MariaDB, and SQLite for development.

## Database

Dashild does not start the database in Docker: point `DATABASE_URL` at a
PostgreSQL, MySQL, or SQLite database that already exists (Neon, Supabase,
PlanetScale, Turso, or a local file). If you use a pooler, add `DIRECT_URL` for
migrations.

SQLite writes to `prisma/dev.db` by default. The scaffolder installs the native
binding with the Node that runs the app so it also works with pnpm.

## Structure

```text
packages/
  core/            declarations + isomorphic logic (+ ./server subpath)
  admin/           client runtime: shell, table, form, and shadcn primitives
  prisma/          official Prisma generator (metadata)
  cli/             `dashild` binary + copy-in templates
  create-dashild/  `pnpm create dashild`: interactive or flag-driven scaffolder

apps/
  playground/      development and demo app; not published to npm

examples/
  existing-next-app/   OUTSIDE the workspace: real install from tarballs

docs/              documentation site (Astro + Starlight), en/es
```

## Requirements

- Node.js >= 22 (Node 20 is out of support and Prisma 7 rejects it).
- pnpm, npm, yarn, or bun for the project.
- PostgreSQL, MySQL/MariaDB, or SQLite.

## Development

```bash
pnpm install
pnpm build             # build packages in topological order
pnpm dev               # tsc --watch in every package
pnpm typecheck
pnpm test              # mapping, policies, actions, and CLI
pnpm docs:dev          # local docs site
pnpm docs:build        # static docs build
pnpm pack:all          # tarballs in artifacts/
pnpm smoke:scaffold -- --pm pnpm --database sqlite
pnpm release:verify    # check that the published tarballs exist
```

Packages publish ESM compiled with `tsc` (`module: NodeNext`). Relative imports
include the `.js` extension, including in source.

## Repository rules

- `packages/*` and `apps/*` live in the workspace. `examples/*` do not.
- A package must be justified by a technical or distribution reason, not
  aesthetics. Today there are five.
- `internal/` is gitignored: planning is not published.
- The `@dashild/*` stack shares a version; `create-dashild` may move ahead to
  ship a scaffolder fix without republishing the rest.
- Publication channels and release rules follow `DEVELOPMENT_RULES.md` and
  `internal/Releasing.md`: prereleases use the `alpha`, `beta` or `rc` channel;
  `latest` is reserved for stable releases and currently points to
  `0.1.0-alpha.28` only as an authorized temporary exception.
- Agent and contributor rules: `AGENTS.md` and `DEVELOPMENT_RULES.md`.

## Troubleshooting

- **`127.0.0.1` does not hydrate in development**: Next 16 only allows
  `localhost` by default. The scaffold adds `allowedDevOrigins` for both; add any
  other domain to `next.config.ts`.
- **`better-sqlite3` with the wrong ABI**: reinstall with the Node that runs the
  app (`node -v`) and `npm_config_target` set to that version. The scaffolder
  already does this.
- **`BETTER_AUTH_URL`**: it must match the real origin (`http://localhost:3000`
  by default) or sign-in fails with an origin error.

## License

MIT. See [`LICENSE`](LICENSE).

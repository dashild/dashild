# @dashild/docs

Dashild documentation site built with Astro + Starlight.

- English at `/` (primary language).
- Spanish at `/es` (translated mirror).
- Content: `src/content/docs` for English and `src/content/docs/es` for Spanish.
- Pagefind search, light/dark mode, and a language picker included.

```bash
pnpm docs:dev      # from the monorepo root
pnpm docs:build
pnpm docs:preview
```

The deployment is static: `docs/dist`. Production:
<https://dashild.vercel.app> (English) and <https://dashild.vercel.app/es>
(Spanish). When a custom domain exists, set `SITE_URL` in Vercel.

## Versions

The docs use Astro 7.5.4 and Starlight 0.43.4. Astro 7 uses Vite 8 and Rolldown,
whose x64 binary requires AVX2; a machine without AVX2 fails with SIGILL, so the
authoritative build runs in CI/Vercel (GitHub-hosted runners and Vercel have
AVX2). On such a local machine only `DOCS_PAGEFIND=false pnpm docs:build` can be
attempted for pre-Astro-7 checks; the Astro 7 build itself must be verified in
CI/Vercel.

Root `pnpm-workspace.yaml` pins `css-select@7.0.0`, `css-what@8.1.0` and
`domutils@4.1.2` for the `svgo` chain; this clears the remaining advisories of
the Astro 7 dependency graph (verified by `pnpm audit --prod`).

Search uses Pagefind. Its indexing binary is native and requires AVX2; CI/Vercel
generate `dist/pagefind`. To build locally without search and avoid the native
hook cutting off the sitemap:

```bash
DOCS_PAGEFIND=false pnpm docs:build
```

## Deploy on Vercel

1. Import the repository in Vercel and set **Root Directory** to `docs`.
2. Framework: **Astro**. Build: `pnpm build`; Output: `dist`.
3. Without a custom domain, Vercel assigns `<project>.vercel.app`. The site uses
   `VERCEL_PROJECT_PRODUCTION_URL` for canonical URLs, hreflang, and the sitemap.
4. When you have a domain, set `SITE_URL=https://docs.yourdomain.com` in the
   Vercel environment variables.

You can also deploy from the CLI. The Vercel project is linked from the
repository root (its **Root Directory** is `docs`), so run it from there:

```bash
vercel link   # once per clone
vercel --prod
```

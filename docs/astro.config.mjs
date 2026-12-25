// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import starlight from "@astrojs/starlight";

// SITE_URL wins (custom domain). On Vercel, use the production domain so
// canonical URLs, hreflang and the sitemap point at the deployed site.
const site = (
  process.env.SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://dashild.vercel.app")
).replace(/\/$/, "");

export default defineConfig({
  site,
  integrations: [
    starlight({
      title: "Dashild",
      description: "The application admin layer for Next.js.",
      logo: {
        light: "./src/assets/logo-light.svg",
        dark: "./src/assets/logo-dark.svg",
        alt: "Dashild",
      },
      customCss: ["./src/styles/docs-theme.css"],
      head: [
        {
          tag: "meta",
          attrs: { property: "og:image", content: `${site}/og.png` },
        },
        {
          tag: "meta",
          attrs: { property: "og:image:type", content: "image/png" },
        },
        {
          tag: "meta",
          attrs: { property: "og:image:width", content: "1200" },
        },
        {
          tag: "meta",
          attrs: { property: "og:image:height", content: "630" },
        },
        {
          tag: "meta",
          attrs: {
            property: "og:image:alt",
            content: "Dashild — the application admin layer for Next.js and Prisma",
          },
        },
        {
          tag: "meta",
          attrs: { name: "twitter:image", content: `${site}/og.png` },
        },
        {
          tag: "meta",
          attrs: {
            name: "twitter:image:alt",
            content: "Dashild — the application admin layer for Next.js and Prisma",
          },
        },
      ],
      expressiveCode: {
        // Editor colors; Starlight keeps them in sync with the site theme.
        themes: ["github-dark", "github-light"],
        useStarlightUiThemeColors: true,
      },
      defaultLocale: "root",
      locales: {
        root: { label: "English", lang: "en" },
        es: { label: "Español", lang: "es" },
      },
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/dashild/dashild",
        },
      ],
      editLink: {
        baseUrl:
          "https://github.com/dashild/dashild/edit/main/docs/",
      },
      lastUpdated: true,
      // Pagefind is native and needs AVX2. On older CPUs:
      // DOCS_PAGEFIND=false pnpm docs:build
      pagefind: process.env.DOCS_PAGEFIND !== "false",
      sidebar: [
        {
          label: "Getting started",
          translations: { es: "Empezar" },
          items: [
            {
              label: "Installation",
              translations: { es: "Instalación" },
              slug: "getting-started/installation",
            },
            {
              label: "Upgrading",
              translations: { es: "Actualizar" },
              slug: "getting-started/upgrading",
            },
            {
              label: "AI assistant",
              translations: { es: "Asistente IA" },
              slug: "getting-started/ai",
            },
          ],
        },
        {
          label: "Guides",
          translations: { es: "Guías" },
          items: [
            {
              label: "Resources",
              translations: { es: "Recursos" },
              slug: "guides/resources",
            },
            {
              label: "Dashboard widgets",
              translations: { es: "Widgets del dashboard" },
              slug: "guides/widgets",
            },
            {
              label: "Policies and security",
              translations: { es: "Políticas y seguridad" },
              slug: "guides/policies",
            },
            {
              label: "Authentication",
              translations: { es: "Autenticación" },
              slug: "guides/authentication",
            },
            {
              label: "Multi-tenancy",
              translations: { es: "Multi-tenencia" },
              slug: "guides/multi-tenancy",
            },
            {
              label: "Relation editor",
              translations: { es: "Editor de relaciones" },
              slug: "guides/relation-editor",
            },
            {
              label: "Import and export",
              translations: { es: "Importar y exportar" },
              slug: "guides/import-export",
            },
            {
              label: "Stripe",
              translations: { es: "Stripe" },
              slug: "guides/stripe",
            },
            {
              label: "Custom pages",
              translations: { es: "Páginas personalizadas" },
              slug: "guides/custom-pages",
            },
            {
              label: "Calendar recipe",
              translations: { es: "Receta de calendario" },
              slug: "guides/calendar",
            },
            {
              label: "Customization",
              translations: { es: "Personalización" },
              slug: "guides/customization",
            },
            {
              label: "Cloudflare Workers",
              translations: { es: "Cloudflare Workers" },
              slug: "guides/cloudflare-opennext",
            },
          ],
        },
        {
          label: "Examples",
          translations: { es: "Ejemplos" },
          items: [
            {
              label: "Overview",
              translations: { es: "Resumen" },
              slug: "examples",
            },
            {
              label: "Vet clinic",
              translations: { es: "Clínica veterinaria" },
              slug: "examples/vet-clinic",
            },
            {
              label: "Shop",
              translations: { es: "Tienda" },
              slug: "examples/shop",
            },
            {
              label: "Blog",
              translations: { es: "Blog" },
              slug: "examples/blog",
            },
          ],
        },
        {
          label: "Reference",
          translations: { es: "Referencia" },
          items: [
            {
              label: "CLI",
              translations: { es: "CLI" },
              slug: "reference/cli",
            },
            {
              label: "Templates",
              translations: { es: "Plantillas" },
              slug: "reference/templates",
            },
            {
              label: "Server API",
              translations: { es: "API del servidor" },
              slug: "reference/server-api",
            },
          ],
        },
        {
          label: "Troubleshooting",
          translations: { es: "Solución de problemas" },
          slug: "troubleshooting",
        },
      ],
    }),
    sitemap(),
  ],
});

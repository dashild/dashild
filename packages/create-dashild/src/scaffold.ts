import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";

import type {
  AuthProvider,
  CreateOptions,
  DatabaseProvider,
  DeploymentTarget,
  Locale,
  PackageManager,
} from "./types.js";

const PRISMA_VERSION = "7.10.1";
const BETTER_AUTH_VERSION = "^1.7.27";
const SHADCN_VERSION = "^4.24.1";

/**
 * Prisma 7.10.1 pins these transitive versions, which carry high-severity
 * advisories (ReDoS in effect, SQL injection in mysql2 under
 * NO_BACKSLASH_ESCAPES). No patched Prisma 7.x release exists yet; forcing
 * the patched, API-compatible transitive versions keeps generated apps clean
 * without moving off Prisma 7.
 */
const PRISMA_TRANSITIVE_OVERRIDES: Record<string, string> = {
  effect: "^3.22.6",
  mysql2: "^3.27.0",
};

function readPackage(): {
  version?: string;
  dashildPackages?: string;
} {
  for (const candidate of ["../package.json", "../../package.json"]) {
    try {
      const parsed = JSON.parse(
        readFileSync(new URL(candidate, import.meta.url), "utf8"),
      ) as { version?: string; dashildPackages?: string };
      if (parsed.version) return parsed;
    } catch {
      // Try the next location (source tree vs dist-test).
    }
  }
  return {};
}

const packageInfo = readPackage();

/** This CLI's own version, shown by `--version`. */
export const CREATE_VERSION = packageInfo.version ?? "0.0.0";

/**
 * Version of the `@dashild/*` packages generated apps install.
 *
 * It is separate from the CLI version so a scaffolder fix can ship without
 * republishing the whole stack.
 */
export const DASHILD_VERSION =
  packageInfo.dashildPackages ?? CREATE_VERSION;

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function datasource(provider: DatabaseProvider): string {
  // Prisma 7 reads the connection URL from prisma.config.ts, not the schema.
  return ["datasource db {", `  provider = "${provider}"`, "}"].join("\n");
}

function prismaConfig(): string {
  return `import "dotenv/config";

import { defineConfig, env } from "prisma/config";

/**
 * Prisma 7 CLI configuration.
 *
 * Migrations use DIRECT_URL when it is set (a non-pooled URL), otherwise
 * DATABASE_URL. The app always reads DATABASE_URL through its driver adapter.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: process.env.DIRECT_URL || env("DATABASE_URL"),
  },
});
`;
}

function baseSchema(
  provider: DatabaseProvider,
  deployment: DeploymentTarget = "node",
): string {
  const client =
    deployment === "cloudflare-opennext"
      ? `generator client {
  provider = "prisma-client-js"
}`
      : `generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}`;

  return `${datasource(provider)}

${client}

generator dashild {
  provider = "dashild-prisma-generator"
  output   = "../src/generated/dashild"
}
`;
}

function prismaClient(
  provider: DatabaseProvider,
  deployment: DeploymentTarget = "node",
): string {
  if (deployment === "cloudflare-opennext") {
    return `/**
 * Request-scoped Prisma client for Cloudflare Workers (OpenNext).
 *
 * A global client would reuse a connection pool across requests, which
 * Workers forbid. \`cache\` keeps one client for the current request in
 * Server Components and Server Actions; \`createPrismaClient\` is exported
 * for scripts and standalone server code.
 */
import { cache } from "react";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

export function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Missing DATABASE_URL in the environment.");
  }

  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, maxUses: 1 }),
  });
}

export const getPrisma = cache(createPrismaClient);

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, property) {
    const client = getPrisma();
    const value = Reflect.get(client, property);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
`;
  }

  const header = `/**
 * Prisma client for the app.
 *
 * Prisma 7 uses driver adapters: there is no native engine.
 */
`;

  if (provider === "postgresql") {
    return `${header}import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Missing DATABASE_URL in the environment.");
  }

  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
}

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
`;
  }

  if (provider === "mysql") {
    return `${header}import { PrismaMariaDb } from "@prisma/adapter-mariadb";

import { PrismaClient } from "../generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Missing DATABASE_URL in the environment.");
  }

  return new PrismaClient({
    adapter: new PrismaMariaDb(connectionString),
  });
}

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
`;
  }

  return `${header}import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

import { PrismaClient } from "../generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Missing DATABASE_URL in the environment.");
  }

  // prisma.config.ts lives at the project root, so the CLI and this adapter
  // both resolve a relative file: URL from the working directory.
  return new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url: connectionString }),
  });
}

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
`;
}

function globalsCss(): string {
  return `@import "tailwindcss";
@import "tw-animate-css";
@import "shadcn/tailwind.css";

/* The shell lives in @dashild/admin; Tailwind must scan its build. */
@source "../../node_modules/@dashild/admin/dist";

@custom-variant dark (&:is(.dark *));

@theme inline {
  --font-heading: var(--font-sans);
  --font-sans: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
  --color-sidebar-ring: var(--sidebar-ring);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
  --color-sidebar-primary: var(--sidebar-primary);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar: var(--sidebar);
  --color-chart-5: var(--chart-5);
  --color-chart-4: var(--chart-4);
  --color-chart-3: var(--chart-3);
  --color-chart-2: var(--chart-2);
  --color-chart-1: var(--chart-1);
  --color-ring: var(--ring);
  --color-input: var(--input);
  --color-border: var(--border);
  --color-destructive: var(--destructive);
  --color-accent-foreground: var(--accent-foreground);
  --color-accent: var(--accent);
  --color-muted-foreground: var(--muted-foreground);
  --color-muted: var(--muted);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-secondary: var(--secondary);
  --color-primary-foreground: var(--primary-foreground);
  --color-primary: var(--primary);
  --color-popover-foreground: var(--popover-foreground);
  --color-popover: var(--popover);
  --color-card-foreground: var(--card-foreground);
  --color-card: var(--card);
  --color-foreground: var(--foreground);
  --color-background: var(--background);
  --radius-sm: calc(var(--radius) * 0.6);
  --radius-md: calc(var(--radius) * 0.8);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) * 1.4);
  --radius-2xl: calc(var(--radius) * 1.8);
  --radius-3xl: calc(var(--radius) * 2.2);
  --radius-4xl: calc(var(--radius) * 2.6);
}

:root {
  --background: oklch(1 0 0);
  --foreground: oklch(0.145 0 0);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.145 0 0);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.145 0 0);
  --primary: oklch(0.205 0 0);
  --primary-foreground: oklch(0.985 0 0);
  --secondary: oklch(0.97 0 0);
  --secondary-foreground: oklch(0.205 0 0);
  --muted: oklch(0.97 0 0);
  --muted-foreground: oklch(0.556 0 0);
  --accent: oklch(0.97 0 0);
  --accent-foreground: oklch(0.205 0 0);
  --destructive: oklch(0.577 0.245 27.325);
  --border: oklch(0.62 0 0);
  --input: oklch(0.62 0 0);
  --ring: oklch(0.556 0 0);
  --chart-1: oklch(0.546 0.245 262.881);
  --chart-2: oklch(0.596 0.145 163.225);
  --chart-3: oklch(0.646 0.222 41.116);
  --chart-4: oklch(0.541 0.281 293.009);
  --chart-5: oklch(0.586 0.253 17.585);
  --radius: 0.625rem;
  --sidebar: oklch(0.985 0 0);
  --sidebar-foreground: oklch(0.145 0 0);
  --sidebar-primary: oklch(0.205 0 0);
  --sidebar-primary-foreground: oklch(0.985 0 0);
  --sidebar-accent: oklch(0.97 0 0);
  --sidebar-accent-foreground: oklch(0.205 0 0);
  --sidebar-border: oklch(0.62 0 0);
  --sidebar-ring: oklch(0.556 0 0);
}

.dark {
  --background: oklch(0.145 0 0);
  --foreground: oklch(0.985 0 0);
  --card: oklch(0.205 0 0);
  --card-foreground: oklch(0.985 0 0);
  --popover: oklch(0.205 0 0);
  --popover-foreground: oklch(0.985 0 0);
  --primary: oklch(0.922 0 0);
  --primary-foreground: oklch(0.205 0 0);
  --secondary: oklch(0.269 0 0);
  --secondary-foreground: oklch(0.985 0 0);
  --muted: oklch(0.269 0 0);
  --muted-foreground: oklch(0.708 0 0);
  --accent: oklch(0.269 0 0);
  --accent-foreground: oklch(0.985 0 0);
  --destructive: oklch(0.704 0.191 22.216);
  --border: oklch(1 0 0 / 40%);
  --input: oklch(1 0 0 / 45%);
  --ring: oklch(0.556 0 0);
  --chart-1: oklch(0.707 0.165 254.624);
  --chart-2: oklch(0.765 0.177 163.223);
  --chart-3: oklch(0.828 0.189 84.429);
  --chart-4: oklch(0.702 0.183 293.541);
  --chart-5: oklch(0.712 0.194 13.428);
  --sidebar: oklch(0.205 0 0);
  --sidebar-foreground: oklch(0.985 0 0);
  --sidebar-primary: oklch(0.488 0.243 264.376);
  --sidebar-primary-foreground: oklch(0.985 0 0);
  --sidebar-accent: oklch(0.269 0 0);
  --sidebar-accent-foreground: oklch(0.985 0 0);
  --sidebar-border: oklch(1 0 0 / 40%);
  --sidebar-ring: oklch(0.556 0 0);
}

@layer base {
  * {
    @apply border-border outline-ring;
  }
  body {
    @apply bg-background text-foreground;
  }
  html {
    @apply font-sans;
  }
}
`;
}

function nextConfig(
  provider: DatabaseProvider,
  deployment: DeploymentTarget = "node",
): string {
  const external = ["@prisma/client"];
  if (provider === "postgresql") external.push("pg");
  if (provider === "mysql") external.push("mariadb");
  if (provider === "sqlite") external.push("better-sqlite3");
  const openNextImport =
    deployment === "cloudflare-opennext"
      ? '\nimport { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";\n'
      : "";
  const openNextInit =
    deployment === "cloudflare-opennext"
      ? `
// Expose Cloudflare bindings during \`next dev\`.
initOpenNextCloudflareForDev();
`
      : "";

  return `import type { NextConfig } from "next";${openNextImport}

const nextConfig: NextConfig = {
  serverExternalPackages: ${JSON.stringify(external)},
  // Next 16 only allows localhost for dev assets and HMR; opening 127.0.0.1
  // otherwise leaves the page without hydration.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // create-next-app wires Tailwind v4 through this Turbopack loader. Keep it:
  // without it @theme and package CSS imports fail to resolve.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
${openNextInit}`;
}

function openNextScript(): string {
  return `#!/usr/bin/env node
/**
 * Runs the OpenNext CLI without letting Next copy local .env files into the
 * Worker bundle. Local preview reads runtime values from .dev.vars; production
 * reads secrets from the Cloudflare dashboard / Wrangler secrets.
 */
import { spawnSync } from "node:child_process";
import { existsSync, renameSync } from "node:fs";
import { delimiter, join } from "node:path";

const envFiles = [
  ".env",
  ".env.local",
  ".env.production",
  ".env.production.local",
];
const moved = [];
for (const name of envFiles) {
  const from = join(process.cwd(), name);
  if (existsSync(from)) {
    const to = \`\${from}.opennext-hidden\`;
    renameSync(from, to);
    moved.push([from, to]);
  }
}

let status = 1;
try {
  const binDir = join(process.cwd(), "node_modules", ".bin");
  const command =
    process.platform === "win32"
      ? join(binDir, "opennextjs-cloudflare.cmd")
      : join(binDir, "opennextjs-cloudflare");
  const result = spawnSync(command, process.argv.slice(2), {
    stdio: "inherit",
    env: {
      ...process.env,
      PATH: \`\${binDir}\${delimiter}\${process.env.PATH ?? ""}\`,
    },
  });
  if (result.error) throw result.error;
  status = result.status ?? 1;
} finally {
  for (const [from, to] of moved) renameSync(to, from);
}

process.exit(status);
`;
}

function openNextConfig(): string {
  return `import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig({
  // Local preview and production use the default worker cache.
});
`;
}

function wranglerConfig(name: string): string {
  const worker = name.toLowerCase().replace(/[^a-z0-9-]/g, "-");
  return `{
  "$schema": "node_modules/wrangler/config-schema.json",
  "main": ".open-next/worker.js",
  "name": ${JSON.stringify(worker)},
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat", "global_fetch_strictly_public"],
  "assets": {
    "directory": ".open-next/assets",
    "binding": "ASSETS"
  },
  "services": [
    {
      "binding": "WORKER_SELF_REFERENCE",
      "service": ${JSON.stringify(worker)}
    }
  ],
  "images": {
    "binding": "IMAGES"
  }
}
`;
}

function layoutFile(locale: Locale): string {
  const lang = locale === "es" ? "es" : "en";
  return `import type { Metadata } from "next";
import { DEFAULT_THEME_MODE, ThemeScript } from "@dashild/admin";
import "./globals.css";

export const metadata: Metadata = {
  title: "Dashild Admin",
  description: "Dashild administration panel",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang=${JSON.stringify(lang)} suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <ThemeScript defaultMode={DEFAULT_THEME_MODE} />
      </head>
      <body>{children}</body>
    </html>
  );
}
`;
}

function homePage(panelPath: string): string {
  return `import { redirect } from "next/navigation";

export default function Home() {
  redirect(${JSON.stringify(panelPath)});
}
`;
}

function loginPlaceholder(): string {
  return `export default function LoginPage() {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <div className="max-w-md space-y-3 text-center">
        <h1 className="text-xl font-semibold">Connect your auth</h1>
        <p className="text-sm text-muted-foreground">
          Dashild redirects here when there is no session. Implement
          <code> getCurrentUser </code>
          in <code>src/dashild/panel.ts</code> and replace this page with your
          login form.
        </p>
      </div>
    </main>
  );
}
`;
}

function envFile(options: {
  databaseUrl: string;
  directUrl?: string;
  auth: AuthProvider;
  secret: string;
  publicSignup?: boolean;
  requireVerification?: boolean;
  staffEmails?: string;
}): string {
  const lines = [
    "# Copy .env.example to .env and fill the values. .env is gitignored.",
    "",
    "# Database",
    `DATABASE_URL=${JSON.stringify(options.databaseUrl)}`,
  ];
  if (options.directUrl) {
    lines.push(`DIRECT_URL=${JSON.stringify(options.directUrl)}`);
  }
  if (options.auth === "better-auth") {
    lines.push(
      "",
      "# Better Auth. Generate the secret with: openssl rand -base64 32",
      `BETTER_AUTH_SECRET=${JSON.stringify(options.secret)}`,
      'BETTER_AUTH_URL="http://localhost:3000"',
      `ALLOW_SIGNUP="${options.publicSignup === false ? "false" : "true"}"`,
      `REQUIRE_EMAIL_VERIFICATION="${
        options.requireVerification ? "true" : "false"
      }"`,
    );
    if (options.staffEmails) {
      lines.push(
        "# Staff allowlist for the shop starter; update it when you add staff.",
        `DASHILD_STAFF_EMAILS=${JSON.stringify(options.staffEmails)}`,
      );
    }
  }
  return `${lines.join("\n")}\n`;
}

function envExample(options: {
  databaseUrl: string;
  directUrl?: string;
  auth: AuthProvider;
  publicSignup?: boolean;
  requireVerification?: boolean;
  staffEmails?: string;
}): string {
  const lines = [
    "# Copy this file to .env and fill the values. .env is gitignored.",
    "",
    "# Database -------------------------------------------------------------",
    "# Dashild does not start a database. Point this at a running instance:",
    "#   postgresql://user:password@host:5432/database",
    "#   mysql://user:password@host:3306/database",
    "#   file:./prisma/dev.db",
    `DATABASE_URL=${JSON.stringify(options.databaseUrl)}`,
    "",
    "# Optional: non-pooled URL for migrations when DATABASE_URL goes through a",
    "# pooler (Neon, Supabase, PlanetScale...). Uncomment and fill it if needed.",
    options.directUrl
      ? `DIRECT_URL=${JSON.stringify(options.directUrl)}`
      : '# DIRECT_URL=""',
  ];

  if (options.auth === "better-auth") {
    lines.push(
      "",
      "# Better Auth ----------------------------------------------------------",
      "# Generate with: openssl rand -base64 32",
      'BETTER_AUTH_SECRET=""',
      "# Public origin of the app; it must match the browser URL.",
      'BETTER_AUTH_URL="http://localhost:3000"',
      "# Set to false to close public sign-up; create users from your own flow.",
      `ALLOW_SIGNUP="${options.publicSignup === false ? "false" : "true"}"`,
      "# Set to true to require the verification link before signing in.",
      `REQUIRE_EMAIL_VERIFICATION="${
        options.requireVerification ? "true" : "false"
      }"`,
      ...(options.staffEmails
        ? [
            "# Staff allowlist for the shop starter; update it when you add staff.",
            `DASHILD_STAFF_EMAILS=${JSON.stringify(options.staffEmails)}`,
          ]
        : []),
      "",
      "# Email (optional) -----------------------------------------------------",
      "# Password reset and email verification use sendEmail in src/lib/email.ts.",
      "# With RESEND_API_KEY it sends through Resend; without it, dev logs the email.",
      '# RESEND_API_KEY=""',
      '# EMAIL_FROM="Dashild <no-reply@example.com>"',
    );
  }

  return `${lines.join("\n")}\n`;
}

function appendGitignore(
  dir: string,
  deployment: DeploymentTarget = "node",
): void {
  const path = resolve(dir, ".gitignore");
  const marker = "# Dashild";
  const existing = existsSync(path) ? readFileSync(path, "utf8") : "";
  if (existing.includes(marker)) return;

  const separator = existing === "" || existing.endsWith("\n") ? "" : "\n";
  const extra =
    deployment === "cloudflare-opennext"
      ? "/.open-next/\n.dev.vars\n/cloudflare-env.d.ts\n"
      : "";
  const block = `${separator}
${marker}
!.env.example
/prisma/*.db
/prisma/*.db-journal
/src/generated/
${extra}`;
  writeFileSync(path, existing + block, "utf8");
}

export function writeScaffold(
  options: CreateOptions,
  templateName = options.template,
): string {
  const secret = randomBytes(32).toString("base64");
  const databaseUrl = options.databaseUrl;
  // The shop starter is a staff backoffice: public signup would let anyone
  // manage the catalog and orders. It is seeded with demo staff instead.
  const staffOnly = templateName === "shop";

  const deployment = options.deployment ?? "node";
  const envOptions = {
    databaseUrl,
    directUrl: options.directUrl,
    auth: options.auth,
    publicSignup: !staffOnly,
    requireVerification: staffOnly,
    staffEmails: staffOnly ? "ana@shop.test,bruno@shop.test" : undefined,
  };

  write(
    resolve(options.dir, "prisma/schema.prisma"),
    baseSchema(options.database, deployment),
  );
  write(
    resolve(options.dir, "prisma.config.ts"),
    prismaConfig(),
  );
  write(
    resolve(options.dir, "src/lib/prisma.ts"),
    prismaClient(options.database, deployment),
  );
  write(resolve(options.dir, "src/app/globals.css"), globalsCss());
  write(resolve(options.dir, "src/app/layout.tsx"), layoutFile(options.locale));
  write(
    resolve(options.dir, "next.config.ts"),
    nextConfig(options.database, deployment),
  );
  write(resolve(options.dir, "src/app/page.tsx"), homePage(options.panelPath));

  if (deployment === "cloudflare-opennext") {
    write(resolve(options.dir, "open-next.config.ts"), openNextConfig());
    write(
      resolve(options.dir, "wrangler.jsonc"),
      wranglerConfig(options.name),
    );
    write(
      resolve(options.dir, "scripts/opennext.mjs"),
      openNextScript(),
    );
    write(
      resolve(options.dir, ".dev.vars"),
      `NEXTJS_ENV=development\n${envFile({ ...envOptions, secret })}`,
    );
    write(
      resolve(options.dir, "public/_headers"),
      "/_next/static/*\n  Cache-Control: public,max-age=31536000,immutable\n",
    );
  }

  if (options.auth === "none") {
    write(
      resolve(options.dir, "src/app/login/page.tsx"),
      loginPlaceholder(),
    );
  }

  write(
    resolve(options.dir, ".env"),
    envFile({ ...envOptions, secret }),
  );
  appendGitignore(options.dir, deployment);

  write(
    resolve(options.dir, ".env.example"),
    envExample(envOptions),
  );

  if (options.packageManager === "pnpm") {
    const overrides = [
      "overrides:",
      ...(process.env.DASHILD_PACKAGES_FROM
        ? ["@dashild/core", "@dashild/admin", "@dashild/cli", "@dashild/prisma"].map(
            (name) =>
              `  ${JSON.stringify(name)}: ${JSON.stringify(
                packageSpec(name, DASHILD_VERSION),
              )}`,
          )
        : []),
      ...Object.entries(PRISMA_TRANSITIVE_OVERRIDES).map(
        ([name, version]) => `  ${JSON.stringify(name)}: ${JSON.stringify(version)}`,
      ),
    ].join("\n") + "\n";

    const openNextBuilds =
      deployment === "cloudflare-opennext" ? "  workerd: true\n" : "";
    write(
      resolve(options.dir, "pnpm-workspace.yaml"),
      `allowBuilds:
  prisma: true
  "@prisma/engines": true
  esbuild: true
  better-sqlite3: true
${openNextBuilds}${overrides}`,
    );
  }

  return secret;
}

function adapterDependencies(provider: DatabaseProvider): {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
} {
  if (provider === "postgresql") {
    return {
      dependencies: {
        "@prisma/adapter-pg": PRISMA_VERSION,
        pg: "^8.16.3",
      },
      devDependencies: {},
    };
  }

  if (provider === "mysql") {
    return {
      dependencies: {
        "@prisma/adapter-mariadb": PRISMA_VERSION,
        // The adapter pins this exact version; a newer one would be duplicated.
        mariadb: "3.5.4",
      },
      devDependencies: {},
    };
  }

  return {
    dependencies: {
      "@prisma/adapter-better-sqlite3": PRISMA_VERSION,
      "better-sqlite3": "^12.6.0",
    },
    devDependencies: { "@types/better-sqlite3": "^7.6.12" },
  };
}

/**
 * Test hook: install the workspace packages from a folder of tarballs.
 * `pnpm smoke:scaffold` uses it to exercise the real create path before the
 * version exists on npm.
 */
function packageSpec(name: string, version: string): string {
  const from = process.env.DASHILD_PACKAGES_FROM;
  if (!from) return version;
  const base = name.split("/").at(-1);
  return `file:${resolve(from, `dashild-${base}-${version}.tgz`)}`;
}

export function addDependencies(
  packageJsonPath: string,
  options: CreateOptions,
): void {
  const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8")) as {
    name?: string;
    scripts?: Record<string, string>;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    overrides?: Record<string, string>;
    resolutions?: Record<string, string>;
  };

  const adapters = adapterDependencies(options.database);
  const deployment = options.deployment ?? "node";
  const dependencies: Record<string, string> = {
    "@dashild/admin": packageSpec("@dashild/admin", DASHILD_VERSION),
    "@dashild/core": packageSpec("@dashild/core", DASHILD_VERSION),
    "@prisma/client": PRISMA_VERSION,
    shadcn: SHADCN_VERSION,
    "tw-animate-css": "^1.4.0",
    ...adapters.dependencies,
  };
  if (options.auth === "better-auth") {
    dependencies["better-auth"] = BETTER_AUTH_VERSION;
  }
  if (deployment === "cloudflare-opennext") {
    dependencies["@opennextjs/cloudflare"] = "^1.21.1";
  }

  const devDependencies: Record<string, string> = {
    "@dashild/cli": packageSpec("@dashild/cli", DASHILD_VERSION),
    "@dashild/prisma": packageSpec("@dashild/prisma", DASHILD_VERSION),
    // next.config.ts routes CSS through this loader; create-next-app already
    // adds it, and this keeps the config valid if that ever changes.
    "@tailwindcss/turbopack": "^4.3.3",
    prisma: PRISMA_VERSION,
    tsx: "^4.23.15",
    dotenv: "^18.0.10",
    ...adapters.devDependencies,
  };
  if (deployment === "cloudflare-opennext") {
    devDependencies.wrangler = "^4.175.0";
  }

  packageJson.name = options.name;
  packageJson.dependencies = {
    ...dependencies,
    ...packageJson.dependencies,
  };
  packageJson.devDependencies = {
    ...devDependencies,
    ...packageJson.devDependencies,
  };
  // pnpm reads overrides from pnpm-workspace.yaml (written by writeScaffold);
  // npm and Bun read `overrides`, Yarn reads `resolutions`.
  if (options.packageManager === "npm" || options.packageManager === "bun") {
    packageJson.overrides = {
      ...PRISMA_TRANSITIVE_OVERRIDES,
      ...packageJson.overrides,
    };
  } else if (options.packageManager === "yarn") {
    packageJson.resolutions = {
      ...PRISMA_TRANSITIVE_OVERRIDES,
      ...packageJson.resolutions,
    };
  }
  const deploymentScripts: Record<string, string> =
    deployment === "cloudflare-opennext"
      ? {
          build: "next build --webpack",
          "build:worker": "node scripts/opennext.mjs build",
          preview:
            "node scripts/opennext.mjs build && node scripts/opennext.mjs preview",
          deploy:
            "node scripts/opennext.mjs build && node scripts/opennext.mjs deploy",
          upload:
            "node scripts/opennext.mjs build && node scripts/opennext.mjs upload",
          "cf-typegen":
            "wrangler types --env-interface CloudflareEnv cloudflare-env.d.ts",
        }
      : {};
  packageJson.scripts = {
    dashild: "dashild",
    "db:generate": "prisma generate",
    "db:migrate": "prisma migrate dev",
    "db:push": "prisma db push",
    "db:studio": "prisma studio",
    ...packageJson.scripts,
    ...deploymentScripts,
    postinstall: packageJson.scripts?.postinstall ?? "prisma generate",
  };

  writeFileSync(
    packageJsonPath,
    `${JSON.stringify(packageJson, null, 2)}\n`,
    "utf8",
  );
}

export function finalizePackageJson(
  packageJsonPath: string,
  hasSeed: boolean,
): void {
  const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8")) as {
    scripts?: Record<string, string>;
  };
  packageJson.scripts = {
    ...packageJson.scripts,
  };
  if (hasSeed) {
    packageJson.scripts["db:seed"] = "tsx prisma/seed.ts";
  }
  writeFileSync(
    packageJsonPath,
    `${JSON.stringify(packageJson, null, 2)}\n`,
    "utf8",
  );
}

export function pathExists(path: string): boolean {
  return existsSync(path);
}

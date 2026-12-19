import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { applyOpenNext } from "../src/opennext.js";
import {
  addDependencies,
  writeScaffold,
} from "../src/scaffold.js";
import type { CreateOptions } from "../src/types.js";

function options(dir: string): CreateOptions {
  return {
    name: "opennext-test",
    dir,
    template: "demo",
    auth: "better-auth",
    database: "postgresql",
    databaseUrl: "postgresql://user:pw@localhost:5432/app",
    packageManager: "pnpm",
    install: false,
    git: false,
    migrate: false,
    seed: false,
    panelPath: "/admin",
    locale: "en",
    yes: true,
    dryRun: false,
    tenancy: false,
    deployment: "cloudflare-opennext",
  };
}

test("cloudflare-opennext scaffold writes one schema, request-scoped clients and Workers config", () => {
  const dir = mkdtempSync(join(tmpdir(), "dashild-opennext-scaffold-"));
  try {
    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify({ name: "opennext-test", scripts: {} }, null, 2),
      "utf8",
    );
    const opts = options(dir);
    writeScaffold(opts, "demo");
    addDependencies(join(dir, "package.json"), opts);

    const schema = readFileSync(join(dir, "prisma/schema.prisma"), "utf8");
    assert.match(schema, /provider = "prisma-client-js"/);
    assert.doesNotMatch(schema, /provider = "prisma-client"/);
    assert.match(schema, /provider = "dashild-prisma-generator"/);

    const prisma = readFileSync(join(dir, "src/lib/prisma.ts"), "utf8");
    assert.match(prisma, /from "react"/);
    assert.match(prisma, /PrismaPg/);
    assert.match(prisma, /maxUses: 1/);
    assert.match(prisma, /export function createPrismaClient/);
    assert.match(prisma, /cache\(createPrismaClient\)/);
    assert.doesNotMatch(prisma, /globalThis/);

    const nextConfig = readFileSync(join(dir, "next.config.ts"), "utf8");
    assert.match(nextConfig, /initOpenNextCloudflareForDev/);

    const layout = readFileSync(join(dir, "src/app/layout.tsx"), "utf8");
    assert.match(layout, /ThemeScript/);
    assert.match(layout, /name="color-scheme"/);
    assert.match(layout, /suppressHydrationWarning/);

    assert.ok(existsSync(join(dir, "open-next.config.ts")));
    assert.ok(existsSync(join(dir, "wrangler.jsonc")));
    assert.ok(existsSync(join(dir, "public/_headers")));
    assert.match(
      readFileSync(join(dir, ".dev.vars"), "utf8"),
      /NEXTJS_ENV=development/,
    );
    assert.match(
      readFileSync(join(dir, ".dev.vars"), "utf8"),
      /DATABASE_URL=/,
    );
    assert.ok(existsSync(join(dir, "scripts/opennext.mjs")));

    const packageJson = JSON.parse(
      readFileSync(join(dir, "package.json"), "utf8"),
    ) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      scripts?: Record<string, string>;
    };
    assert.equal(packageJson.scripts?.build, "next build --webpack");
    assert.match(packageJson.scripts?.preview ?? "", /opennext\.mjs/);
    assert.match(packageJson.scripts?.["build:worker"] ?? "", /opennext\.mjs/);
    assert.ok(packageJson.dependencies?.["@opennextjs/cloudflare"]);
    assert.ok(packageJson.devDependencies?.wrangler);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("applyOpenNext makes auth, session, route and seeds request-scoped", () => {
  const dir = mkdtempSync(join(tmpdir(), "dashild-opennext-auth-"));
  try {
    mkdirSync(join(dir, "src/lib"), { recursive: true });
    mkdirSync(join(dir, "src/app/api/auth/[...all]"), { recursive: true });
    mkdirSync(join(dir, "prisma"), { recursive: true });

    writeFileSync(
      join(dir, "src/lib/auth.ts"),
      `import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";

import { sendEmail } from "./email";
import { prisma } from "./prisma";

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  appName: "Dashild",
});
`,
      "utf8",
    );
    writeFileSync(
      join(dir, "src/lib/session.ts"),
      `import { auth } from "./auth";
export async function getCurrentUser() {
  const session = await auth.api.getSession({ headers: new Headers() });
  return session?.user ?? null;
}
`,
      "utf8",
    );
    writeFileSync(
      join(dir, "src/lib/auth-actions.ts"),
      `"use server";
import { auth } from "./auth";
export async function signOut() {
  await auth.api.signOut({ headers: new Headers() });
}
`,
      "utf8",
    );
    writeFileSync(
      join(dir, "src/app/api/auth/[...all]/route.ts"),
      `import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "../../../../lib/auth";
export const { GET, POST } = toNextJsHandler(auth);
`,
      "utf8",
    );
    writeFileSync(
      join(dir, "prisma/seed.ts"),
      `import "dotenv/config";

import { auth } from "../src/lib/auth";
import { prisma } from "../src/lib/prisma";

async function main() {
  await auth.api.signUpEmail({ body: { email: "a@b.c" } });
  await prisma.user.count();
}
`,
      "utf8",
    );

    const changed = applyOpenNext(dir);
    assert.ok(changed.includes("src/lib/auth.ts"));

    const auth = readFileSync(join(dir, "src/lib/auth.ts"), "utf8");
    assert.match(auth, /createPrismaClient\(\)/);
    assert.match(auth, /export function createAuth\(\)/);
    assert.match(auth, /export const getAuth = cache\(createAuth\)/);

    const session = readFileSync(join(dir, "src/lib/session.ts"), "utf8");
    assert.match(session, /import \{ getAuth \}/);
    assert.match(session, /\(await getAuth\(\)\)\.api\.getSession/);

    const actions = readFileSync(join(dir, "src/lib/auth-actions.ts"), "utf8");
    assert.match(actions, /\(await getAuth\(\)\)\.api\.signOut/);

    const route = readFileSync(
      join(dir, "src/app/api/auth/[...all]/route.ts"),
      "utf8",
    );
    assert.match(route, /getAuth/);
    assert.match(route, /export async function GET/);
    assert.match(route, /export async function POST/);
    assert.doesNotMatch(route, /toNextJsHandler/);

    const seed = readFileSync(join(dir, "prisma/seed.ts"), "utf8");
    assert.match(seed, /createPrismaClient/);
    assert.match(seed, /const prisma = createPrismaClient\(\);/);
    assert.match(seed, /createAuth/);
    assert.match(seed, /const auth = createAuth\(\);/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

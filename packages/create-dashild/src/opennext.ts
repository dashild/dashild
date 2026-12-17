import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Cloudflare Workers / OpenNext adaptations for an already generated app.
 *
 * The generated glue assumes a long-lived Node process (module-level Prisma
 * client and Better Auth instance). On workerd both have to be created inside
 * the request: the Prisma client is cached per request with React `cache`, and
 * Better Auth is built when a request needs it. Prisma uses the default-output
 * `prisma-client-js` generator because OpenNext patches that client for the
 * Workers runtime; the Dashild metadata generator lives in the same schema.
 */
export function applyOpenNext(projectDir: string): string[] {
  const changed: string[] = [];

  patchAuth(projectDir, changed);
  patchSession(projectDir, changed);
  patchAuthActions(projectDir, changed);
  patchAuthRoute(projectDir, changed);
  patchSeed(projectDir, changed);

  return changed;
}

function update(
  path: string,
  transform: (source: string) => string,
  changed: string[],
  relativePath: string,
): void {
  if (!existsSync(path)) return;
  const source = readFileSync(path, "utf8");
  const next = transform(source);
  if (next === source) return;
  writeFileSync(path, next, "utf8");
  changed.push(relativePath);
}

function patchAuth(projectDir: string, changed: string[]): void {
  update(
    resolve(projectDir, "src/lib/auth.ts"),
    (source) => {
      let next = source;
      if (!next.includes('import { cache } from "react"')) {
        next = next.replace(
          'import { betterAuth } from "better-auth";',
          'import { cache } from "react";\nimport { betterAuth } from "better-auth";',
        );
      }
      next = next.replace(
        'import { prisma } from "./prisma";',
        'import { createPrismaClient } from "./prisma";',
      );
      next = next.replace(
        "database: prismaAdapter(prisma, {",
        "database: prismaAdapter(createPrismaClient(), {",
      );
      next = next.replace(
        "export const auth = betterAuth({",
        "export function createAuth() {\n  return betterAuth({",
      );
      next = next.replace(
        /\}\);\s*$/,
        `  });
}

/** Request-scoped Better Auth instance for Cloudflare Workers. */
export const getAuth = cache(createAuth);
`,
      );
      return next;
    },
    changed,
    "src/lib/auth.ts",
  );
}

function patchSession(projectDir: string, changed: string[]): void {
  update(
    resolve(projectDir, "src/lib/session.ts"),
    (source) =>
      source
        .replace(
          'import { auth } from "./auth";',
          'import { getAuth } from "./auth";',
        )
        .replaceAll("await auth.api.", "await (await getAuth()).api."),
    changed,
    "src/lib/session.ts",
  );
}

function patchAuthActions(projectDir: string, changed: string[]): void {
  update(
    resolve(projectDir, "src/lib/auth-actions.ts"),
    (source) =>
      source
        .replace(
          'import { auth } from "./auth";',
          'import { getAuth } from "./auth";',
        )
        .replaceAll("await auth.api.", "await (await getAuth()).api."),
    changed,
    "src/lib/auth-actions.ts",
  );
}

function patchAuthRoute(projectDir: string, changed: string[]): void {
  const path = resolve(projectDir, "src/app/api/auth/[...all]/route.ts");
  update(
    path,
    (source) => {
      const match = source.match(/from\s+"([^"]+)\/auth";/);
      const specifier = match?.[1] ? `${match[1]}/auth` : "../../../../lib/auth";
      return `import { getAuth } from ${JSON.stringify(specifier)};

export async function GET(request: Request) {
  return (await getAuth()).handler(request);
}

export async function POST(request: Request) {
  return (await getAuth()).handler(request);
}
`;
    },
    changed,
    "src/app/api/auth/[...all]/route.ts",
  );
}

function insertAfterImports(source: string, line: string): string {
  const lines = source.split("\n");
  let lastImport = -1;
  for (let index = 0; index < lines.length; index += 1) {
    const current = lines[index] ?? "";
    if (/^\s*import\b/.test(current)) {
      lastImport = index;
      // A multi-line import keeps its closing line before the next statement.
      if (!current.includes(";")) {
        while (
          index + 1 < lines.length &&
          !(lines[index] ?? "").includes(";")
        ) {
          index += 1;
          lastImport = index;
        }
      }
    }
  }
  if (lastImport === -1) return `${line}\n${source}`;
  lines.splice(lastImport + 1, 0, "", line);
  return lines.join("\n");
}

function patchSeed(projectDir: string, changed: string[]): void {
  update(
    resolve(projectDir, "prisma/seed.ts"),
    (source) => {
      let next = source;
      const hadDynamicAuth = /const\s*\{\s*auth\s*\}\s*=\s*await\s+import\([^)]*\/auth["']\)\s*;/.test(
        next,
      );

      next = next.replace(
        /import\s*\{\s*auth\s*\}\s*from\s*("[^"]*\/auth");/,
        'import { createAuth } from $1;',
      );
      next = next.replace(
        'import { prisma } from "__DASHILD_LIB__/prisma";',
        'import { createPrismaClient } from "__DASHILD_LIB__/prisma";',
      );
      next = next.replace(
        /import\s*\{\s*prisma\s*\}\s*from\s*("[^"]*\/prisma");/,
        'import { createPrismaClient } from $1;',
      );

      if (hadDynamicAuth) {
        next = next.replace(
          /const\s*\{\s*auth\s*\}\s*=\s*await\s+import\([^)]*\/auth["']\)\s*;/,
          "const auth = createAuth();",
        );
      }
      if (next.includes("createPrismaClient")) {
        next = insertAfterImports(next, "const prisma = createPrismaClient();");
      }
      if (
        !hadDynamicAuth &&
        next.includes("createAuth") &&
        !next.includes("const auth = createAuth();")
      ) {
        next = insertAfterImports(next, "const auth = createAuth();");
      }
      return next;
    },
    changed,
    "prisma/seed.ts",
  );
}

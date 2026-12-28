#!/usr/bin/env node
/**
 * Generates a real app with create-dashild and takes it to a production build.
 * This is the guard against broken releases: missing tarballs, missing exports,
 * native bindings built for the wrong ABI, or generated code that does not
 * compile.
 *
 * Modes:
 *   tarballs (default, used by CI): runs the checkout's create-dashild dist and
 *     injects `@dashild/*` from local tarballs through DASHILD_PACKAGES_FROM.
 *   registry (--registry): runs a published, exact `create-dashild@<version>`
 *     from npm and lets the generated app install the published `@dashild/*`
 *     packages. Local tarballs are never injected, even if the caller's
 *     environment has DASHILD_PACKAGES_FROM set.
 *
 * Usage:
 *   pnpm build && pnpm pack:all
 *   node scripts/smoke-scaffold.mjs --pm pnpm --database sqlite
 *   node scripts/smoke-scaffold.mjs --pm npm --database postgresql --url postgresql://...
 *   node scripts/smoke-scaffold.mjs --packages-from /tmp/dashild-tarballs
 *   node scripts/smoke-scaffold.mjs --registry --create-version 0.1.0-alpha.29
 *   node scripts/smoke-scaffold.mjs --registry=0.1.0-alpha.29 --pm npm --database sqlite
 */
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EXACT_VERSION =
  /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const DASHILD_PACKAGES = [
  "@dashild/core",
  "@dashild/prisma",
  "@dashild/admin",
  "@dashild/cli",
];

const USAGE = `Usage: node scripts/smoke-scaffold.mjs [options]

Modes:
  (default)                         Local tarball mode: checkout create-dashild dist + local @dashild/* tarballs
  --registry[=<version>]            Registry mode: published create-dashild@<version> and @dashild/* from npm

Options:
  --pm <npm|pnpm>                   Package manager (default: npm)
  --database <sqlite|postgresql|mysql>
                                    Database provider (default: sqlite)
  --template <demo|blog|shop|saas>  Starter template (default: demo)
  --url <database-url>              Database URL for postgresql/mysql
  --packages-from <dir>             Tarball directory (default: DASHILD_PACKAGES_FROM or ./artifacts)
  --create-version <version>        Exact version for create-dashild in registry mode
                                    (default: root package.json version)
  --source <npm|tarballs>           Alias for --registry / local tarball mode
  --version <version>               Alias for --create-version in registry mode
  --help                            Show this help

Tarball mode validates that the four @dashild/* tarballs for the checkout
version exist in --packages-from. Registry mode rejects ranges/dist-tags and
requires an exact published version such as 0.1.0-alpha.29.
`;

function parseArgs(argv) {
  const parsed = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("--")) continue;
    const [key, inline] = arg.slice(2).split("=", 2);
    if (key === "help") {
      parsed.help = true;
      continue;
    }
    if (key === "registry") {
      if (inline === undefined) {
        const next = argv[index + 1];
        if (
          next &&
          !next.startsWith("--") &&
          EXACT_VERSION.test(next)
        ) {
          parsed.registry = next;
          index += 1;
        } else {
          parsed.registry = true;
        }
      } else if (inline === "true") {
        parsed.registry = true;
      } else if (inline === "false") {
        parsed.registry = false;
      } else {
        parsed.registry = inline;
      }
      continue;
    }
    parsed[key] = inline ?? argv[index + 1];
    if (inline === undefined) index += 1;
  }
  return parsed;
}

function readVersion(path) {
  const parsed = JSON.parse(readFileSync(path, "utf8"));
  if (typeof parsed.version !== "string" || !parsed.version) {
    throw new Error(`Could not read the version from ${path}`);
  }
  return parsed.version;
}

function run(command, commandArgs, cwd, env = {}) {
  const printable = [command, ...commandArgs].join(" ");
  console.log(`\n$ ${printable}`);
  const mergedEnv = { ...process.env, CI: "1", ...env };
  // Never inherit a local tarball hook from the caller. Only tarball mode adds
  // it back explicitly through nodeEnv.
  delete mergedEnv.DASHILD_PACKAGES_FROM;
  if (Object.prototype.hasOwnProperty.call(env, "DASHILD_PACKAGES_FROM")) {
    mergedEnv.DASHILD_PACKAGES_FROM = env.DASHILD_PACKAGES_FROM;
  }
  const result = spawnSync(command, commandArgs, {
    cwd,
    stdio: "inherit",
    env: mergedEnv,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${printable} exited with code ${result.status}`);
  }
}

function validateDashildDependencies(
  project,
  mode,
  expectedVersion,
  packagesFrom,
) {
  const packageJson = JSON.parse(
    readFileSync(join(project, "package.json"), "utf8"),
  );
  for (const name of DASHILD_PACKAGES) {
    const spec =
      packageJson.dependencies?.[name] ?? packageJson.devDependencies?.[name];
    if (!spec) {
      throw new Error(`Generated package.json has no ${name} dependency`);
    }
    if (mode === "registry") {
      if (spec.startsWith("file:")) {
        throw new Error(
          `Registry mode injected a local tarball for ${name}: ${spec}`,
        );
      }
      if (spec !== expectedVersion) {
        throw new Error(
          `Expected ${name}@${expectedVersion} from the registry, found ${spec}`,
        );
      }
    } else {
      const base = name.split("/").at(-1);
      const expected = `file:${join(
        packagesFrom,
        `dashild-${base}-${expectedVersion}.tgz`,
      )}`;
      if (spec !== expected) {
        throw new Error(
          `Expected ${name} to use local tarball ${expected}, found ${spec}`,
        );
      }
    }
  }
}

const args = parseArgs(process.argv.slice(2));
let workdir;
let project;

try {
  if (args.help) {
    console.log(USAGE);
    process.exit(0);
  }

  if (args.source !== undefined) {
    if (args.source === "npm") {
      if (args.registry === undefined) {
        args.registry =
          typeof args.version === "string" ? args.version : true;
      }
    } else if (args.source !== "tarballs" && args.source !== "local") {
      throw new Error(`Unsupported --source ${args.source}; use npm or tarballs.`);
    } else if (args.registry !== undefined) {
      throw new Error("Do not combine --source tarballs with --registry.");
    }
  }

  const registryValue = args.registry;
  const mode =
    registryValue === true ||
    typeof registryValue === "string"
      ? "registry"
      : "tarballs";
  const packageManager = args.pm ?? "npm";
  const database = args.database ?? "sqlite";
  const template = args.template ?? "demo";
  const databaseUrl =
    args.url ??
    (database === "postgresql" ? process.env.DATABASE_URL : undefined);
  // dotenv does not override an existing DATABASE_URL. CI sets a Postgres URL
  // at job level, so pin the app's own URL for every command.
  const appDatabaseUrl =
    database === "sqlite" ? "file:./prisma/dev.db" : databaseUrl;

  if (!["npm", "pnpm"].includes(packageManager)) {
    throw new Error(
      `Unsupported package manager for the smoke test: ${packageManager}`,
    );
  }

  const localVersion = readVersion(
    join(root, "packages/create-dashild/package.json"),
  );
  const rootVersion = readVersion(join(root, "package.json"));

  if (mode === "tarballs" && (args["create-version"] || args.version)) {
    throw new Error(
      "--create-version/--version are only valid in --registry mode; local tarball mode uses the checkout version",
    );
  }

  const registryVersion =
    typeof registryValue === "string" ? registryValue : undefined;
  const createVersion =
    args["create-version"] ??
    args.version ??
    registryVersion ??
    rootVersion;

  if (mode === "registry" && !EXACT_VERSION.test(String(createVersion))) {
    throw new Error(
      `Registry mode requires an exact published version (for example 0.1.0-alpha.29), got: ${createVersion}`,
    );
  }

  const packagesFrom = resolve(
    args["packages-from"] ??
      process.env.DASHILD_PACKAGES_FROM ??
      join(root, "artifacts"),
  );

  const expectedVersion = mode === "registry" ? createVersion : localVersion;

  if (mode === "tarballs") {
    if (!existsSync(packagesFrom) || !statSync(packagesFrom).isDirectory()) {
      throw new Error(
        `Tarball directory not found: ${packagesFrom}. Run pnpm build && pnpm pack:all, pass --packages-from <dir>, or use --registry.`,
      );
    }
    const missing = DASHILD_PACKAGES.map((name) => {
      const base = name.split("/").at(-1);
      return join(packagesFrom, `dashild-${base}-${localVersion}.tgz`);
    }).filter((path) => !existsSync(path));
    if (missing.length > 0) {
      throw new Error(
        `Missing local tarballs for ${localVersion} in ${packagesFrom}: ${missing.join(", ")}`,
      );
    }
    const localCli = join(root, "packages/create-dashild/dist/index.js");
    if (!existsSync(localCli)) {
      throw new Error(
        `Local create-dashild build not found at ${localCli}. Run pnpm build first.`,
      );
    }
  }

  workdir = mkdtempSync(join(tmpdir(), "dashild-smoke-"));
  project = join(workdir, "app");
  const nodeEnv = {
    PATH: `${dirname(process.execPath)}${delimiter}${process.env.PATH ?? ""}`,
    npm_config_target: process.versions.node,
    npm_config_arch: process.arch,
    NEXT_TELEMETRY_DISABLED: "1",
    ...(mode === "tarballs"
      ? { DASHILD_PACKAGES_FROM: packagesFrom }
      : {}),
    ...(appDatabaseUrl ? { DATABASE_URL: appDatabaseUrl } : {}),
  };

  console.log(
    `Scaffolding ${template} with ${packageManager} + ${database} in ${workdir} (${mode} mode${
      mode === "registry"
        ? `, create-dashild@${createVersion}`
        : `, tarballs ${packagesFrom}`
    })`,
  );

  const scaffoldArgsFor = (prefix) => {
    const scaffoldArgs = [
      ...prefix,
      "app",
      "--template",
      template,
      "--database",
      database,
      "--pm",
      packageManager,
      "--no-git",
      "--yes",
    ];
    if (database !== "sqlite" && databaseUrl) {
      scaffoldArgs.push("--database-url", databaseUrl);
    }
    return scaffoldArgs;
  };

  if (mode === "registry") {
    run(
      "npx",
      scaffoldArgsFor(["--yes", `create-dashild@${createVersion}`]),
      workdir,
      nodeEnv,
    );
  } else {
    run(
      process.execPath,
      scaffoldArgsFor([
        join(root, "packages/create-dashild/dist/index.js"),
      ]),
      workdir,
      nodeEnv,
    );
  }

  validateDashildDependencies(
    project,
    mode,
    expectedVersion,
    packagesFrom,
  );

  const envExample = readFileSync(join(project, ".env.example"), "utf8");
  const requiredEnv = envExample.includes("BETTER_AUTH_SECRET")
    ? [
        "DATABASE_URL",
        "BETTER_AUTH_URL",
        "ALLOW_SIGNUP",
        "REQUIRE_EMAIL_VERIFICATION",
        "RESEND_API_KEY",
      ]
    : ["DATABASE_URL"];
  for (const key of requiredEnv) {
    if (!envExample.includes(key)) {
      throw new Error(`.env.example is missing ${key}`);
    }
  }

  // SQLite: the Prisma CLI migrated the file the app adapter seeded. Open it
  // directly to prove both resolved the same `prisma/dev.db`.
  if (database === "sqlite") {
    const check = join(project, "dashild-sqlite-check.cjs");
    writeFileSync(
      check,
      `const Database = require("better-sqlite3");
const db = new Database("prisma/dev.db", { readonly: true });
const tables = db
  .prepare("select name from sqlite_master where type = 'table'")
  .all()
  .map((row) => row.name);
const users = db.prepare('select count(*) as count from "User"').get().count;
db.close();
if (!tables.includes("User") || !users) {
  console.error("sqlite: prisma/dev.db has no seeded User rows", tables);
  process.exit(1);
}
console.log(
  "sqlite: " + users + " users in prisma/dev.db (" + tables.length + " tables)",
);
`,
      "utf8",
    );
    run(process.execPath, [check], project, nodeEnv);
    rmSync(check, { force: true });
  }

  const doctor =
    packageManager === "pnpm"
      ? { command: "pnpm", args: ["dashild", "doctor"] }
      : { command: "npm", args: ["run", "dashild", "--", "doctor"] };
  run(doctor.command, doctor.args, project, nodeEnv);

  const build =
    packageManager === "pnpm"
      ? { command: "pnpm", args: ["build"] }
      : { command: "npm", args: ["run", "build"] };
  run(build.command, build.args, project, nodeEnv);

  console.log(
    `\nScaffold smoke passed: ${template} / ${packageManager} / ${database} (${mode} mode)`,
  );
  rmSync(workdir, { recursive: true, force: true });
} catch (error) {
  console.error(
    `\nScaffold smoke failed: ${error instanceof Error ? error.message : error}`,
  );
  if (project) console.error(`Generated app kept at ${project}`);
  process.exitCode = 1;
}

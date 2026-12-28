#!/usr/bin/env node
/**
 * Upgrades a published app to this checkout's target version and builds it.
 *
 *   node scripts/smoke-upgrade.mjs
 *   node scripts/smoke-upgrade.mjs --from 0.1.0-alpha.28
 *   node scripts/smoke-upgrade.mjs --from 0.1.0-alpha.28 --packages-from /tmp/dashild-tarballs
 *   node scripts/smoke-upgrade.mjs --from 0.1.0-alpha.28 --to 0.1.0-alpha.29 --registry
 *
 * The source app is always scaffolded from npm with an exact
 * `create-dashild@<from>` version. Then this checkout's `dashild upgrade` applies
 * the dependency bump and glue codemods, and the app is installed and built.
 *
 * Modes:
 *   tarballs (default, used by CI): rewrites destination `@dashild/*` deps to
 *     local tarballs from --packages-from / DASHILD_PACKAGES_FROM / artifacts.
 *   registry (--registry): leaves destination deps pinned to the exact target
 *     version, so `npm install` resolves them from the published registry
 *     without injecting local tarballs.
 *
 * Defaults preserve CI compatibility: without args it upgrades from
 * 0.1.0-alpha.11 to the checkout version using local tarballs.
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
import { dirname, join, resolve } from "node:path";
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

const USAGE = `Usage: node scripts/smoke-upgrade.mjs [options]

Options:
  --from <version>          Exact published version to scaffold the source app with
                            (default: 0.1.0-alpha.11, kept for CI compatibility)
  --to <version>            Exact target version to upgrade to
                            (default: root package.json version)
  --packages-from <dir>     Tarball directory in local mode
                            (default: DASHILD_PACKAGES_FROM or ./artifacts)
  --registry                Install destination @dashild/* from the published npm
                            registry instead of local tarballs
  --help                    Show this help

Examples:
  node scripts/smoke-upgrade.mjs
  node scripts/smoke-upgrade.mjs --from 0.1.0-alpha.28 --to 0.1.0-alpha.29 --registry
  node scripts/smoke-upgrade.mjs --from 0.1.0-alpha.28 --to 0.1.0-alpha.29 --packages-from /tmp/tarballs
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
        parsed.registry = true;
      } else {
        parsed.registry = inline !== "false";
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

const args = parseArgs(process.argv.slice(2));
let workdir;
let app;

try {
  if (args.help) {
    console.log(USAGE);
    process.exit(0);
  }

  const mode = args.registry ? "registry" : "tarballs";
  const rootVersion = readVersion(join(root, "package.json"));
  const from = args.from ?? "0.1.0-alpha.11";
  const target = args.to ?? rootVersion;

  if (!EXACT_VERSION.test(from)) {
    throw new Error(
      `--from requires an exact published version (for example 0.1.0-alpha.28), got: ${from}`,
    );
  }
  if (!EXACT_VERSION.test(target)) {
    throw new Error(
      `Target version must be exact (for example 0.1.0-alpha.29), got: ${target}`,
    );
  }

  const packagesFrom = resolve(
    args["packages-from"] ??
      process.env.DASHILD_PACKAGES_FROM ??
      join(root, "artifacts"),
  );

  if (mode === "tarballs") {
    if (!existsSync(packagesFrom) || !statSync(packagesFrom).isDirectory()) {
      throw new Error(
        `Tarball directory not found: ${packagesFrom}. Run pnpm build && pnpm pack:all, pass --packages-from <dir>, or use --registry.`,
      );
    }
    const missing = DASHILD_PACKAGES.map((name) => {
      const base = name.split("/").at(-1);
      return join(packagesFrom, `dashild-${base}-${target}.tgz`);
    }).filter((path) => !existsSync(path));
    if (missing.length > 0) {
      throw new Error(
        `Missing local tarballs for ${target} in ${packagesFrom}: ${missing.join(", ")}`,
      );
    }
  }

  const localCli = join(root, "packages/cli/dist/index.js");
  if (!existsSync(localCli)) {
    throw new Error(
      `Local dashild CLI build not found at ${localCli}. Run pnpm build first.`,
    );
  }

  workdir = mkdtempSync(join(tmpdir(), "dashild-upgrade-smoke-"));
  app = join(workdir, "app");
  const env = {
    ...process.env,
    CI: "1",
    NEXT_TELEMETRY_DISABLED: "1",
  };
  // The source is always a published create-dashild; never let a local tarball
  // hook leak from the caller into the generated app.
  delete env.DASHILD_PACKAGES_FROM;

  function run(command, commandArgs, cwd) {
    console.log(`\n$ ${command} ${commandArgs.join(" ")}`);
    const result = spawnSync(command, commandArgs, {
      cwd,
      stdio: "inherit",
      env,
    });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(`${command} exited with ${result.status}`);
    }
  }

  console.log(`Upgrade smoke: ${from} -> ${target} (${mode} mode)`);

  run(
    "npx",
    [
      "--yes",
      `create-dashild@${from}`,
      "app",
      "--template",
      "demo",
      "--database",
      "sqlite",
      "--pm",
      "npm",
      "--yes",
    ],
    workdir,
  );

  run(
    process.execPath,
    [
      join(root, "packages/cli/dist/index.js"),
      "upgrade",
      "--cwd",
      app,
      "--to",
      target,
      "--no-install",
      "--no-generate",
    ],
    workdir,
  );

  const routePath = join(
    app,
    "src/app/admin/[[...dashild]]/page.tsx",
  );
  const route = readFileSync(routePath, "utf8");
  if (!route.includes("exportAction={exportResource}")) {
    throw new Error("Upgrade codemod did not add the CSV props to the route.");
  }
  if (!route.includes(`dashild:generated ${target}`)) {
    throw new Error("Upgrade did not refresh the route marker.");
  }

  const packageJsonPath = join(app, "package.json");
  const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8"));
  if (mode === "tarballs") {
    for (const section of ["dependencies", "devDependencies"]) {
      for (const name of Object.keys(packageJson[section] ?? {})) {
        if (name.startsWith("@dashild/")) {
          const base = name.split("/").at(-1);
          packageJson[section][name] =
            `file:${join(packagesFrom, `dashild-${base}-${target}.tgz`)}`;
        }
      }
    }
    writeFileSync(
      packageJsonPath,
      `${JSON.stringify(packageJson, null, 2)}\n`,
      "utf8",
    );
  } else {
    for (const name of DASHILD_PACKAGES) {
      const spec =
        packageJson.dependencies?.[name] ??
        packageJson.devDependencies?.[name];
      if (!spec) {
        throw new Error(`Upgraded package.json has no ${name} dependency`);
      }
      if (spec.startsWith("file:")) {
        throw new Error(
          `Registry mode injected a local tarball for ${name}: ${spec}`,
        );
      }
      if (spec !== target) {
        throw new Error(
          `Expected ${name}@${target} in the upgraded app, found ${spec}`,
        );
      }
    }
  }

  const dashildJson = JSON.parse(
    readFileSync(join(app, "dashild.json"), "utf8"),
  );
  if (dashildJson.stackVersion !== target) {
    throw new Error("Upgrade did not record the stack version.");
  }

  run("npm", ["install"], app);

  for (const name of DASHILD_PACKAGES) {
    const base = name.split("/").at(-1);
    const installedPath = join(app, "node_modules", "@dashild", base, "package.json");
    if (!existsSync(installedPath)) {
      throw new Error(`Installed package missing: ${name}`);
    }
    const installedVersion = readVersion(installedPath);
    if (installedVersion !== target) {
      throw new Error(
        `Installed ${name}@${installedVersion}, expected ${target}`,
      );
    }
  }

  run("npm", ["run", "build"], app);

  console.log(`\nUpgrade smoke passed: ${from} -> ${target} (${mode} mode)`);
  rmSync(workdir, { recursive: true, force: true });
} catch (error) {
  console.error(
    `\nUpgrade smoke failed: ${error instanceof Error ? error.message : error}`,
  );
  if (app) console.error(`Generated app kept at ${app}`);
  process.exitCode = 1;
}

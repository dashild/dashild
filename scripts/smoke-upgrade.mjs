#!/usr/bin/env node
/**
 * Upgrades a published app to an exact target version and builds it.
 *
 *   node scripts/smoke-upgrade.mjs
 *   node scripts/smoke-upgrade.mjs --from 0.1.0-alpha.29 --to 0.1.0-beta.1 --registry
 *   node scripts/smoke-upgrade.mjs --from 0.1.0-alpha.29 --to 0.1.0-beta.1 --packages-from /tmp/tarballs --pm pnpm
 *   node scripts/smoke-upgrade.mjs --from 0.1.0-alpha.29 --to 0.1.0-beta.1 --dry-run
 *
 * The source app is always scaffolded from npm with an exact
 * `create-dashild@<from>` version. Then this checkout's `dashild upgrade` applies
 * the dependency bump and glue codemods, and the app is installed and built.
 *
 * Modes:
 *   tarballs (default, used by CI): rewrites destination `@dashild/*` deps to
 *     local tarballs from --packages-from / DASHILD_PACKAGES_FROM / artifacts.
 *   registry (--registry): leaves destination deps pinned to the exact target
 *     version, so `<pm> install` resolves them from the published registry
 *     without injecting local tarballs.
 *
 * Before the real upgrade the app must pass `dashild upgrade --check` and
 * `dashild upgrade --dry-run` without writing anything. After the upgrade the
 * script verifies lockstep of the four `@dashild/*` packages, `dashild.json`,
 * the installed versions, `dashild doctor` and `next build`.
 *
 * Defaults preserve CI compatibility: without args it upgrades from the
 * previous published alpha (0.1.0-alpha.29) to the checkout version using npm
 * and local tarballs. The alpha.11 -> target path predates DSH-A, where
 * resources must declare `policy`, so it is covered by CLI unit tests only.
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
const SUPPORTED_PMS = ["npm", "pnpm"];

const USAGE = `Usage: node scripts/smoke-upgrade.mjs [options]

Options:
  --from <version>          Exact published version to scaffold the source app with
                            (default: 0.1.0-alpha.29, kept for CI compatibility)
  --to <version>            Exact target version to upgrade to
                            (default: root package.json version)
  --pm <npm|pnpm>           Package manager used by the generated app
                            (default: auto-detected from npm_config_user_agent,
                            otherwise npm)
  --packages-from <dir>     Tarball directory in local mode
                            (default: DASHILD_PACKAGES_FROM or ./artifacts)
  --registry                Install destination @dashild/* from the published npm
                            registry instead of local tarballs
  --dry-run                 Print the planned commands without executing anything
  --help                    Show this help

Examples:
  node scripts/smoke-upgrade.mjs
  node scripts/smoke-upgrade.mjs --from 0.1.0-alpha.29 --to 0.1.0-beta.1 --registry
  node scripts/smoke-upgrade.mjs --from 0.1.0-alpha.29 --to 0.1.0-beta.1 --packages-from /tmp/tarballs --pm pnpm
  node scripts/smoke-upgrade.mjs --from 0.1.0-alpha.28 --to 0.1.0-beta.1 --dry-run
`;

const BOOLEAN_OPTIONS = new Set(["help", "registry", "dry-run"]);
const VALUE_OPTIONS = new Set(["from", "to", "packages-from", "pm"]);

function parseArgs(argv) {
  const parsed = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("--")) {
      throw new Error(`Unexpected argument: ${arg}`);
    }
    const equals = arg.indexOf("=");
    const key = equals === -1 ? arg.slice(2) : arg.slice(2, equals);
    const inline = equals === -1 ? undefined : arg.slice(equals + 1);
    if (BOOLEAN_OPTIONS.has(key)) {
      if (inline === undefined) {
        parsed[key] = true;
      } else if (inline === "true" || inline === "false") {
        parsed[key] = inline === "true";
      } else {
        throw new Error(`Option --${key} does not take a value: ${inline}`);
      }
      continue;
    }
    if (!VALUE_OPTIONS.has(key)) {
      throw new Error(`Unknown option: --${key}`);
    }
    if (inline !== undefined) {
      if (!inline) throw new Error(`Option --${key} requires a value`);
      parsed[key] = inline;
    } else {
      const next = argv[index + 1];
      if (next === undefined || next.startsWith("--")) {
        throw new Error(`Option --${key} requires a value`);
      }
      parsed[key] = next;
      index += 1;
    }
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

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function dependencySpec(packageJson, name) {
  if (packageJson.dependencies?.[name] !== undefined) {
    return packageJson.dependencies[name];
  }
  if (packageJson.devDependencies?.[name] !== undefined) {
    return packageJson.devDependencies[name];
  }
  return undefined;
}

function resolvePackageManager(value) {
  if (value === undefined) {
    const userAgent = process.env.npm_config_user_agent ?? "";
    if (userAgent.startsWith("pnpm/")) return "pnpm";
    if (userAgent.startsWith("yarn/") || userAgent.startsWith("bun/")) {
      throw new Error(
        `Auto-detected ${userAgent.split("/")[0]}, which is not supported by the smoke matrix; pass --pm npm or --pm pnpm.`,
      );
    }
    return "npm";
  }
  const pm = String(value);
  if (!SUPPORTED_PMS.includes(pm)) {
    throw new Error(
      `Unsupported package manager for the upgrade smoke: ${pm}. Use npm or pnpm.`,
    );
  }
  return pm;
}

function assertLockstep(appDir, expected, label) {
  const packageJson = readJson(join(appDir, "package.json"));
  for (const name of DASHILD_PACKAGES) {
    const spec = dependencySpec(packageJson, name);
    if (spec === undefined) {
      throw new Error(`${label}: package.json has no ${name} dependency`);
    }
    if (spec !== expected) {
      throw new Error(
        `${label}: expected ${name} to be ${expected}, found ${spec}`,
      );
    }
  }
  return packageJson;
}

function commandForPackageManager(pm, script, extraArgs = []) {
  if (pm === "pnpm") {
    return { command: "pnpm", args: [script, ...extraArgs] };
  }
  const args = ["run", script];
  if (extraArgs.length > 0) args.push("--", ...extraArgs);
  return { command: "npm", args };
}

let args = {};
let workdir;
let app;

try {
  args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(USAGE);
    process.exit(0);
  }

  const dryRun = Boolean(args["dry-run"]);
  const mode = args.registry ? "registry" : "tarballs";
  if (args.registry && args["packages-from"] !== undefined) {
    throw new Error("Do not combine --registry with --packages-from.");
  }

  const rootVersion = readVersion(join(root, "package.json"));
  const from = args.from ?? "0.1.0-alpha.29";
  const target = args.to ?? rootVersion;
  const packageManager = resolvePackageManager(args.pm);

  if (!EXACT_VERSION.test(from)) {
    throw new Error(
      `--from requires an exact published version (for example 0.1.0-alpha.29), got: ${from}`,
    );
  }
  if (!EXACT_VERSION.test(target)) {
    throw new Error(
      `Target version must be exact (for example 0.1.0-beta.1), got: ${target}`,
    );
  }

  const packagesFrom = resolve(
    args["packages-from"] ??
      process.env.DASHILD_PACKAGES_FROM ??
      join(root, "artifacts"),
  );
  const localCli = join(root, "packages/cli/dist/index.js");

  const installCommand =
    packageManager === "pnpm"
      ? { command: "pnpm", args: ["install", "--no-frozen-lockfile"] }
      : { command: "npm", args: ["install"] };
  const doctorCommand = commandForPackageManager(packageManager, "dashild", [
    "doctor",
  ]);
  const buildCommand = commandForPackageManager(packageManager, "build");

  if (dryRun) {
    const appLabel = "<tmp>/app";
    const steps = [
      [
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
          packageManager,
          "--no-git",
          "--yes",
        ],
      ],
      [
        process.execPath,
        [localCli, "upgrade", "--cwd", appLabel, "--to", target, "--check"],
      ],
      [
        process.execPath,
        [localCli, "upgrade", "--cwd", appLabel, "--to", target, "--dry-run"],
      ],
      [
        process.execPath,
        [
          localCli,
          "upgrade",
          "--cwd",
          appLabel,
          "--to",
          target,
          "--no-install",
          "--no-generate",
        ],
      ],
      [installCommand.command, installCommand.args],
      [doctorCommand.command, doctorCommand.args],
      [buildCommand.command, buildCommand.args],
    ];
    console.log(
      `Upgrade smoke plan: ${from} -> ${target} (${mode} mode, ${packageManager})`,
    );
    for (const [command, commandArgs] of steps) {
      console.log(`$ ${command} ${commandArgs.join(" ")}`);
    }
    if (mode === "tarballs") console.log(`Tarballs directory: ${packagesFrom}`);
    console.log(
      "\nDry run: no scaffold, upgrade, install or build was executed.",
    );
    process.exit(0);
  }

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
    PATH: `${dirname(process.execPath)}${delimiter}${process.env.PATH ?? ""}`,
    npm_config_target: process.versions.node,
    npm_config_arch: process.arch,
  };
  // The source is always a published create-dashild; never let a local tarball
  // hook leak from the caller into the generated app.
  delete env.DASHILD_PACKAGES_FROM;

  function run(command, commandArgs, cwd, options = {}) {
    const printable = [command, ...commandArgs].join(" ");
    console.log(`\n$ ${printable}`);
    const capture = Boolean(options.capture);
    const result = spawnSync(command, commandArgs, {
      cwd,
      env,
      stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
      encoding: "utf8",
    });
    if (capture) {
      if (result.stdout) process.stdout.write(result.stdout);
      if (result.stderr) process.stderr.write(result.stderr);
    }
    if (result.error) throw result.error;
    const status = result.status ?? 1;
    const expected = Array.isArray(options.expectStatus)
      ? options.expectStatus
      : [options.expectStatus ?? 0];
    if (!expected.includes(status)) {
      throw new Error(
        `${printable} exited with ${status} (expected ${expected.join(" or ")})`,
      );
    }
    return { status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
  }

  console.log(
    `Upgrade smoke: ${from} -> ${target} (${mode} mode, ${packageManager})`,
  );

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
      packageManager,
      "--no-git",
      "--yes",
    ],
    workdir,
  );

  const packageJsonPath = join(app, "package.json");
  const dashildJsonPath = join(app, "dashild.json");
  const routePath = join(app, "src/app/admin/[[...dashild]]/page.tsx");
  const serverPath = join(app, "src/dashild/server.ts");

  assertLockstep(app, from, "Scaffolded app");
  const sourceDashildJson = readJson(dashildJsonPath);
  if (
    sourceDashildJson.stackVersion !== undefined &&
    sourceDashildJson.stackVersion !== from
  ) {
    throw new Error(
      `Scaffolded dashild.json has stackVersion ${sourceDashildJson.stackVersion}, expected ${from}`,
    );
  }
  if (!existsSync(routePath)) {
    throw new Error(`Scaffolded app has no route file at ${routePath}`);
  }

  const beforePackageJson = readFileSync(packageJsonPath, "utf8");
  const beforeDashildJson = readFileSync(dashildJsonPath, "utf8");
  const beforeRoute = readFileSync(routePath, "utf8");

  const check = run(
    process.execPath,
    [localCli, "upgrade", "--cwd", app, "--to", target, "--check"],
    workdir,
    {
      capture: true,
      expectStatus: from === target ? 0 : 1,
    },
  );
  if (from === target) {
    if (!check.stdout.includes("Up to date.")) {
      throw new Error(
        "dashild upgrade --check did not report the app as up to date.",
      );
    }
  } else if (!check.stdout.includes("Outdated.")) {
    throw new Error(
      "dashild upgrade --check did not report the app as outdated.",
    );
  }

  const dry = run(
    process.execPath,
    [localCli, "upgrade", "--cwd", app, "--to", target, "--dry-run"],
    workdir,
    { capture: true, expectStatus: 0 },
  );
  if (!dry.stdout.includes("Dry run: nothing was written.")) {
    throw new Error("dashild upgrade --dry-run did not confirm that nothing was written.");
  }
  if (readFileSync(packageJsonPath, "utf8") !== beforePackageJson) {
    throw new Error("dashild upgrade --dry-run modified package.json");
  }
  if (readFileSync(dashildJsonPath, "utf8") !== beforeDashildJson) {
    throw new Error("dashild upgrade --dry-run modified dashild.json");
  }
  if (readFileSync(routePath, "utf8") !== beforeRoute) {
    throw new Error("dashild upgrade --dry-run modified the route file");
  }

  run(
    process.execPath,
    [
      localCli,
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

  const route = readFileSync(routePath, "utf8");
  if (!route.includes("exportAction={exportResource}")) {
    throw new Error("Upgrade codemod did not add the CSV props to the route.");
  }
  if (!route.includes("importAction={importResource}")) {
    throw new Error("Upgrade codemod did not add the import prop to the route.");
  }
  const routeMarker = route.match(/\/\/ dashild:generated (\S+)/)?.[1];
  if (routeMarker !== target && routeMarker !== from) {
    throw new Error(
      `Unexpected route marker after upgrade: ${routeMarker ?? "missing"} (expected ${from} or ${target})`,
    );
  }
  const server = readFileSync(serverPath, "utf8");
  if (!server.includes("export async function exportResource")) {
    throw new Error("Upgrade did not ensure the CSV server actions exist.");
  }

  const upgradedPackageJson = assertLockstep(
    app,
    target,
    "Upgraded app before install",
  );
  if (mode === "tarballs") {
    const tarballs = new Map();
    for (const name of DASHILD_PACKAGES) {
      const base = name.split("/").at(-1);
      const tarball = `file:${join(packagesFrom, `dashild-${base}-${target}.tgz`)}`;
      tarballs.set(name, tarball);
      if (upgradedPackageJson.dependencies?.[name] !== undefined) {
        upgradedPackageJson.dependencies[name] = tarball;
      } else if (upgradedPackageJson.devDependencies?.[name] !== undefined) {
        upgradedPackageJson.devDependencies[name] = tarball;
      } else {
        throw new Error(`Upgraded package.json has no ${name} dependency`);
      }
    }
    writeFileSync(
      packageJsonPath,
      `${JSON.stringify(upgradedPackageJson, null, 2)}\n`,
      "utf8",
    );
    // pnpm resolves transitive @dashild/* exact versions from the registry
    // even when the root uses file: tarballs; point its workspace overrides at
    // the same local tarballs so pre-publish upgrade smoke stays offline.
    if (packageManager === "pnpm") {
      const workspacePath = join(app, "pnpm-workspace.yaml");
      const source = existsSync(workspacePath)
        ? readFileSync(workspacePath, "utf8")
        : "";
      const namesPattern = DASHILD_PACKAGES.map((name) =>
        name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      ).join("|");
      const withoutDashildOverrides = source.replace(
        new RegExp(`^  "?(?:${namesPattern})"?[^\\n]*\\n`, "gm"),
        "",
      );
      const overrideBlock = [...tarballs.entries()]
        .map(([name, tarball]) => `  ${JSON.stringify(name)}: ${JSON.stringify(tarball)}`)
        .join("\n");
      const next = /^overrides:\s*$/m.test(withoutDashildOverrides)
        ? withoutDashildOverrides.replace(
            /^overrides:\s*$/m,
            `overrides:\n${overrideBlock}`,
          )
        : `${withoutDashildOverrides.trimEnd()}${withoutDashildOverrides.trim() ? "\n" : ""}overrides:\n${overrideBlock}\n`;
      writeFileSync(workspacePath, next, "utf8");
    }
  } else {
    for (const name of DASHILD_PACKAGES) {
      const spec = dependencySpec(upgradedPackageJson, name);
      if (typeof spec === "string" && spec.startsWith("file:")) {
        throw new Error(
          `Registry mode injected a local tarball for ${name}: ${spec}`,
        );
      }
    }
  }

  const dashildJson = readJson(dashildJsonPath);
  if (dashildJson.stackVersion !== target) {
    throw new Error(
      `Upgrade did not record the stack version in dashild.json (got ${dashildJson.stackVersion}, expected ${target}).`,
    );
  }

  run(installCommand.command, installCommand.args, app);

  for (const name of DASHILD_PACKAGES) {
    const base = name.split("/").at(-1);
    const installedPath = join(
      app,
      "node_modules",
      "@dashild",
      base,
      "package.json",
    );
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

  run(doctorCommand.command, doctorCommand.args, app);
  run(buildCommand.command, buildCommand.args, app);

  console.log(
    `\nUpgrade smoke passed: ${from} -> ${target} (${mode} mode, ${packageManager})`,
  );
  rmSync(workdir, { recursive: true, force: true });
} catch (error) {
  console.error(
    `\nUpgrade smoke failed: ${error instanceof Error ? error.message : error}`,
  );
  if (app) console.error(`Generated app kept at ${app}`);
  process.exitCode = 1;
}

#!/usr/bin/env node
/**
 * Bounded scaffold and upgrade smoke matrix for Dashild releases.
 *
 * The declared support matrix is npm/pnpm x sqlite/postgresql/mysql x
 * demo/blog/shop/saas on Node 22 LTS and the next LTS. Running all 48
 * combinations for every alpha would be too slow, so this script defines:
 *
 *   ci      - the bounded matrix the CI `scaffold` job runs (12 rows, tarballs)
 *   alpha29 - the bounded post-publish npm smoke matrix for alpha.29 (9 rows)
 *   beta    - the 48 declared combinations (2 PM x 3 DB x 4 templates x
 *             Node 22/26), the bounded full matrix for the beta/rc gate; it can
 *             be sliced by --node and run locally/pre/post release
 *
 * The upgrade matrix runs scripts/smoke-upgrade.mjs for upgrades from published
 * exact versions (alpha.29 and beta.1 by default) to an exact target such as
 * 0.1.0-rc.1, with npm and pnpm, in tarball mode (pre-publish) or --registry
 * mode (post-publish). It never publishes or moves dist-tags.
 *
 * Nodes in a profile are labels for the runner that covers that row; the
 * script only executes rows matching the current Node major unless
 * --node all is passed.
 *
 * Usage:
 *   node scripts/smoke-matrix.mjs --list
 *   node scripts/smoke-matrix.mjs --profile alpha29 --node all --registry --create-version 0.1.0-alpha.29
 *   node scripts/smoke-matrix.mjs --profile alpha29 --node 22 --packages-from /tmp/dashild-tarballs
 *   node scripts/smoke-matrix.mjs --profile ci --dry-run
 *   node scripts/smoke-matrix.mjs --profile beta --node 22 --packages-from /tmp/dashild-beta1-tarballs --dry-run
 *   node scripts/smoke-matrix.mjs --upgrade-matrix --to 0.1.0-beta.1 --packages-from /tmp/dashild-beta1-tarballs --dry-run
 *   node scripts/smoke-matrix.mjs --upgrade-matrix --to 0.1.0-beta.1 --registry --dry-run
 *
 * For non-sqlite rows pass --postgres-url/--mysql-url or set
 * SMOKE_POSTGRES_URL/SMOKE_MYSQL_URL. In --dry-run mode missing URLs are
 * reported as placeholders instead of failing.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const script = join(root, "scripts/smoke-scaffold.mjs");
const upgradeScript = join(root, "scripts/smoke-upgrade.mjs");
const EXACT_VERSION =
  /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

export const DECLARED = {
  packageManagers: ["npm", "pnpm"],
  databases: ["sqlite", "postgresql", "mysql"],
  templates: ["demo", "blog", "shop", "saas"],
  nodeVersions: ["22", "26"],
};

export const UPGRADE_SOURCES = ["0.1.0-alpha.29", "0.1.0-beta.1"];
export const UPGRADE_PMS = ["npm", "pnpm"];

function cartesian(...lists) {
  return lists.reduce(
    (acc, list) =>
      acc.flatMap((prefix) =>
        list.map((value) => [...prefix, value]),
      ),
    [[]],
  );
}

function combo(pm, database, template, node) {
  return { pm, database, template, node };
}

const CI_MATRIX = [
  combo("npm", "sqlite", "demo", "22"),
  combo("pnpm", "sqlite", "demo", "22"),
  combo("npm", "sqlite", "blog", "22"),
  combo("npm", "sqlite", "shop", "22"),
  combo("npm", "sqlite", "saas", "22"),
  combo("pnpm", "sqlite", "saas", "22"),
  combo("npm", "postgresql", "demo", "22"),
  combo("pnpm", "postgresql", "demo", "22"),
  combo("npm", "mysql", "demo", "22"),
  combo("pnpm", "mysql", "demo", "22"),
  combo("npm", "sqlite", "demo", "26"),
  combo("pnpm", "postgresql", "demo", "26"),
];

const ALPHA29_MATRIX = [
  combo("npm", "sqlite", "demo", "22"),
  combo("pnpm", "sqlite", "demo", "22"),
  combo("npm", "sqlite", "blog", "22"),
  combo("npm", "sqlite", "shop", "22"),
  combo("npm", "sqlite", "saas", "22"),
  combo("npm", "postgresql", "demo", "22"),
  combo("npm", "mysql", "demo", "22"),
  combo("npm", "sqlite", "demo", "26"),
  combo("pnpm", "sqlite", "demo", "26"),
];

const BETA_MATRIX = cartesian(
  DECLARED.packageManagers,
  DECLARED.databases,
  DECLARED.templates,
  DECLARED.nodeVersions,
).map(([pm, database, template, node]) =>
  combo(pm, database, template, node),
);

const PROFILES = {
  ci: CI_MATRIX,
  alpha29: ALPHA29_MATRIX,
  beta: BETA_MATRIX,
  rc: BETA_MATRIX,
  stable: BETA_MATRIX,
};

const USAGE = `Usage: node scripts/smoke-matrix.mjs [options]

Options:
  --list                      Print the declared matrix, profiles and upgrade matrix
  --profile <ci|alpha29|beta|rc|stable> Profile to run (default: alpha29)
  --node <major|current|all>  Runner Node filter (default: current)
  --registry                  Pass registry mode to smoke-scaffold/smoke-upgrade
  --create-version <version>  Exact version for scaffold registry mode
  --packages-from <dir>       Tarball directory for tarball mode
  --postgres-url <url>        PostgreSQL URL for postgresql rows
  --mysql-url <url>           MySQL URL for mysql rows
  --upgrade-matrix            Run the upgrade matrix (smoke-upgrade) instead of scaffolds
  --from <v1,v2>              Upgrade source versions (default: 0.1.0-alpha.29,0.1.0-beta.1)
  --to <version>              Exact upgrade target version (default: root package version)
  --pm <npm,pnpm>             Package manager filter for --upgrade-matrix (default: npm,pnpm)
  --dry-run                   Print commands without executing them
  --help                      Show this help
`;

const BOOLEAN_OPTIONS = new Set([
  "list",
  "help",
  "dry-run",
  "registry",
  "upgrade-matrix",
]);

function parseArgs(argv) {
  const parsed = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("--")) continue;
    const equals = arg.indexOf("=");
    const key = equals === -1 ? arg.slice(2) : arg.slice(2, equals);
    const inline = equals === -1 ? undefined : arg.slice(equals + 1);
    if (BOOLEAN_OPTIONS.has(key)) {
      parsed[key] = inline === undefined ? true : inline !== "false";
      continue;
    }
    parsed[key] = inline ?? argv[index + 1];
    if (inline === undefined) index += 1;
  }
  return parsed;
}

function formatCombo(row) {
  return `${row.pm}/${row.database}/${row.template}/node${row.node}`;
}

function rootVersion() {
  return JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
}

function printList() {
  const total = Object.values(DECLARED).reduce(
    (count, list) => count * list.length,
    1,
  );
  console.log("Declared scaffold matrix:");
  console.log(`  package managers: ${DECLARED.packageManagers.join(", ")}`);
  console.log(`  databases: ${DECLARED.databases.join(", ")}`);
  console.log(`  templates: ${DECLARED.templates.join(", ")}`);
  console.log(`  Node LTS: ${DECLARED.nodeVersions.join(", ")}`);
  console.log(`  total combinations: ${total}`);
  for (const [name, rows] of Object.entries(PROFILES)) {
    console.log(`\nProfile ${name} (${rows.length}):`);
    for (const row of rows) console.log(`  ${formatCombo(row)}`);
  }
  console.log("\nUpgrade matrix (defaults):");
  console.log(`  sources: ${UPGRADE_SOURCES.join(", ")}`);
  console.log(`  package managers: ${UPGRADE_PMS.join(", ")}`);
  console.log(`  target: root package.json version (currently ${rootVersion()})`);
  for (const from of UPGRADE_SOURCES) {
    for (const pm of UPGRADE_PMS) {
      console.log(`  ${from} -> <target> (${pm})`);
    }
  }
}

function splitList(value, fallback) {
  if (value === undefined) return fallback;
  const parts = String(value)
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : fallback;
}

function runUpgradeMatrix() {
  const sources = splitList(args.from, UPGRADE_SOURCES);
  const pms = splitList(args.pm, UPGRADE_PMS);
  const target = args.to ?? rootVersion();
  const dryRun = Boolean(args["dry-run"]);

  if (args["create-version"] !== undefined) {
    throw new Error(
      "--create-version is for scaffold registry mode; use --to for --upgrade-matrix.",
    );
  }
  for (const from of sources) {
    if (!EXACT_VERSION.test(from)) {
      throw new Error(
        `Upgrade source must be an exact published version (for example 0.1.0-alpha.29), got: ${from}`,
      );
    }
  }
  if (!EXACT_VERSION.test(String(target))) {
    throw new Error(
      `Upgrade target must be an exact version (for example 0.1.0-beta.1), got: ${target}`,
    );
  }
  for (const pm of pms) {
    if (!UPGRADE_PMS.includes(pm)) {
      throw new Error(
        `Unsupported package manager for the upgrade matrix: ${pm}. Use npm or pnpm.`,
      );
    }
  }
  if (args.registry && args["packages-from"]) {
    throw new Error("Do not combine --registry with --packages-from.");
  }

  console.log(
    `Running upgrade matrix: ${sources.length * pms.length} case(s) -> ${target} on Node ${process.versions.node} (${args.registry ? "registry" : "tarballs"} mode)`,
  );

  let failures = 0;
  for (const from of sources) {
    for (const pm of pms) {
      const commandArgs = [
        upgradeScript,
        "--from",
        from,
        "--to",
        target,
        "--pm",
        pm,
      ];
      if (args.registry) {
        commandArgs.push("--registry");
      } else if (args["packages-from"]) {
        commandArgs.push("--packages-from", args["packages-from"]);
      }
      if (dryRun) commandArgs.push("--dry-run");

      const label = `${from} -> ${target} (${pm})`;
      const printable = ["node", ...commandArgs].join(" ");
      console.log(`\n=== ${label} ===\n$ ${printable}`);
      if (dryRun) continue;

      const result = spawnSync(process.execPath, commandArgs, {
        cwd: root,
        stdio: "inherit",
        env: {
          ...process.env,
          CI: "1",
          ...(args["packages-from"] && !args.registry
            ? { DASHILD_PACKAGES_FROM: resolve(args["packages-from"]) }
            : {}),
        },
      });
      if (result.error || result.status !== 0) {
        failures += 1;
        console.error(`\n[FAIL] ${label}`);
      } else {
        console.log(`\n[OK] ${label}`);
      }
    }
  }

  const total = sources.length * pms.length;
  if (failures > 0) {
    console.error(`\nUpgrade matrix failed: ${failures} failure(s).`);
    process.exitCode = 1;
  } else if (dryRun) {
    console.log(`\nUpgrade matrix dry run: ${total} case(s) planned.`);
  } else {
    console.log(`\nUpgrade matrix passed: ${total} case(s).`);
  }
}

const args = parseArgs(process.argv.slice(2));

if (args.help) {
  console.log(USAGE);
  process.exit(0);
}

if (args.list) {
  printList();
  process.exit(0);
}

if (args["upgrade-matrix"]) {
  try {
    runUpgradeMatrix();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
  process.exit(process.exitCode ?? 0);
}

if (!args.profile) {
  printList();
  console.log(`\n${USAGE}`);
  process.exit(0);
}

const profileName = args.profile;
const rows = PROFILES[profileName];
if (!rows) {
  console.error(
    `Unknown profile: ${profileName}. Use one of: ${Object.keys(PROFILES).join(", ")}.`,
  );
  process.exit(1);
}

const currentMajor = process.versions.node.split(".")[0];
const nodeFilter = args.node ?? "current";
const selected = rows.filter((row) => {
  if (nodeFilter === "all") return true;
  const wanted = nodeFilter === "current" ? currentMajor : String(nodeFilter);
  return row.node === wanted;
});

if (selected.length === 0) {
  console.error(
    `No rows in profile ${profileName} for Node ${nodeFilter === "current" ? currentMajor : nodeFilter}.`,
  );
  process.exit(1);
}

const postgresUrl =
  args["postgres-url"] ?? process.env.SMOKE_POSTGRES_URL;
const mysqlUrl = args["mysql-url"] ?? process.env.SMOKE_MYSQL_URL;

console.log(
  `Running profile ${profileName}: ${selected.length} combination(s) on Node ${process.versions.node} (${args.registry ? "registry" : "tarballs"} mode)`,
);

let failures = 0;
for (const row of selected) {
  const commandArgs = [script, "--pm", row.pm, "--database", row.database, "--template", row.template];
  if (row.database === "postgresql") {
    if (!postgresUrl) {
      if (args["dry-run"]) {
        commandArgs.push("--url", "<postgres-url>");
      } else {
        console.error(
          `\n[FAIL] ${formatCombo(row)}: pass --postgres-url or SMOKE_POSTGRES_URL.`,
        );
        failures += 1;
        continue;
      }
    } else {
      commandArgs.push("--url", postgresUrl);
    }
  }
  if (row.database === "mysql") {
    if (!mysqlUrl) {
      if (args["dry-run"]) {
        commandArgs.push("--url", "<mysql-url>");
      } else {
        console.error(
          `\n[FAIL] ${formatCombo(row)}: pass --mysql-url or SMOKE_MYSQL_URL.`,
        );
        failures += 1;
        continue;
      }
    } else {
      commandArgs.push("--url", mysqlUrl);
    }
  }
  if (args.registry) {
    commandArgs.push("--registry");
    if (args["create-version"]) {
      commandArgs.push("--create-version", args["create-version"]);
    }
  } else if (args["packages-from"]) {
    commandArgs.push("--packages-from", args["packages-from"]);
  }

  const printable = ["node", ...commandArgs].join(" ");
  console.log(`\n=== ${formatCombo(row)} ===\n$ ${printable}`);
  if (args["dry-run"]) continue;

  const result = spawnSync(process.execPath, commandArgs, {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      CI: "1",
      ...(args["packages-from"] && !args.registry
        ? { DASHILD_PACKAGES_FROM: resolve(args["packages-from"]) }
        : {}),
    },
  });
  if (result.error || result.status !== 0) {
    failures += 1;
    console.error(`\n[FAIL] ${formatCombo(row)}`);
  } else {
    console.log(`\n[OK] ${formatCombo(row)}`);
  }
}

if (failures > 0) {
  console.error(`\nMatrix ${profileName} failed: ${failures} failure(s).`);
  process.exitCode = 1;
} else {
  console.log(`\nMatrix ${profileName} passed: ${selected.length} combination(s).`);
}

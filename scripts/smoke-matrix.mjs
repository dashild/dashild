#!/usr/bin/env node
/**
 * Bounded scaffold smoke matrix for Dashild releases.
 *
 * The declared support matrix is npm/pnpm x sqlite/postgresql/mysql x
 * demo/blog/shop/saas on Node 22 LTS and the next LTS. Running all 48
 * combinations for every alpha would be too slow, so this script defines:
 *
 *   ci      - the bounded matrix the CI `scaffold` job runs (tarball mode)
 *   alpha29 - the bounded post-publish npm smoke matrix for alpha.29
 *   beta    - the complete declared matrix, intended for beta/rc validation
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
 *
 * For non-sqlite rows pass --postgres-url/--mysql-url or set
 * SMOKE_POSTGRES_URL/SMOKE_MYSQL_URL. In --dry-run mode missing URLs are
 * reported as placeholders instead of failing.
 */
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const script = join(root, "scripts/smoke-scaffold.mjs");

export const DECLARED = {
  packageManagers: ["npm", "pnpm"],
  databases: ["sqlite", "postgresql", "mysql"],
  templates: ["demo", "blog", "shop", "saas"],
  nodeVersions: ["22", "26"],
};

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
};

const USAGE = `Usage: node scripts/smoke-matrix.mjs [options]

Options:
  --list                      Print the declared matrix and profiles
  --profile <ci|alpha29|beta> Profile to run (default: alpha29)
  --node <major|current|all>  Runner Node filter (default: current)
  --registry                  Pass registry mode to smoke-scaffold
  --create-version <version>  Exact version for registry mode
  --packages-from <dir>       Tarball directory for tarball mode
  --postgres-url <url>        PostgreSQL URL for postgresql rows
  --mysql-url <url>           MySQL URL for mysql rows
  --dry-run                   Print commands without executing them
  --help                      Show this help
`;

function parseArgs(argv) {
  const parsed = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("--")) continue;
    const [key, inline] = arg.slice(2).split("=", 2);
    if (["list", "help", "dry-run", "registry"].includes(key)) {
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
}

const args = parseArgs(process.argv.slice(2));

if (args.help) {
  console.log(USAGE);
  process.exit(0);
}

if (args.list || !args.profile) {
  printList();
  if (!args.list) console.log(`\n${USAGE}`);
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

#!/usr/bin/env node
/**
 * Dispatches the GitHub Actions release workflows. It never publishes to npm
 * or moves an npm dist-tag from the local machine.
 *
 * Usage:
 *   node scripts/release.mjs publish --channel <alpha|beta|rc|stable> [--tag v<version>]
 *     [--ref main] [--no-provenance] [--dry-run]
 *   node scripts/release.mjs promote --version <version> --tag <alpha|beta|rc|latest>
 *     --confirm "promote <version> to <tag>" [--ref main] [--dry-run]
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const command = args[0];
const flags = parseFlags(args.slice(1));

function fail(message) {
  console.error(`release: ${message}`);
  process.exit(1);
}

function parseFlags(argv) {
  const parsed = {};
  const booleanFlags = new Set(["dry-run", "no-provenance"]);
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith("--")) fail(`Unexpected argument: ${arg}`);
    const [key, inline] = arg.slice(2).split("=", 2);
    if (booleanFlags.has(key)) {
      parsed[key] = true;
      continue;
    }
    const value = inline ?? argv[++index];
    if (value === undefined) fail(`Missing value for --${key}`);
    parsed[key] = value;
  }
  return parsed;
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function rootVersion() {
  return readJson(join(root, "package.json")).version;
}

function checkLockstep(version) {
  for (const file of [
    "packages/core/package.json",
    "packages/prisma/package.json",
    "packages/admin/package.json",
    "packages/cli/package.json",
    "packages/create-dashild/package.json",
  ]) {
    const manifest = readJson(join(root, file));
    if (manifest.version !== version) {
      fail(
        `${file} is ${manifest.version}, expected ${version} (versions must be in lockstep)`,
      );
    }
    if (
      file.endsWith("create-dashild/package.json") &&
      manifest.dashildPackages !== version
    ) {
      fail(
        `create-dashild dashildPackages is ${manifest.dashildPackages}, expected ${version}`,
      );
    }
  }
}

function parseVersion(version) {
  const stable = version.match(/^(\d+\.\d+\.\d+)$/);
  if (stable) return { stable: true, prerelease: null };
  const prerelease = version.match(
    /^(\d+\.\d+\.\d+)-(alpha|beta|rc)\.(\d+)$/,
  );
  if (prerelease) return { stable: false, prerelease: prerelease[2] };
  fail(
    `Unsupported version "${version}" (use X.Y.Z, X.Y.Z-alpha.N, X.Y.Z-beta.N or X.Y.Z-rc.N)`,
  );
}

function checkCleanTree() {
  const result = spawnSync("git", ["status", "--porcelain"], {
    cwd: root,
    encoding: "utf8",
  });
  if (result.error) fail(`Could not run git: ${result.error.message}`);
  if (result.status !== 0) fail("git status failed");
  if (result.stdout.trim().length > 0) {
    fail("The working tree is dirty; commit or stash changes before releasing.");
  }
}

function runGh(ghArgs, dryRun) {
  const printable = ["gh", ...ghArgs]
    .map((value) => (/\s/.test(value) ? JSON.stringify(value) : value))
    .join(" ");
  console.log(`$ ${printable}`);
  if (dryRun) return;
  const result = spawnSync("gh", ghArgs, { cwd: root, stdio: "inherit" });
  if (result.error) fail(`Could not run gh: ${result.error.message}`);
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

if (command === "publish") {
  const version = rootVersion();
  const channel = flags.channel;
  if (!["alpha", "beta", "rc", "stable"].includes(channel)) {
    fail("Use --channel alpha, beta, rc or stable (latest is promotion-only).");
  }
  const parsed = parseVersion(version);
  if (parsed.stable) {
    if (channel !== "stable") {
      fail(
        `Version ${version} is stable and must use --channel stable (latest is assigned only during promotion).`,
      );
    }
  } else if (channel === "stable") {
    fail(
      `Version ${version} is a prerelease; use --channel ${parsed.prerelease}, not stable.`,
    );
  } else if (parsed.prerelease !== channel) {
    fail(
      `Version ${version} does not match prerelease channel ${channel}. Bump to a -${channel}.N version first.`,
    );
  }
  checkLockstep(version);
  const tag = flags.tag ?? `v${version}`;
  if (tag !== `v${version}`) {
    fail(`Tag must be v${version}, got ${tag}.`);
  }
  const ref = flags.ref ?? "main";
  if (!flags["dry-run"]) checkCleanTree();
  const ghArgs = [
    "workflow",
    "run",
    "publish.yml",
    "--ref",
    ref,
    "-f",
    `tag=${tag}`,
    "-f",
    `channel=${channel}`,
  ];
  if (flags["no-provenance"]) ghArgs.push("-f", "provenance=false");
  runGh(ghArgs, flags["dry-run"]);
  if (!flags["dry-run"]) {
    console.log(
      "Dispatched publish.yml. It will check CI green for the tagged commit and publish the CI-built tarballs.",
    );
  }
  process.exit(0);
}

if (command === "promote") {
  const version = flags.version;
  const tag = flags.tag;
  if (!version) fail("Missing --version <version>.");
  if (!["alpha", "beta", "rc", "latest"].includes(tag)) {
    fail("Use --tag alpha, beta, rc or latest.");
  }
  const parsed = parseVersion(version);
  if (tag === "latest") {
    if (!parsed.stable) {
      fail("latest is reserved for an approved stable version; prereleases cannot use it.");
    }
  } else if (parsed.stable || parsed.prerelease !== tag) {
    fail(
      `Version ${version} does not match dist-tag ${tag}. Use latest only for stable, or the matching prerelease channel.`,
    );
  }
  const expectedConfirm = `promote ${version} to ${tag}`;
  if (flags.confirm !== expectedConfirm) {
    fail(`Confirmation must be exactly: "${expectedConfirm}"`);
  }
  const ref = flags.ref ?? "main";
  if (!flags["dry-run"]) checkCleanTree();
  const ghArgs = [
    "workflow",
    "run",
    "promote.yml",
    "--ref",
    ref,
    "-f",
    `version=${version}`,
    "-f",
    `tag=${tag}`,
    "-f",
    `confirm=${expectedConfirm}`,
  ];
  runGh(ghArgs, flags["dry-run"]);
  if (!flags["dry-run"]) {
    console.log(
      "Dispatched promote.yml. It will smoke-test the exact npm version before moving dist-tags.",
    );
  }
  process.exit(0);
}

console.error(
  [
    "Usage:",
    "  node scripts/release.mjs publish --channel <alpha|beta|rc|stable> [--tag v<version>] [--ref main] [--no-provenance] [--dry-run]",
    '  node scripts/release.mjs promote --version <version> --tag <alpha|beta|rc|latest> --confirm "promote <version> to <tag>" [--ref main] [--dry-run]',
  ].join("\n"),
);
process.exit(1);

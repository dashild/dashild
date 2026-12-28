#!/usr/bin/env node
/**
 * Bumps the lockstep stack version and the version generated apps install.
 *
 *   pnpm release:bump 0.1.0-alpha.7
 *   pnpm release:bump 0.1.0-beta.1
 *   pnpm release:bump 0.1.0-rc.1
 *   pnpm release:bump 0.1.0
 *
 * Supported versions are stable `X.Y.Z` or prereleases `X.Y.Z-alpha.N`,
 * `X.Y.Z-beta.N`, `X.Y.Z-rc.N`.
 *
 * It updates package manifests, `create-dashild.dashildPackages`, the example
 * apps' @dashild/* versions/metadata, and version mentions in the scaffolder
 * README and example READMEs. It does not rewrite README.md or docs pages
 * because they may contain historical errata/warnings; those are updated
 * deliberately. It does not publish, commit, touch the changelog, touch
 * lockfiles, or rewrite generated glue markers; those stay deliberate.
 */
import {
  existsSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const version = args.find((arg) => !arg.startsWith("--"));

const VERSION_PATTERN =
  /^(\d+\.\d+\.\d+)(?:-(alpha|beta|rc)\.(\d+))?$/;

if (!version || !VERSION_PATTERN.test(version)) {
  console.error(
    "Usage: pnpm release:bump <X.Y.Z | X.Y.Z-alpha.N | X.Y.Z-beta.N | X.Y.Z-rc.N> [--dry-run]",
  );
  process.exit(1);
}

const match = version.match(VERSION_PATTERN);
const baseVersion = match[1];
const channel = match[2] ?? "latest";

const packageFiles = [
  "package.json",
  "packages/core/package.json",
  "packages/prisma/package.json",
  "packages/admin/package.json",
  "packages/cli/package.json",
  "packages/create-dashild/package.json",
];

const changed = [];
const currentRootVersion = JSON.parse(
  readFileSync(join(root, "package.json"), "utf8"),
).version;
const currentBaseMatch = String(currentRootVersion).match(/^\d+\.\d+\.\d+/);
const currentBase = currentBaseMatch?.[0] ?? baseVersion;

function writeJson(path, data) {
  if (!dryRun) writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
}

for (const file of packageFiles) {
  const path = join(root, file);
  const data = JSON.parse(readFileSync(path, "utf8"));
  data.version = version;
  if (file.endsWith("create-dashild/package.json")) {
    data.dashildPackages = version;
  }
  writeJson(path, data);
  changed.push(file);
}

const examplesRoot = join(root, "examples");
const exampleDirectories = existsSync(examplesRoot)
  ? readdirSync(examplesRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .filter((name) => existsSync(join(examplesRoot, name, "package.json")))
      .sort()
  : [];

const exampleDeps = ["@dashild/admin", "@dashild/cli", "@dashild/core", "@dashild/prisma"];

for (const example of exampleDirectories) {
  const file = join("examples", example, "package.json");
  const path = join(root, file);
  const data = JSON.parse(readFileSync(path, "utf8"));
  let touched = false;
  for (const section of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
  ]) {
    for (const dependency of exampleDeps) {
      if (data[section]?.[dependency] && data[section][dependency] !== version) {
        data[section][dependency] = version;
        touched = true;
      }
    }
  }
  if (touched) {
    writeJson(path, data);
    changed.push(file);
  }

  const dashildJson = join(root, "examples", example, "dashild.json");
  if (existsSync(dashildJson)) {
    const metadata = JSON.parse(readFileSync(dashildJson, "utf8"));
    if (metadata.stackVersion !== version) {
      metadata.stackVersion = version;
      if (!dryRun) {
        writeFileSync(dashildJson, `${JSON.stringify(metadata, null, 2)}\n`);
      }
      changed.push(join("examples", example, "dashild.json"));
    }
  }

  const workspaceFile = join(root, "examples", example, "pnpm-workspace.yaml");
  if (existsSync(workspaceFile)) {
    const source = readFileSync(workspaceFile, "utf8");
    const next = source.replace(
      /^(\s*-\s+)"(@dashild\/(?:admin|cli|core|prisma))@[^"]*"$/gm,
      `$1"$2@${version}"`,
    );
    if (next !== source) {
      if (!dryRun) writeFileSync(workspaceFile, next);
      changed.push(join("examples", example, "pnpm-workspace.yaml"));
    }
  }
}

// Package READMEs and examples mention the current stack version. README.md
// and the docs site are updated deliberately: they also carry historical
// warnings/errata for older prereleases that a blind replacement would damage.
const textFiles = [
  "packages/create-dashild/README.md",
  ...exampleDirectories.map((example) => join("examples", example, "README.md")),
].filter((file) => existsSync(join(root, file)));

const escapedBase = currentBase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const versionPattern = new RegExp(
  `(?<![\\d.])${escapedBase}(?:-(?:alpha|beta|rc)\\.\\d+)?(?![\\d.])`,
  "g",
);

for (const file of textFiles) {
  const path = join(root, file);
  const source = readFileSync(path, "utf8");
  const next = source.replace(versionPattern, version);
  if (next !== source) {
    if (!dryRun) writeFileSync(path, next);
    changed.push(file);
  }
}

console.log(
  `${dryRun ? "Would bump" : "Bumped"} ${changed.length} files to ${version} (channel: ${channel}):`,
);
for (const file of changed) console.log(`  ${file}`);
if (exampleDirectories.length > 0) {
  console.log(
    "\nNote: example lockfiles and generated glue markers were not edited; refresh them deliberately if needed.",
  );
}

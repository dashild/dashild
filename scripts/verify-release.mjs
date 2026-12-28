#!/usr/bin/env node
/**
 * Verifies the five Dashild release tarballs.
 *
 * By default it downloads each published tarball from npm, checks that the
 * registry integrity matches, unpacks the tarball, and verifies its manifest:
 * package name and version, `dashildPackages`, resolved internal dependencies
 * (no `workspace:*`), and the files/bin/exports the package promises.
 *
 * With `--local <dir>` it performs the same tarball/content checks against
 * tarballs produced in CI (`pnpm pack:all`) before publishing, and can write a
 * SHA256SUMS file.
 *
 * Usage:
 *   node scripts/verify-release.mjs [--version <version>] [--tag <dist-tag>]
 *     [--registry <url>] [--retries <n>] [--retry-delay <ms>]
 *   node scripts/verify-release.mjs --local artifacts [--version <version>]
 *     [--checksums artifacts/SHA256SUMS]
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const packages = [
  ["@dashild/core", "packages/core"],
  ["@dashild/prisma", "packages/prisma"],
  ["@dashild/admin", "packages/admin"],
  ["@dashild/cli", "packages/cli"],
  ["create-dashild", "packages/create-dashild"],
];

function usage(message) {
  if (message) console.error(`verify-release: ${message}\n`);
  console.error(
    [
      "Usage:",
      "  node scripts/verify-release.mjs [--version <v>] [--tag <dist-tag>]",
      "    [--registry <url>] [--retries <n>] [--retry-delay <ms>]",
      "  node scripts/verify-release.mjs --local <dir> [--version <v>]",
      "    [--checksums <file>]",
    ].join("\n"),
  );
  process.exit(1);
}

function parseArgs(argv) {
  const parsed = {};
  const valued = new Set([
    "version",
    "tag",
    "registry",
    "local",
    "checksums",
    "retries",
    "retry-delay",
  ]);
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      usage();
    }
    if (!arg.startsWith("--")) {
      usage(`Unexpected argument: ${arg}`);
    }
    const [key, inline] = arg.slice(2).split("=", 2);
    if (!valued.has(key)) usage(`Unknown option: --${key}`);
    const value = inline ?? argv[++index];
    if (value === undefined) usage(`Missing value for --${key}`);
    parsed[key] = value;
  }
  return parsed;
}

const args = parseArgs(process.argv.slice(2));
const rootVersion = JSON.parse(
  readFileSync(join(root, "package.json"), "utf8"),
).version;
const version = args.version ?? rootVersion;
if (!version) usage("Could not read the expected version.");

const registry = (
  args.registry ??
  process.env.npm_config_registry ??
  "https://registry.npmjs.org"
).replace(/\/$/, "");
const retries = Number(args.retries ?? 0);
const retryDelay = Number(args["retry-delay"] ?? 5000);
if (!Number.isInteger(retries) || retries < 0) {
  usage("--retries must be a non-negative integer.");
}
if (!Number.isFinite(retryDelay) || retryDelay < 0) {
  usage("--retry-delay must be a non-negative number.");
}
const localDir = args.local ? resolve(args.local) : null;

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function sha512Integrity(buffer) {
  return `sha512-${createHash("sha512").update(buffer).digest("base64")}`;
}

function sha1(buffer) {
  return createHash("sha1").update(buffer).digest("hex");
}

function runTar(commandArgs) {
  const result = spawnSync("tar", commandArgs, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      `tar ${commandArgs.join(" ")} failed: ${(result.stderr || result.stdout || "").trim()}`,
    );
  }
  return result.stdout;
}

function normalizePath(path) {
  return path.replace(/^\.\//, "");
}

function collectExportTargets(value, targets) {
  if (typeof value === "string") {
    targets.push(value);
    return;
  }
  if (value && typeof value === "object") {
    for (const nested of Object.values(value)) {
      collectExportTargets(nested, targets);
    }
  }
}

function inspectTarball(tarballPath, expected) {
  const entries = runTar(["-tzf", tarballPath])
    .split("\n")
    .filter(Boolean);
  const entrySet = new Set(entries);

  for (const entry of entries) {
    if (
      entry.startsWith("/") ||
      entry.split("/").includes("..") ||
      !entry.startsWith("package/")
    ) {
      throw new Error(`Unsafe or unexpected tarball entry: ${entry}`);
    }
  }

  if (!entrySet.has("package/package.json")) {
    throw new Error("Tarball is missing package/package.json");
  }

  const manifest = JSON.parse(
    runTar(["-xOzf", tarballPath, "package/package.json"]),
  );

  const problems = [];
  if (manifest.name !== expected.name) {
    problems.push(
      `package/package.json name is ${manifest.name}, expected ${expected.name}`,
    );
  }
  if (manifest.version !== expected.version) {
    problems.push(
      `package/package.json version is ${manifest.version}, expected ${expected.version}`,
    );
  }
  if (
    manifest.name === "create-dashild" &&
    manifest.dashildPackages !== expected.version
  ) {
    problems.push(
      `create-dashild dashildPackages is ${manifest.dashildPackages}, expected ${expected.version}`,
    );
  }

  for (const field of ["dependencies", "optionalDependencies", "peerDependencies"]) {
    for (const [name, value] of Object.entries(manifest[field] ?? {})) {
      const spec = String(value);
      if (spec.includes("workspace:")) {
        problems.push(`${field}.${name} still contains a workspace spec: ${spec}`);
      }
      if (name.startsWith("@dashild/") || name === "create-dashild") {
        if (spec !== expected.version) {
          problems.push(
            `${field}.${name} is ${spec}, expected ${expected.version}`,
          );
        }
      }
    }
  }

  const localManifest = expected.manifest;
  const concreteTargets = new Set(["package/package.json"]);

  for (const target of Object.values(localManifest.bin ?? {})) {
    if (typeof target === "string") {
      concreteTargets.add(`package/${normalizePath(target)}`);
    }
  }
  const exportTargets = [];
  collectExportTargets(localManifest.exports, exportTargets);
  for (const target of exportTargets) {
    if (!target.includes("*")) {
      concreteTargets.add(`package/${normalizePath(target)}`);
    }
  }
  for (const field of ["main", "module", "types", "typings"]) {
    if (typeof localManifest[field] === "string") {
      concreteTargets.add(`package/${normalizePath(localManifest[field])}`);
    }
  }

  for (const target of concreteTargets) {
    if (!entrySet.has(target)) {
      problems.push(`Tarball is missing expected file ${target}`);
    }
  }

  for (const entry of localManifest.files ?? []) {
    if (typeof entry !== "string" || entry.includes("*")) continue;
    const normalized = normalizePath(entry).replace(/\/$/, "");
    const prefix = `package/${normalized}`;
    const present = entries.some(
      (candidate) => candidate === prefix || candidate.startsWith(`${prefix}/`),
    );
    if (!present) {
      problems.push(`Tarball is missing declared files entry ${prefix}`);
    }
  }

  if (problems.length > 0) {
    throw new Error(problems.join("; "));
  }

  return { manifest, entries: entries.length };
}

function sleep(ms) {
  return new Promise((resolveWait) => setTimeout(resolveWait, ms));
}

async function fetchOnce(url) {
  const response = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`);
  }
  return response;
}

async function verifyLocal(name, directory, manifest) {
  // `pnpm pack` writes scoped tarballs as `<scope>-<name>-<version>.tgz`
  // (e.g. dashild-core-0.1.0-alpha.29.tgz), while the npm registry serves
  // scoped tarballs as `<name>-<version>.tgz` (core-0.1.0-alpha.29.tgz).
  const file = `${name.replace(/^@/, "").replace("/", "-")}-${version}.tgz`;
  const tarballPath = join(localDir, file);
  if (!existsSync(tarballPath)) {
    throw new Error(`Tarball not found: ${tarballPath}`);
  }
  const buffer = readFileSync(tarballPath);
  const inspected = inspectTarball(tarballPath, {
    name,
    version,
    manifest,
  });
  return {
    name,
    version,
    status: "local",
    file,
    buffer,
    entries: inspected.entries,
  };
}

async function verifyRegistry(name, directory, manifest) {
  const base = name.split("/").at(-1);
  const encoded = name.replace("/", "%2f");
  const packumentResponse = await fetchOnce(`${registry}/${encoded}`);
  const packument = await packumentResponse.json();
  const published = packument.versions?.[version];
  if (!published) {
    throw new Error(
      `Version ${version} is not registered for ${name} at ${registry}`,
    );
  }
  if (args.tag && packument["dist-tags"]?.[args.tag] !== version) {
    throw new Error(
      `dist-tag ${args.tag} points to ${packument["dist-tags"]?.[args.tag] ?? "(none)"}, expected ${version}`,
    );
  }

  const tarballUrl =
    published.dist?.tarball ?? `${registry}/${name}/-/${base}-${version}.tgz`;
  const response = await fetchOnce(tarballUrl);
  const buffer = Buffer.from(await response.arrayBuffer());

  const integrity = published.dist?.integrity;
  if (typeof integrity === "string" && integrity.length > 0) {
    const expectedIntegrity = integrity
      .split(/\s+/)
      .find((token) => token.startsWith("sha512-"));
    if (expectedIntegrity && expectedIntegrity !== sha512Integrity(buffer)) {
      throw new Error(
        `sha512 integrity mismatch for ${name}@${version}: expected ${expectedIntegrity}`,
      );
    }
  }
  if (published.dist?.shasum && published.dist.shasum !== sha1(buffer)) {
    throw new Error(
      `sha1 mismatch for ${name}@${version}: expected ${published.dist.shasum}`,
    );
  }

  const workdir = mkdtempSync(join(tmpdir(), "dashild-verify-"));
  try {
    const tarballPath = join(workdir, `${base}-${version}.tgz`);
    writeFileSync(tarballPath, buffer);
    const inspected = inspectTarball(tarballPath, {
      name,
      version,
      manifest,
    });
    return {
      name,
      version,
      status: response.status,
      file: `${base}-${version}.tgz`,
      buffer,
      entries: inspected.entries,
    };
  } finally {
    rmSync(workdir, { recursive: true, force: true });
  }
}

const results = await Promise.all(
  packages.map(async ([name, directory]) => {
    try {
      const manifest = readJson(join(root, directory, "package.json"));
      if (localDir) {
        const result = await verifyLocal(name, directory, manifest);
        return { ok: true, ...result };
      }
      let lastError;
      for (let attempt = 0; attempt <= retries; attempt += 1) {
        try {
          const result = await verifyRegistry(name, directory, manifest);
          return { ok: true, ...result };
        } catch (error) {
          lastError = error instanceof Error ? error : new Error(String(error));
          if (attempt < retries) {
            console.log(
              `retry ${attempt + 1}/${retries} for ${name}@${version}: ${lastError.message}`,
            );
            await sleep(retryDelay);
          }
        }
      }
      throw lastError;
    } catch (error) {
      return {
        ok: false,
        name,
        version,
        status: error instanceof Error ? error.message : String(error),
      };
    }
  }),
);

for (const result of results) {
  if (result.ok) {
    console.log(
      `${result.status} ${result.name}@${result.version} (${result.entries} files, sha256 ${sha256(result.buffer).slice(0, 16)}...)`,
    );
  } else {
    console.log(`${result.status} ${result.name}@${result.version}`);
  }
}

const failed = results.filter((result) => !result.ok);
if (failed.length > 0) {
  console.error(
    `\n${failed.length} tarball(s) failed verification. Do not announce or promote this release.`,
  );
  for (const result of failed) {
    console.error(`  ${result.name}@${result.version}: ${result.status}`);
  }
  process.exit(1);
}

if (args.checksums) {
  const checksumsPath = resolve(args.checksums);
  mkdirSync(dirname(checksumsPath), { recursive: true });
  const lines = results
    .map((result) => `${sha256(result.buffer)}  ${result.file}`)
    .join("\n");
  writeFileSync(checksumsPath, `${lines}\n`, "utf8");
  console.log(`\nWrote checksums to ${checksumsPath}`);
}

if (args.tag) {
  console.log(`\nAll five tarballs verified; ${args.tag} points to ${version}.`);
} else {
  console.log("\nAll five tarballs verified.");
}

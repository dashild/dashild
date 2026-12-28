#!/usr/bin/env node
/**
 * Freezes and verifies the public export surface of the five Dashild packages.
 *
 * It reads each package's built declarations (run `pnpm build` first), lists
 * the exported symbol names and declaration kinds per declared entrypoint, and
 * compares them with scripts/api-surface.snapshot.json.
 *
 * Usage:
 *   node scripts/verify-api-surface.mjs
 *   node scripts/verify-api-surface.mjs --write
 *
 * Intentional contract changes update the snapshot in the same reviewed
 * commit and must be documented in CHANGELOG/upgrading docs.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const snapshotPath = join(root, "scripts", "api-surface.snapshot.json");
const write = process.argv.includes("--write");

const packages = [
  ["@dashild/core", "packages/core"],
  ["@dashild/prisma", "packages/prisma"],
  ["@dashild/admin", "packages/admin"],
  ["@dashild/cli", "packages/cli"],
  ["create-dashild", "packages/create-dashild"],
];

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function resolveEntry(manifest, subpath) {
  const target = manifest.exports[subpath];
  if (!target || typeof target === "string") return target;
  if (typeof target === "object") {
    return target.types ?? target.import ?? target.default;
  }
  return undefined;
}

function declarationPath(packageDir, manifest, subpath) {
  if (subpath === ".") {
    const rootTarget = manifest.exports?.["."];
    if (rootTarget) {
      const target = resolveEntry(manifest, ".");
      if (target) return join(packageDir, target.replace(/^\.\//, ""));
    }
    return join(packageDir, "dist/index.d.ts");
  }
  const target = resolveEntry(manifest, subpath);
  if (!target) return null;
  return join(packageDir, target.replace(/^\.\//, ""));
}

function exportShape(sourceText) {
  const found = new Map();
  const record = (name, kind) => {
    if (!name) return;
    const kinds = found.get(name) ?? new Set();
    kinds.add(kind);
    found.set(name, kinds);
  };
  const source = sourceText.replace(/\/\*[\s\S]*?\*\//g, "");
  const declarationPatterns = [
    ["function", /export\s+declare\s+function\s+([A-Za-z_$][\w$]*)/g],
    ["const", /export\s+declare\s+const\s+([A-Za-z_$][\w$]*)/g],
    ["let", /export\s+declare\s+(?:let|var)\s+([A-Za-z_$][\w$]*)/g],
    ["class", /export\s+declare\s+class\s+([A-Za-z_$][\w$]*)/g],
    ["interface", /export\s+interface\s+([A-Za-z_$][\w$]*)/g],
    ["type", /export\s+type\s+([A-Za-z_$][\w$]*)/g],
    ["enum", /export\s+declare\s+enum\s+([A-Za-z_$][\w$]*)/g],
    ["namespace", /export\s+declare\s+namespace\s+([A-Za-z_$][\w$]*)/g],
  ];
  for (const [kind, pattern] of declarationPatterns) {
    for (const match of source.matchAll(pattern)) record(match[1], kind);
  }
  for (const match of source.matchAll(/export\s*\{([\s\S]*?)\}\s*(?:from\s*["'][^"']+["'])?;?/g)) {
    for (const raw of match[1].split(",")) {
      const entry = raw.trim().replace(/^type\s+/, "");
      if (!entry) continue;
      const parts = entry.split(/\s+as\s+/);
      const name = parts[parts.length - 1]?.trim();
      const kind = entry.startsWith("type ") ? "type" : "reexport";
      record(name, kind);
    }
  }
  for (const match of source.matchAll(/export\s+default\s+(?:class|function)?\s*([A-Za-z_$][\w$]*)?/g)) {
    record(match[1] || "default", "default");
  }
  if (/export\s*\*\s*from/.test(source)) record("*", "star-reexport");
  return [...found.entries()]
    .map(([name, kinds]) => `${name}:${Array.from(kinds).sort().join("|")}`)
    .sort();
}

function packageSurface(name, relativeDir) {
  const packageDir = join(root, relativeDir);
  const manifest = readJson(join(packageDir, "package.json"));
  const result = {
    exportsKeys: Object.keys(manifest.exports ?? {}).sort(),
    bins: Object.keys(manifest.bin ?? {}).sort(),
    peerDependencies: Object.keys(manifest.peerDependencies ?? {}).sort(),
    engines: manifest.engines ?? {},
    endpoints: {},
  };

  const subpaths = manifest.exports
    ? Object.keys(manifest.exports).sort()
    : [];

  for (const subpath of subpaths) {
    if (subpath.includes("*")) {
      result.endpoints[subpath] = ["wildcard"];
      continue;
    }
    const declaration = declarationPath(packageDir, manifest, subpath);
    if (!declaration || !existsSync(declaration)) {
      result.endpoints[subpath] = [`MISSING:${declaration ?? "no declaration target"}`];
      continue;
    }
    result.endpoints[subpath] = exportShape(readFileSync(declaration, "utf8"));
  }

  return { name, ...result };
}

function normalize(surface) {
  return JSON.stringify(surface, null, 2) + "\n";
}

const current = {};
for (const [name, dir] of packages) {
  current[name] = packageSurface(name, dir);
}

if (write) {
  writeFileSync(snapshotPath, normalize(current));
  console.log(`Wrote API surface snapshot: ${snapshotPath}`);
  process.exit(0);
}

if (!existsSync(snapshotPath)) {
  console.error(
    `Missing API surface snapshot at ${snapshotPath}. Run with --write after reviewing the contract.`,
  );
  process.exit(1);
}

const expected = readJson(snapshotPath);
const failures = [];

for (const [name] of packages) {
  const before = expected[name] ?? {};
  const after = current[name] ?? {};
  for (const field of ["exportsKeys", "bins", "peerDependencies", "engines"]) {
    const a = JSON.stringify(before[field] ?? null);
    const b = JSON.stringify(after[field] ?? null);
    if (a !== b) {
      failures.push(`${name} metadata ${field} changed:\n  - ${a}\n  + ${b}`);
    }
  }
  const keys = new Set([
    ...Object.keys(before.endpoints ?? {}),
    ...Object.keys(after.endpoints ?? {}),
  ]);
  for (const key of [...keys].sort()) {
    const a = before.endpoints?.[key];
    const b = after.endpoints?.[key];
    if (!a) {
      failures.push(`${name} entrypoint ${key} added`);
      continue;
    }
    if (!b) {
      failures.push(`${name} entrypoint ${key} removed`);
      continue;
    }
    const removed = a.filter((entry) => !b.includes(entry));
    const added = b.filter((entry) => !a.includes(entry));
    if (removed.length || added.length) {
      failures.push(
        `${name} ${key} changed:\n${removed
          .map((entry) => `  - ${entry}`)
          .concat(added.map((entry) => `  + ${entry}`))
          .join("\n")}`,
      );
    }
  }
}

if (failures.length > 0) {
  console.error(
    "Public API surface changed. Review the contract, document incompatible changes, and update the snapshot deliberately with --write.\n",
  );
  for (const failure of failures) console.error(failure + "\n");
  process.exit(1);
}

console.log(
  `Public API surface matches snapshot (${packages.length} packages).`,
);

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { addDependencies, writeScaffold } from "../src/scaffold.js";
import type { CreateOptions, PackageManager } from "../src/types.js";

function options(dir: string, packageManager: PackageManager): CreateOptions {
  return {
    name: "app",
    dir,
    template: "demo",
    auth: "better-auth",
    database: "sqlite",
    databaseUrl: "file:./prisma/dev.db",
    packageManager,
    install: false,
    git: false,
    migrate: false,
    seed: false,
    panelPath: "/admin",
    locale: "en",
    yes: true,
    dryRun: false,
    tenancy: false,
  };
}

function seedPackageJson(dir: string): void {
  writeFileSync(
    join(dir, "package.json"),
    `${JSON.stringify({ name: "app", scripts: {} }, null, 2)}\n`,
    "utf8",
  );
}

interface GeneratedPackageJson {
  dependencies?: Record<string, string>;
  overrides?: Record<string, string>;
  resolutions?: Record<string, string>;
}

function readPackageJson(dir: string): GeneratedPackageJson {
  return JSON.parse(
    readFileSync(join(dir, "package.json"), "utf8"),
  ) as GeneratedPackageJson;
}

for (const packageManager of ["npm", "bun"] as const) {
  test(`${packageManager} generated app overrides vulnerable Prisma transitive dependencies`, () => {
    const dir = mkdtempSync(join(tmpdir(), `dashild-${packageManager}-deps-`));
    try {
      seedPackageJson(dir);
      const opts = options(dir, packageManager);
      writeScaffold(opts, "demo");
      addDependencies(join(dir, "package.json"), opts);

      const packageJson = readPackageJson(dir);
      assert.equal(packageJson.overrides?.effect, "^3.22.6");
      assert.equal(packageJson.overrides?.mysql2, "^3.27.0");
      assert.equal(packageJson.resolutions, undefined);
      assert.equal(packageJson.dependencies?.shadcn, "^4.24.1");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

test("yarn generated app overrides vulnerable Prisma transitive dependencies with resolutions", () => {
  const dir = mkdtempSync(join(tmpdir(), "dashild-yarn-deps-"));
  try {
    seedPackageJson(dir);
    const opts = options(dir, "yarn");
    writeScaffold(opts, "demo");
    addDependencies(join(dir, "package.json"), opts);

    const packageJson = readPackageJson(dir);
    assert.equal(packageJson.resolutions?.effect, "^3.22.6");
    assert.equal(packageJson.resolutions?.mysql2, "^3.27.0");
    assert.equal(packageJson.overrides, undefined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("pnpm generated app overrides vulnerable Prisma transitive dependencies in pnpm-workspace.yaml", () => {
  const dir = mkdtempSync(join(tmpdir(), "dashild-pnpm-deps-"));
  try {
    seedPackageJson(dir);
    const opts = options(dir, "pnpm");
    writeScaffold(opts, "demo");
    addDependencies(join(dir, "package.json"), opts);

    const workspace = readFileSync(join(dir, "pnpm-workspace.yaml"), "utf8");
    assert.match(workspace, /^overrides:$/m);
    assert.match(workspace, /^\s+"effect": "\^3\.22\.6"$/m);
    assert.match(workspace, /^\s+"mysql2": "\^3\.27\.0"$/m);

    const packageJson = readPackageJson(dir);
    assert.equal(packageJson.overrides, undefined);
    assert.equal(packageJson.resolutions, undefined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("pnpm tarball smoke overrides and Prisma transitive overrides coexist", () => {
  const dir = mkdtempSync(join(tmpdir(), "dashild-pnpm-tarball-deps-"));
  const previous = process.env.DASHILD_PACKAGES_FROM;
  try {
    process.env.DASHILD_PACKAGES_FROM = join(dir, "tarballs");
    seedPackageJson(dir);
    writeScaffold(options(dir, "pnpm"), "demo");

    const workspace = readFileSync(join(dir, "pnpm-workspace.yaml"), "utf8");
    assert.match(workspace, /^\s+"@dashild\/admin": "file:.*dashild-admin-.*\.tgz"$/m);
    assert.match(workspace, /^\s+"effect": "\^3\.22\.6"$/m);
    assert.match(workspace, /^\s+"mysql2": "\^3\.27\.0"$/m);
  } finally {
    if (previous === undefined) {
      delete process.env.DASHILD_PACKAGES_FROM;
    } else {
      process.env.DASHILD_PACKAGES_FROM = previous;
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

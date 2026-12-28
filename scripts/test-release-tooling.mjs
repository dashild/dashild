#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PACKAGE_FILES = [
  "package.json",
  "packages/core/package.json",
  "packages/prisma/package.json",
  "packages/admin/package.json",
  "packages/cli/package.json",
  "packages/create-dashild/package.json",
];

function fixture(version = "0.1.0-beta.1") {
  const cwd = mkdtempSync(join(tmpdir(), "dashild-release-tools-"));
  mkdirSync(join(cwd, "scripts"), { recursive: true });
  copyFileSync(
    join(root, "scripts/bump-version.mjs"),
    join(cwd, "scripts/bump-version.mjs"),
  );
  copyFileSync(
    join(root, "scripts/release.mjs"),
    join(cwd, "scripts/release.mjs"),
  );
  mkdirSync(join(cwd, "packages/create-dashild"), { recursive: true });
  for (const file of PACKAGE_FILES) {
    const source = JSON.parse(readFileSync(join(root, file), "utf8"));
    source.version = version;
    if (file.endsWith("create-dashild/package.json")) {
      source.dashildPackages = version;
    }
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    writeFileSync(join(cwd, file), `${JSON.stringify(source, null, 2)}\n`);
  }
  const createReadme = `# create-dashild\n\n> **\`${version}\` is published in the \`beta\` channel.**\n> \`latest\` still points temporarily to \`0.1.0-alpha.28\`, which has known defects.\n\n# previous prerelease channel (0.1.0-alpha.29)\n`;
  writeFileSync(join(cwd, "packages/create-dashild/README.md"), createReadme);
  mkdirSync(join(cwd, "examples/demo"), { recursive: true });
  writeFileSync(
    join(cwd, "examples/demo/package.json"),
    `${JSON.stringify(
      {
        name: "demo",
        version: "0.0.0",
        dependencies: { "@dashild/core": version },
      },
      null,
      2,
    )}\n`,
  );
  writeFileSync(
    join(cwd, "examples/demo/dashild.json"),
    `${JSON.stringify({ stackVersion: version }, null, 2)}\n`,
  );
  writeFileSync(
    join(cwd, "examples/demo/pnpm-workspace.yaml"),
    `minimumReleaseAgeExclude:\n  - "@dashild/core@${version}"\n`,
  );
  writeFileSync(
    join(cwd, "examples/demo/README.md"),
    `Install from npm (${version}). Historical: 0.1.0-alpha.28.\n`,
  );
  return { cwd, createReadme };
}

test("bump-version preserves create-dashild historical README while updating example README", () => {
  const { cwd, createReadme } = fixture();
  try {
    const result = spawnSync(
      process.execPath,
      ["scripts/bump-version.mjs", "0.1.0-rc.1"],
      { cwd, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Bumped 10 files to 0\.1\.0-rc\.1/);

    assert.equal(
      readFileSync(join(cwd, "packages/create-dashild/README.md"), "utf8"),
      createReadme,
      "create-dashild README must not be rewritten by the blind bump",
    );
    assert.equal(
      JSON.parse(readFileSync(join(cwd, "package.json"), "utf8")).version,
      "0.1.0-rc.1",
    );
    assert.equal(
      JSON.parse(
        readFileSync(join(cwd, "packages/create-dashild/package.json"), "utf8"),
      ).dashildPackages,
      "0.1.0-rc.1",
    );
    assert.equal(
      readFileSync(join(cwd, "examples/demo/README.md"), "utf8"),
      "Install from npm (0.1.0-rc.1). Historical: 0.1.0-alpha.28.\n",
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("bump-version from a stable release leaves historical prerelease mentions intact", () => {
  const { cwd } = fixture("0.1.0");
  try {
    const result = spawnSync(
      process.execPath,
      ["scripts/bump-version.mjs", "0.1.1"],
      { cwd, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      readFileSync(join(cwd, "examples/demo/README.md"), "utf8"),
      "Install from npm (0.1.1). Historical: 0.1.0-alpha.28.\n",
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("release publish accepts stable only for X.Y.Z and keeps latest promotion-only", () => {
  const stable = fixture("0.1.0");
  try {
    const published = spawnSync(
      process.execPath,
      ["scripts/release.mjs", "publish", "--channel", "stable", "--dry-run"],
      { cwd: stable.cwd, encoding: "utf8" },
    );
    assert.equal(published.status, 0, published.stderr);
    assert.match(published.stdout, /-f tag=v0\.1\.0 -f channel=stable/);

    const wrongChannel = spawnSync(
      process.execPath,
      ["scripts/release.mjs", "publish", "--channel", "rc", "--dry-run"],
      { cwd: stable.cwd, encoding: "utf8" },
    );
    assert.equal(wrongChannel.status, 1);
    assert.match(wrongChannel.stderr, /must use --channel stable/);

    const promote = spawnSync(
      process.execPath,
      [
        "scripts/release.mjs",
        "promote",
        "--version",
        "0.1.0",
        "--tag",
        "latest",
        "--confirm",
        "promote 0.1.0 to latest",
        "--dry-run",
      ],
      { cwd: stable.cwd, encoding: "utf8" },
    );
    assert.equal(promote.status, 0, promote.stderr);
    assert.match(promote.stdout, /-f tag=latest/);
  } finally {
    rmSync(stable.cwd, { recursive: true, force: true });
  }

  const beta = fixture();
  try {
    const wrongChannel = spawnSync(
      process.execPath,
      ["scripts/release.mjs", "publish", "--channel", "stable", "--dry-run"],
      { cwd: beta.cwd, encoding: "utf8" },
    );
    assert.equal(wrongChannel.status, 1);
    assert.match(wrongChannel.stderr, /is a prerelease/);
  } finally {
    rmSync(beta.cwd, { recursive: true, force: true });
  }
});

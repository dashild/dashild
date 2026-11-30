import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { writeScaffold } from "../src/scaffold.js";
import type { CreateOptions } from "../src/types.js";

function options(dir: string, template: string): CreateOptions {
  return {
    name: "app",
    dir,
    template,
    auth: "better-auth",
    database: "sqlite",
    databaseUrl: "file:./prisma/dev.db",
    packageManager: "pnpm",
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

test("shop starter closes public signup and seeds a staff allowlist", () => {
  const dir = mkdtempSync(join(tmpdir(), "dashild-shop-env-"));

  try {
    writeScaffold(options(dir, "shop"));
    const env = readFileSync(join(dir, ".env.example"), "utf8");

    assert.match(env, /^ALLOW_SIGNUP="false"$/m);
    assert.match(env, /^REQUIRE_EMAIL_VERIFICATION="true"$/m);
    assert.match(
      env,
      /^DASHILD_STAFF_EMAILS="ana@shop\.test,bruno@shop\.test"$/m,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("other starters keep public signup for local onboarding", () => {
  const dir = mkdtempSync(join(tmpdir(), "dashild-basic-env-"));

  try {
    writeScaffold(options(dir, "basic"));
    const env = readFileSync(join(dir, ".env.example"), "utf8");

    assert.match(env, /^ALLOW_SIGNUP="true"$/m);
    assert.match(env, /^REQUIRE_EMAIL_VERIFICATION="false"$/m);
    assert.doesNotMatch(env, /DASHILD_STAFF_EMAILS/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

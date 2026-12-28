import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import * as tar from "tar";

import { extractTemplateArchive } from "../src/template.js";
import { blogTemplate } from "../src/templates/blog.js";

test("blog template enforces author attribution and moderation ownership", () => {
  const source = blogTemplate.files.get("src/dashild/policies.ts");
  assert.ok(source);

  assert.match(source, /const authorIsSelf =/);
  assert.match(
    source,
    /create: \(ctx, values\) =>\s*values === undefined \|\| authorIsSelf\(ctx, values\)/,
  );
  assert.match(source, /authorValue\(values\) === ctx\.user\.id/);
  assert.match(source, /create: isAdmin/);
  assert.match(source, /scope: \(ctx\) => \(isAdmin\(ctx\) \? \{\} : \{ id: ctx\.user\.id \}\)/);
});

test("GitHub template archives never create links or write outside the cache", async () => {
  const root = mkdtempSync(join(tmpdir(), "dashild-template-archive-"));
  try {
    const source = join(root, "source");
    const destination = join(root, "cache");
    mkdirSync(source);
    mkdirSync(destination);
    writeFileSync(join(source, "template.json"), "{}", "utf8");
    symlinkSync("/etc/passwd", join(source, "escape"));

    const archive = join(root, "template.tgz");
    await tar.create(
      { file: archive, cwd: source, gzip: true },
      ["template.json", "escape"],
    );

    await extractTemplateArchive(archive, destination);

    assert.equal(existsSync(join(destination, "template.json")), true);
    assert.equal(existsSync(join(destination, "escape")), false);

    const parentTraversal = join(root, "traversal.tgz");
    writeFileSync(join(root, "outside.txt"), "secret", "utf8");
    await tar.create(
      {
        file: parentTraversal,
        cwd: source,
        gzip: true,
        preservePaths: true,
      },
      ["../outside.txt"],
    );

    await assert.rejects(
      () => extractTemplateArchive(parentTraversal, destination),
      /TAR_ENTRY_ERROR|\.\./,
    );
    assert.equal(existsSync(join(root, "escape.txt")), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("shop template uses a staff allowlist instead of allow-all policies", () => {
  const source = readFileSync(
    new URL("../../templates/shop/src/dashild/policies.ts", import.meta.url),
    "utf8",
  );

  assert.match(source, /DASHILD_STAFF_EMAILS/);
  assert.match(source, /allowed\.includes\(email\)/);
  assert.match(source, /staff\(ctx\) \? \{\} : null/);
  assert.doesNotMatch(source, /can: \{ create: \(\) => true/);
});

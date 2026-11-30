import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { blogTemplate } from "../src/templates/blog.js";

test("blog template enforces author attribution and moderation ownership", () => {
  const source = blogTemplate.files.get("src/dashild/policies.ts");
  assert.ok(source);

  assert.match(source, /const authorIsSelf =/);
  assert.match(source, /create: authorIsSelf/);
  assert.match(source, /authorValue\(values\) === ctx\.user\.id/);
  assert.match(source, /create: isAdmin/);
  assert.match(source, /scope: \(ctx\) => \(isAdmin\(ctx\) \? \{\} : \{ id: ctx\.user\.id \}\)/);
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

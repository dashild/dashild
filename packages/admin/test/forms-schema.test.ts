import assert from "node:assert/strict";
import { test } from "node:test";

import type { FieldDefinition, ResourceDefinition } from "@dashild/core";

import { buildFormSchema } from "../src/forms/schema.js";

function resource(fields: FieldDefinition[]): ResourceDefinition {
  return {
    model: "Post",
    navigation: { label: "Posts", slug: "posts" },
    table: { columns: [] },
    form: { fields },
  };
}

test("required text and relation fields report localized required errors", () => {
  const fields: FieldDefinition[] = [
    { field: "title", type: "text", rules: { required: true } },
    {
      field: "author",
      type: "relation",
      relation: "author",
      rules: { required: true },
    },
  ];

  const invalid = buildFormSchema(resource(fields), "en").safeParse({
    title: "",
    author: "",
  });
  assert.equal(invalid.success, false);
  if (invalid.success) return;
  const messages = Object.fromEntries(
    invalid.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
  );
  assert.equal(messages.title, "This field is required.");
  assert.equal(messages.author, "This field is required.");

  const localized = buildFormSchema(resource(fields), "es").safeParse({
    title: "",
    author: "",
  });
  assert.equal(localized.success, false);
  if (localized.success) return;
  const localizedMessages = Object.fromEntries(
    localized.error.issues.map((issue) => [
      String(issue.path[0]),
      issue.message,
    ]),
  );
  assert.equal(localizedMessages.title, "Este campo es obligatorio.");
  assert.equal(localizedMessages.author, "Este campo es obligatorio.");
});

test("multiple relation keeps string arrays and optional text normalizes to null", () => {
  const parsed = buildFormSchema(
    resource([
      {
        field: "users",
        type: "relation",
        relation: "users",
        multiple: true,
      },
      { field: "body", type: "textarea" },
    ]),
    "en",
  ).safeParse({ users: ["u1", "u2"], body: "" });

  assert.equal(parsed.success, true);
  if (!parsed.success) return;
  assert.deepEqual(parsed.data, { users: ["u1", "u2"], body: null });
});

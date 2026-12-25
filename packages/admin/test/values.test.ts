import assert from "node:assert/strict";
import { test } from "node:test";

import type { FieldDefinition } from "@dashild/core";

import {
  formatDateTimeLocal,
  initialFormValue,
  parseDateTimeLocal,
  prepareSubmitValues,
  valuesEqual,
} from "../src/forms/values.js";

const field = (
  type: FieldDefinition["type"],
  overrides: Partial<FieldDefinition> = {},
): FieldDefinition => ({
  field: "value",
  type,
  ...overrides,
});

test("defaults apply on create but never materialize over stored null on edit", () => {
  const number = field("number", { default: 10 });
  const boolean = field("boolean", { default: true });
  const text = field("text", { default: "fallback" });

  assert.equal(initialFormValue(number, undefined, "create"), "10");
  assert.equal(initialFormValue(boolean, undefined, "create"), true);
  assert.equal(initialFormValue(text, undefined, "create"), "fallback");

  assert.equal(initialFormValue(number, null, "edit", "UTC"), "");
  assert.equal(initialFormValue(boolean, null, "edit", "UTC"), null);
  assert.equal(initialFormValue(text, null, "edit", "UTC"), "");
});

test("stored 0, false and empty string remain distinguishable on edit", () => {
  assert.equal(initialFormValue(field("number"), 0, "edit"), "0");
  assert.equal(initialFormValue(field("boolean"), false, "edit"), false);
  assert.equal(initialFormValue(field("text"), "", "edit"), "");
  assert.equal(initialFormValue(field("number"), 0, "edit"), "0");
});

test("datetime keeps seconds and converts wall time using the panel timezone", () => {
  assert.equal(
    formatDateTimeLocal("2026-12-25T12:34:56.000Z", "UTC"),
    "2026-12-25T12:34:56",
  );
  assert.equal(
    formatDateTimeLocal("2026-12-25T12:34:56.000Z", "Europe/Madrid"),
    "2026-12-25T13:34:56",
  );
  assert.equal(
    parseDateTimeLocal("2026-12-25T13:34:56", "Europe/Madrid"),
    "2026-12-25T12:34:56.000Z",
  );
  assert.equal(
    parseDateTimeLocal("2026-07-01T13:34:56", "Europe/Madrid"),
    "2026-07-01T11:34:56.000Z",
  );
});

test("prepareSubmitValues sends only changed fields on edit and preserves exact values", () => {
  const fields = [
    field("text", { field: "name" }),
    field("number", { field: "price" }),
    field("boolean", { field: "active" }),
    field("datetime", { field: "startsAt" }),
    field("relation", { field: "owner", multiple: false }),
  ];
  const initial = {
    name: "",
    price: "0",
    active: null,
    startsAt: "2026-12-25T12:34:56",
    owner: "u1",
  };
  const current = { ...initial, name: "Ana" };
  const parsed = {
    name: "Ana",
    price: "0",
    active: null,
    startsAt: "2026-12-25T12:34:56",
    owner: "u1",
  };

  const patch = prepareSubmitValues(
    fields,
    parsed,
    current,
    initial,
    "edit",
    "UTC",
  );
  assert.deepEqual(patch, { name: "Ana" });

  assert.deepEqual(
    prepareSubmitValues(
      fields,
      { ...parsed, startsAt: "2026-12-25T12:34:57" },
      { ...initial, startsAt: "2026-12-25T12:34:57" },
      initial,
      "edit",
      "UTC",
    ),
    { startsAt: "2026-12-25T12:34:57.000Z" },
  );

  assert.deepEqual(
    prepareSubmitValues(
      fields,
      parsed,
      current,
      initial,
      "create",
      "UTC",
    ),
    { ...parsed, startsAt: "2026-12-25T12:34:56.000Z" },
  );
});

test("tristate nullable booleans keep null, false and true distinct", () => {
  const tristate = field("boolean", { tristate: true });
  assert.equal(initialFormValue(tristate, undefined, "create"), null);
  assert.equal(initialFormValue(tristate, null, "edit"), null);
  assert.equal(initialFormValue(tristate, false, "edit"), false);
  assert.equal(initialFormValue(tristate, true, "edit"), true);

  const initial = { enabled: null };
  assert.deepEqual(
    prepareSubmitValues(
      [{ field: "enabled", type: "boolean", tristate: true }],
      { enabled: false },
      { enabled: false },
      initial,
      "edit",
    ),
    { enabled: false },
  );
  assert.deepEqual(
    prepareSubmitValues(
      [{ field: "enabled", type: "boolean", tristate: true }],
      { enabled: null },
      { enabled: null },
      initial,
      "edit",
    ),
    {},
  );
});

test("valuesEqual compares arrays and nested plain values", () => {
  assert.equal(valuesEqual(["a", "b"], ["a", "b"]), true);
  assert.equal(valuesEqual(["a"], ["a", "b"]), false);
  assert.equal(valuesEqual({ a: 1 }, { a: 1 }), true);
  assert.equal(valuesEqual(0, "0"), false);
  assert.equal(valuesEqual(null, ""), false);
});

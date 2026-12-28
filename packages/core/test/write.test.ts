/**
 * Especificación de la escritura.
 *
 * Sin Prisma: se prueba la validación autoritativa, la whitelist del formulario
 * y la conversión a datos de Prisma (`toDb`, relaciones, defaults).
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  mappingContext,
  type DashildMetadata,
  type FieldMetadata,
  type ModelMetadata,
  type ResourceDefinition,
} from "../src/index.js";
import {
  formatPrismaError,
  parseWriteInput as parseWrite,
} from "../src/server.js";

const field = (overrides: Partial<FieldMetadata>): FieldMetadata => ({
  name: "sample",
  type: "String",
  kind: "scalar",
  isRequired: true,
  isList: false,
  isId: false,
  isUnique: false,
  isReadOnly: false,
  hasDefaultValue: false,
  ...overrides,
});

const model: ModelMetadata = {
  name: "User",
  fields: [
    field({ name: "id", nativeType: "Uuid", isId: true, isReadOnly: true }),
    field({ name: "name" }),
    field({ name: "email" }),
    field({ name: "role", type: "Role", kind: "enum", hasDefaultValue: true }),
    field({ name: "balance", type: "Decimal", hasDefaultValue: true }),
    field({ name: "bigNumber", type: "BigInt", hasDefaultValue: true }),
    field({ name: "metadata", type: "Json", isRequired: false }),
    field({ name: "bio", nativeType: "Text", isRequired: false }),
    field({ name: "contactEmail", isRequired: false }),
    field({ name: "isActive", type: "Boolean", hasDefaultValue: true }),
    field({ name: "organizationId", isReadOnly: true }),
    field({
      name: "organization",
      type: "Organization",
      kind: "object",
      isRequired: true,
      relationName: "OrganizationToUser",
      relationFromFields: ["organizationId"],
    }),
    field({ name: "createdAt", type: "DateTime", hasDefaultValue: true }),
  ],
};

const metadata: DashildMetadata = {
  formatVersion: 1,
  schemaPath: "/tmp/schema.prisma",
  models: [model],
  enums: [{ name: "Role", values: ["ADMIN", "USER"] }],
};

const resource: ResourceDefinition = {
  model: "User",
  navigation: { label: "Users", slug: "users" },
  table: { columns: [] },
  form: {
    fields: [
      { field: "name", type: "text", rules: { required: true, min: 2 } },
      { field: "email", type: "email", rules: { required: true } },
      { field: "role", type: "select" },
      { field: "balance", type: "number" },
      { field: "bigNumber", type: "number" },
      { field: "metadata", type: "json" },
      { field: "bio", type: "textarea" },
      { field: "contactEmail", type: "email" },
      { field: "isActive", type: "boolean" },
      {
        field: "organization",
        type: "relation",
        relation: "organization",
        display: "name",
        rules: { required: true },
      },
    ],
  },
};

const context = mappingContext(metadata, "es");

test("create: valida, convierte y conecta la relación", () => {
  const result = parseWrite(resource, model, context, {
    name: "Ana",
    email: "ana@test.com",
    role: "ADMIN",
    balance: "10.50",
    bigNumber: "900",
    metadata: '{"theme":"dark"}',
    bio: "",
    isActive: true,
    organization: "org-1",
  }, "create");

  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.deepEqual(result.data, {
    name: "Ana",
    email: "ana@test.com",
    role: "ADMIN",
    balance: "10.50",
    bigNumber: 900n,
    metadata: { theme: "dark" },
    bio: null,
    isActive: true,
    organization: { connect: { id: "org-1" } },
  });

  assert.equal(typeof result.data.bigNumber, "bigint");
});

test("create: reglas del recurso y campos obligatorios", () => {
  const result = parseWrite(resource, model, context, {
    name: "A",
    email: "no-es-email",
    organization: "",
  }, "create");

  assert.equal(result.ok, false);
  if (result.ok) return;

  assert.match(result.fieldErrors.name?.[0] ?? "", /Mínimo 2/);
  assert.match(result.fieldErrors.email?.[0] ?? "", /email/);
  assert.match(result.fieldErrors.organization?.[0] ?? "", /Selecciona/);
});

test("whitelist: un campo fuera del formulario no se escribe", () => {
  const result = parseWrite(resource, model, context, {
    name: "Ana",
    email: "ana@test.com",
    organization: "org-1",
    id: "inyectado",
    organizationId: "otra-org",
    createdAt: "2020-01-01",
  }, "create");

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal("id" in result.data, false);
  assert.equal("organizationId" in result.data, false);
  assert.equal("createdAt" in result.data, false);
});

test("update: parcial, vacío desconecta la relación", () => {
  const partial = parseWrite(resource, model, context, { name: "Ana" }, "update");
  assert.equal(partial.ok, true);
  if (partial.ok) assert.deepEqual(partial.data, { name: "Ana" });

  const disconnect = parseWrite(
    resource,
    model,
    context,
    { organization: "" },
    "update",
  );
  assert.equal(disconnect.ok, true);
  if (disconnect.ok) {
    assert.deepEqual(disconnect.data, {
      organization: { disconnect: true },
    });
  }
});

test("create: requerido con default se omite (lo pone la base)", () => {
  const result = parseWrite(resource, model, context, {
    name: "Ana",
    email: "ana@test.com",
    organization: "org-1",
    isActive: "",
  }, "create");

  assert.equal(result.ok, true);
  if (result.ok) assert.equal("isActive" in result.data, false);
});

test("errores de Prisma: P2002 por campo, P2025 y P2003", () => {
  assert.deepEqual(
    formatPrismaError({ code: "P2002", meta: { target: ["email"] } }, "es"),
    { fieldErrors: { email: ["Este valor ya está en uso."] } },
  );

  assert.deepEqual(formatPrismaError({ code: "P2025" }, "es"), {
    fieldErrors: {},
    message: "El registro ya no existe.",
  });

  assert.match(
    formatPrismaError({ code: "P2003" }, "es").message ?? "",
    /relacionado/,
  );
});

// ---------------------------------------------------------------------------
// Numeric resource fields
// ---------------------------------------------------------------------------

const numericModel: ModelMetadata = {
  name: "Booking",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "durationMinutes", type: "Int" }),
    field({ name: "priceCents", type: "Int" }),
    field({ name: "optionalCount", type: "Int", isRequired: false }),
    field({ name: "weight", type: "Float", isRequired: false }),
    field({ name: "deposit", type: "Decimal", isRequired: false }),
    field({ name: "bigCount", type: "BigInt", isRequired: false }),
  ],
};

const numericMetadata: DashildMetadata = {
  formatVersion: 1,
  schemaPath: "/tmp/schema.prisma",
  models: [numericModel],
  enums: [],
};

const numericResource: ResourceDefinition = {
  model: "Booking",
  navigation: { label: "Bookings", slug: "bookings" },
  table: { columns: [] },
  form: {
    fields: [
      {
        field: "durationMinutes",
        type: "number",
        rules: { required: true, min: 5, max: 60 },
      },
      { field: "priceCents", type: "number", rules: { required: true } },
      { field: "optionalCount", type: "number" },
      { field: "weight", type: "number" },
      {
        field: "deposit",
        type: "number",
        rules: { min: 5, max: 60 },
      },
      {
        field: "bigCount",
        type: "number",
        rules: { min: 5, max: 60 },
      },
    ],
  },
};

const numericContext = mappingContext(numericMetadata);

test("number: form strings become numbers and bounds compare magnitude", () => {
  const created = parseWrite(
    numericResource,
    numericModel,
    numericContext,
    { durationMinutes: "30", priceCents: "1500" },
    "create",
  );
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.data.durationMinutes, 30);
  assert.equal(created.data.priceCents, 1500);

  const direct = parseWrite(
    numericResource,
    numericModel,
    numericContext,
    { durationMinutes: 30, priceCents: 1500 },
    "create",
  );
  assert.equal(direct.ok, true);
  if (direct.ok) {
    assert.equal(direct.data.durationMinutes, 30);
    assert.equal(direct.data.priceCents, 1500);
  }

  const atBounds = parseWrite(
    numericResource,
    numericModel,
    numericContext,
    { durationMinutes: "5", priceCents: "0" },
    "create",
  );
  assert.equal(atBounds.ok, true);
  if (atBounds.ok) assert.equal(atBounds.data.priceCents, 0);

  const upperBound = parseWrite(
    numericResource,
    numericModel,
    numericContext,
    { durationMinutes: "60", priceCents: "1" },
    "create",
  );
  assert.equal(upperBound.ok, true);

  const tooSmall = parseWrite(
    numericResource,
    numericModel,
    numericContext,
    { durationMinutes: "4", priceCents: "1" },
    "create",
  );
  assert.equal(tooSmall.ok, false);
  if (!tooSmall.ok) assert.match(tooSmall.fieldErrors.durationMinutes?.[0] ?? "", /5/);

  const tooLarge = parseWrite(
    numericResource,
    numericModel,
    numericContext,
    { durationMinutes: "61", priceCents: "1" },
    "create",
  );
  assert.equal(tooLarge.ok, false);
  if (!tooLarge.ok) assert.match(tooLarge.fieldErrors.durationMinutes?.[0] ?? "", /60/);
});

test("number: zero is preserved and blanks are not normalized to zero", () => {
  const zero = parseWrite(
    numericResource,
    numericModel,
    numericContext,
    { durationMinutes: "0", priceCents: "0" },
    "create",
  );
  // Zero is below the min rule, so the failure proves it was parsed as 0,
  // not rejected as an empty string.
  assert.equal(zero.ok, false);
  if (!zero.ok) assert.match(zero.fieldErrors.durationMinutes?.[0] ?? "", /5/);

  const created = parseWrite(
    numericResource,
    numericModel,
    numericContext,
    {
      durationMinutes: "30",
      priceCents: "1500",
      optionalCount: "",
      weight: "   ",
      deposit: "",
      bigCount: "",
    },
    "create",
  );
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.data.optionalCount, null);
  assert.equal(created.data.weight, null);
  assert.equal(created.data.deposit, null);
  assert.equal(created.data.bigCount, null);

  const updated = parseWrite(
    numericResource,
    numericModel,
    numericContext,
    { optionalCount: "" },
    "update",
  );
  assert.equal(updated.ok, true);
  if (updated.ok) {
    assert.equal(updated.data.optionalCount, null);
    assert.equal("durationMinutes" in updated.data, false);
  }
});

test("number: Int rejects fractions and invalid input; other numeric types keep their mapping", () => {
  const fractional = parseWrite(
    numericResource,
    numericModel,
    numericContext,
    { durationMinutes: "30.5", priceCents: "1" },
    "create",
  );
  assert.equal(fractional.ok, false);
  if (!fractional.ok) {
    assert.match(fractional.fieldErrors.durationMinutes?.[0] ?? "", /integer|entero/i);
  }

  const invalid = parseWrite(
    numericResource,
    numericModel,
    numericContext,
    { durationMinutes: "abc", priceCents: "1" },
    "create",
  );
  assert.equal(invalid.ok, false);

  const requiredBlank = parseWrite(
    numericResource,
    numericModel,
    numericContext,
    { durationMinutes: "   ", priceCents: "1" },
    "create",
  );
  assert.equal(requiredBlank.ok, false);

  const decimals = parseWrite(
    numericResource,
    numericModel,
    numericContext,
    {
      durationMinutes: "30",
      priceCents: "1",
      deposit: "30",
      bigCount: "30",
    },
    "create",
  );
  assert.equal(decimals.ok, true);
  if (decimals.ok) {
    assert.equal(decimals.data.deposit, "30");
    assert.equal(decimals.data.bigCount, 30n);
  }

  const decimalTooLarge = parseWrite(
    numericResource,
    numericModel,
    numericContext,
    {
      durationMinutes: "30",
      priceCents: "1",
      deposit: "61",
    },
    "create",
  );
  assert.equal(decimalTooLarge.ok, false);
  if (!decimalTooLarge.ok) {
    assert.match(decimalTooLarge.fieldErrors.deposit?.[0] ?? "", /60/);
  }
});

test("update: clearing nullable nonnumeric fields persists null; omitted fields stay unchanged", () => {
  const cleared = parseWrite(
    resource,
    model,
    context,
    { bio: "", contactEmail: "" },
    "update",
  );
  assert.equal(cleared.ok, true);
  if (cleared.ok) {
    assert.deepEqual(cleared.data, { bio: null, contactEmail: null });
  }

  const explicitNull = parseWrite(
    resource,
    model,
    context,
    { bio: null, contactEmail: null },
    "update",
  );
  assert.equal(explicitNull.ok, true);
  if (explicitNull.ok) {
    assert.deepEqual(explicitNull.data, { bio: null, contactEmail: null });
  }

  const omitted = parseWrite(
    resource,
    model,
    context,
    { name: "Ana" },
    "update",
  );
  assert.equal(omitted.ok, true);
  if (omitted.ok) {
    assert.deepEqual(omitted.data, { name: "Ana" });
    assert.equal("bio" in omitted.data, false);
    assert.equal("contactEmail" in omitted.data, false);
  }

  const replaced = parseWrite(
    resource,
    model,
    context,
    { bio: "New note" },
    "update",
  );
  assert.equal(replaced.ok, true);
  if (replaced.ok) assert.deepEqual(replaced.data, { bio: "New note" });
});

test("update: required fields reject explicit null and empty strings", () => {
  const nullName = parseWrite(
    resource,
    model,
    context,
    { name: null },
    "update",
  );
  assert.equal(nullName.ok, false);
  if (!nullName.ok) assert.ok(nullName.fieldErrors.name);

  const nullEmail = parseWrite(
    resource,
    model,
    context,
    { email: null },
    "update",
  );
  assert.equal(nullEmail.ok, false);
  if (!nullEmail.ok) assert.ok(nullEmail.fieldErrors.email);

  const blankName = parseWrite(
    resource,
    model,
    context,
    { name: "" },
    "update",
  );
  assert.equal(blankName.ok, false);
  if (!blankName.ok) assert.ok(blankName.fieldErrors.name);

  const valid = parseWrite(
    resource,
    model,
    context,
    { name: "Ana", email: "ana@test.com" },
    "update",
  );
  assert.equal(valid.ok, true);
});

test("create: required missing fields use localized required/select messages (es/en)", () => {
  for (const [locale, required, select] of [
    ["es", "Este campo es obligatorio.", "Selecciona una opción."],
    ["en", "This field is required.", "Select an option."],
  ] as const) {
    const localized = mappingContext(metadata, locale);
    const missing = parseWrite(
      resource,
      model,
      localized,
      { email: "ana@test.com" },
      "create",
    );
    assert.equal(missing.ok, false);
    if (missing.ok) continue;
    assert.deepEqual(missing.fieldErrors.name, [required]);
    assert.deepEqual(missing.fieldErrors.organization, [select]);
    assert.equal(missing.fieldErrors.email, undefined);

    const numericMissing = parseWrite(
      numericResource,
      numericModel,
      mappingContext(numericMetadata, locale),
      {},
      "create",
    );
    assert.equal(numericMissing.ok, false);
    if (numericMissing.ok) continue;
    assert.deepEqual(numericMissing.fieldErrors.durationMinutes, [required]);
    assert.deepEqual(numericMissing.fieldErrors.priceCents, [required]);
  }
});

test("update: required null/blank use localized messages; omitted fields stay optional", () => {
  for (const [locale, required, select] of [
    ["es", "Este campo es obligatorio.", "Selecciona una opción."],
    ["en", "This field is required.", "Select an option."],
  ] as const) {
    const localized = mappingContext(metadata, locale);
    const invalid = parseWrite(
      resource,
      model,
      localized,
      { name: "", email: null, organization: null },
      "update",
    );
    assert.equal(invalid.ok, false);
    if (invalid.ok) continue;
    assert.deepEqual(invalid.fieldErrors.name, [required]);
    assert.deepEqual(invalid.fieldErrors.email, [required]);
    assert.deepEqual(invalid.fieldErrors.organization, [select]);

    const omitted = parseWrite(resource, model, localized, {}, "update");
    assert.equal(omitted.ok, true);
  }
});

test("create: empty optional fields keep their existing null behavior", () => {
  const result = parseWrite(
    resource,
    model,
    context,
    {
      name: "Ana",
      email: "ana@test.com",
      organization: "org-1",
      bio: "",
      contactEmail: "",
    },
    "create",
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.data.bio, null);
  assert.equal(result.data.contactEmail, null);
});

test("minorUnits: min/max rules are major units while stored values are minor units", () => {
  const minorResource: ResourceDefinition = {
    model: "Booking",
    navigation: { label: "Bookings", slug: "bookings" },
    table: { columns: [] },
    form: {
      fields: [
        {
          field: "priceCents",
          type: "number",
          rules: { required: true, min: 1, max: 100 },
          minorUnits: true,
        },
      ],
    },
  };
  const parse = (value: unknown) =>
    parseWrite(
      minorResource,
      numericModel,
      numericContext,
      { priceCents: value },
      "create",
    );

  for (const value of ["1250", "10000", 1250, 10000]) {
    const result = parse(value);
    assert.equal(result.ok, true, `expected ${String(value)} to pass`);
    if (result.ok) assert.equal(result.data.priceCents, 1250 === value || value === "1250" ? 1250 : 10000);
  }

  const below = parse("99");
  assert.equal(below.ok, false);
  if (!below.ok) assert.match(below.fieldErrors.priceCents?.[0] ?? "", /1/);

  const above = parse("10001");
  assert.equal(above.ok, false);
  if (!above.ok) assert.match(above.fieldErrors.priceCents?.[0] ?? "", /100/);
});

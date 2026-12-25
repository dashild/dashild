import assert from "node:assert/strict";
import { test } from "node:test";

import {
  definePolicies,
  matchLocale,
  type DashildMetadata,
  type FieldMetadata,
  type ModelMetadata,
  type ResourceDefinition,
} from "../src/index.js";
import { createDashildRuntime } from "../src/server.js";

test("matchLocale accepts language tags and rejects unsupported languages", () => {
  assert.equal(matchLocale("es"), "es");
  assert.equal(matchLocale("es-ES"), "es");
  assert.equal(matchLocale("en-US"), "en");
  assert.equal(matchLocale("fr-FR"), undefined);
  assert.equal(matchLocale(undefined), undefined);
});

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
  name: "Customer",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "email" }),
  ],
};

const metadata: DashildMetadata = {
  formatVersion: 1,
  schemaPath: "/tmp/schema.prisma",
  models: [model],
  enums: [],
};

const resource: ResourceDefinition = {
  model: "Customer",
  navigation: { label: { en: "Customers", es: "Clientes" }, slug: "customers" },
  table: { columns: [{ field: "email" }] },
  form: { fields: [{ field: "email", type: "email", rules: { required: true } }] },
  policy: { scope: "public" },
};

test("withLocale returns isolated locale views without mutating the base runtime", async () => {
  const prisma = {
    customer: {
      update: async (args: { data: Record<string, unknown> }) => args.data,
    },
  };
  const runtime = createDashildRuntime({
    prisma,
    metadata,
    resources: [resource],
    policies: definePolicies({
      resources: { Customer: { scope: () => ({}), can: { update: () => true } } },
    }),
    locale: "en",
  });

  const [base, spanish, french] = await Promise.all([
    runtime.save({ slug: "customers", id: "1", values: { email: "bad" } }, { id: "u1" }),
    runtime
      .withLocale("es")
      .save({ slug: "customers", id: "1", values: { email: "bad" } }, { id: "u1" }),
    runtime
      .withLocale("en")
      .save({ slug: "customers", id: "1", values: { email: "bad" } }, { id: "u1" }),
  ]);

  assert.match(base.fieldErrors?.email?.[0] ?? "", /valid email/i);
  assert.match(spanish.fieldErrors?.email?.[0] ?? "", /email/i);
  assert.match(spanish.fieldErrors?.email?.[0] ?? "", /válido/i);
  assert.match(french.fieldErrors?.email?.[0] ?? "", /valid email/i);

  // The base runtime keeps its default after concurrent localized views.
  const after = await runtime.save(
    { slug: "customers", id: "1", values: { email: "bad" } },
    { id: "u1" },
  );
  assert.match(after.fieldErrors?.email?.[0] ?? "", /valid email/i);
  assert.deepEqual(resource.navigation.label, {
    en: "Customers",
    es: "Clientes",
  });
});

test("runtime accepts nullable boolean values with tri-state payloads", async () => {
  const flagModel: ModelMetadata = {
    name: "Flag",
    fields: [
      field({ name: "id", isId: true, isReadOnly: true }),
      field({ name: "enabled", type: "Boolean", isRequired: false }),
    ],
  };
  const flagResource: ResourceDefinition = {
    model: "Flag",
    navigation: { label: "Flags", slug: "flags" },
    table: { columns: [{ field: "enabled", format: "badge" }] },
    form: {
      fields: [{ field: "enabled", type: "boolean", tristate: true }],
    },
    policy: { scope: "public" },
  };
  const writes: unknown[] = [];
  const runtime = createDashildRuntime({
    prisma: {
      flag: {
        findFirst: async () => ({ id: "1", enabled: false }),
        create: async (args: { data: unknown }) => {
          writes.push(args.data);
          return {};
        },
        update: async (args: { data: unknown }) => {
          writes.push(args.data);
          return {};
        },
      },
    },
    metadata: {
      formatVersion: 1,
      schemaPath: "/tmp/schema.prisma",
      models: [flagModel],
      enums: [],
    },
    resources: [flagResource],
    policies: definePolicies({
      resources: {
        Flag: {
          scope: () => ({}),
          can: { create: () => true, update: () => true },
        },
      },
    }),
  });

  await runtime.save({ slug: "flags", values: { enabled: null } }, { id: "u1" });
  await runtime.save(
    { slug: "flags", id: "1", values: { enabled: false } },
    { id: "u1" },
  );
  await runtime.save(
    { slug: "flags", id: "1", values: { enabled: null } },
    { id: "u1" },
  );
  assert.deepEqual(writes, [
    { enabled: null },
    { enabled: false },
    { enabled: null },
  ]);
});

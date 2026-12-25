import assert from "node:assert/strict";
import { test } from "node:test";

import {
  commonFieldOptions,
  defaultFormatLocale,
  definePolicies,
  matchLocale,
  registerLocaleMessages,
  resolveFormatLocale,
  resolveLocalized,
  translate,
  type DashildMetadata,
  type FieldMetadata,
  type ModelMetadata,
  type ResourceDefinition,
} from "../src/index.js";
import { createDashildRuntime } from "../src/server.js";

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

test("additional language catalogs can be registered without touching runtime", () => {
  registerLocaleMessages(
    "de",
    { "action.save": "Speichern", "shell.dashboard": "Übersicht" },
    "de-DE",
  );
  assert.equal(matchLocale("de-AT"), "de");
  assert.equal(translate("de", "action.save"), "Speichern");
  assert.equal(translate("de", "action.cancel"), "Cancel");
  assert.equal(defaultFormatLocale("de"), "de-DE");
  assert.equal(resolveFormatLocale("de", undefined), "de-DE");
});

test("resolveLocalized keeps strings and resolves maps with deterministic fallback", () => {
  assert.equal(resolveLocalized("Plain", "en"), "Plain");
  assert.equal(
    resolveLocalized({ en: "Customers", es: "Clientes" }, "es"),
    "Clientes",
  );
  assert.equal(
    resolveLocalized({ en: "Customers", es: "Clientes" }, "en"),
    "Customers",
  );
  assert.equal(
    resolveLocalized({ en: "Customers", es: "Clientes" }, undefined),
    "Customers",
  );
  assert.equal(
    resolveLocalized({ es: "Clientes" }, "en"),
    "Clientes",
  );
  assert.equal(
    resolveLocalized(
      { es: "Clientes", fr: "Clients" } as unknown as Partial<
        Record<"en" | "es", string>
      >,
      "fr" as never,
    ),
    "Clients",
  );
  assert.equal(resolveLocalized(undefined, "en", "Fallback"), "Fallback");
});

test("resolveFormatLocale separates regional formatting from the UI language", () => {
  assert.equal(resolveFormatLocale("es"), "es-ES");
  assert.equal(resolveFormatLocale("en"), "en-US");
  assert.equal(resolveFormatLocale("en", "es-ES"), "es-ES");
  assert.equal(resolveFormatLocale("es", "en-GB"), "en-GB");
  assert.equal(resolveFormatLocale(undefined, undefined), "en-US");
});

test("common field options use the regional format locale for currency formatting", () => {
  const us = commonFieldOptions("currency", { only: ["USD"] }, "en");
  const fr = commonFieldOptions(
    "currency",
    { only: ["USD"] },
    "en",
    undefined,
    "fr-FR",
  );
  assert.equal(us[0]?.value, "USD");
  assert.equal(fr[0]?.value, "USD");
  assert.notEqual(us[0]?.label, fr[0]?.label);
});

const statusModel: ModelMetadata = {
  name: "Ticket",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "state", type: "TicketState", kind: "enum" }),
  ],
};

const metadata: DashildMetadata = {
  formatVersion: 1,
  schemaPath: "/tmp/schema.prisma",
  models: [statusModel],
  enums: [{ name: "TicketState", values: ["OPEN", "CLOSED"] }],
};

const resource: ResourceDefinition = {
  model: "Ticket",
  navigation: { label: { en: "Tickets", es: "Tickets ES" }, slug: "tickets" },
  table: {
    columns: [
      {
        field: "state",
        label: { en: "State", es: "Estado" },
        format: "badge",
        labels: { OPEN: { en: "Open", es: "Abierto" } },
      },
    ],
    filters: [
      {
        field: "state",
        type: "enum",
        label: { en: "State", es: "Estado" },
        optionLabels: { OPEN: { en: "Open", es: "Abierto" } },
      },
    ],
  },
  form: {
    fields: [
      {
        field: "state",
        type: "select",
        label: { en: "State", es: "Estado" },
        optionLabels: { OPEN: { en: "Open", es: "Abierto" } },
      },
    ],
  },
  policy: { scope: "public" },
};

test("enum options in forms and filters use optionLabels without changing stored values", async () => {
  const runtime = createDashildRuntime({
    prisma: { ticket: { findMany: async () => [] } },
    metadata,
    resources: [resource],
    policies: definePolicies({
      resources: { Ticket: { scope: () => ({}) } },
    }),
    locale: "es",
  });

  const form = await runtime.formOptions(resource, { id: "u1" });
  assert.deepEqual(form.state, [
    { value: "OPEN", label: "Abierto" },
    { value: "CLOSED", label: "CLOSED" },
  ]);

  const filters = await runtime.filterOptions(resource, { id: "u1" });
  assert.deepEqual(filters.state, [
    { value: "OPEN", label: "Abierto" },
    { value: "CLOSED", label: "CLOSED" },
  ]);
});

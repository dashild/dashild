import assert from "node:assert/strict";
import { test } from "node:test";

import type {
  DashildMetadata,
  FieldMetadata,
  ModelMetadata,
  ResourceDefinition,
} from "../src/index.js";
import { buildListQuery, normalizeListParams } from "../src/server.js";

const field = (overrides: Partial<FieldMetadata> = {}): FieldMetadata => ({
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
  name: "Appointment",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "reason" }),
    field({ name: "startsAt", type: "DateTime" }),
  ],
};
const metadata: DashildMetadata = {
  formatVersion: 1,
  schemaPath: "/tmp/schema.prisma",
  models: [model],
  enums: [],
};
const resource: ResourceDefinition = {
  model: "Appointment",
  navigation: { label: "Appointments", slug: "appointments" },
  table: {
    columns: [],
    filters: [
      { field: "startsAt", type: "date", presets: ["today", "last30"] },
    ],
  },
  form: { fields: [] },
};

test("date filter turns a date-only value into a day range (DateTime safe)", () => {
  const params = normalizeListParams(resource, { startsAt: "2026-12-17" });
  const query = buildListQuery(resource, model, params, {
    timezone: "UTC",
    now: new Date("2026-12-17T12:00:00Z"),
  });
  const condition = query.where.startsAt as { gte: Date; lt: Date };
  assert.equal(condition.gte.toISOString(), "2026-12-17T00:00:00.000Z");
  assert.equal(condition.lt.toISOString(), "2026-12-18T00:00:00.000Z");
});

test("date presets resolve deterministically in the configured timezone", () => {
  const params = normalizeListParams(resource, { startsAt: "today" });
  const query = buildListQuery(resource, model, params, {
    timezone: "Europe/Madrid",
    now: new Date("2026-12-17T10:00:00Z"),
  });
  const condition = query.where.startsAt as { gte: Date; lt: Date };
  assert.equal(condition.gte.toISOString(), "2026-12-16T23:00:00.000Z");
  assert.equal(condition.lt.toISOString(), "2026-12-17T23:00:00.000Z");

  const last30 = normalizeListParams(resource, { startsAt: "last30" });
  const range = buildListQuery(resource, model, last30, {
    timezone: "UTC",
    now: new Date("2026-12-17T10:00:00Z"),
  }).where.startsAt as { gte: Date; lt: Date };
  assert.equal(range.lt.toISOString(), "2026-12-18T00:00:00.000Z");
  assert.equal(range.gte.toISOString(), "2026-11-18T00:00:00.000Z");
});

test("dateRange accepts from/to parameters and emits gte/lte", () => {
  const rangeResource: ResourceDefinition = {
    ...resource,
    table: {
      columns: [],
      filters: [{ field: "startsAt", type: "dateRange" }],
    },
  };
  const params = normalizeListParams(rangeResource, {
    startsAtFrom: "2026-12-01",
    startsAtTo: "2026-12-31",
  });
  assert.equal(params.filters[0]?.type, "dateRange");
  const query = buildListQuery(rangeResource, model, params, {
    timezone: "UTC",
  });
  const condition = query.where.startsAt as { gte: Date; lte: Date };
  assert.equal(condition.gte.toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(condition.lte.toISOString(), "2026-12-31T23:59:59.999Z");
});

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  definePolicies,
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

const service: ModelMetadata = {
  name: "Service",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "name" }),
    field({ name: "organizationId", isRequired: false, isReadOnly: true }),
    field({
      name: "staff",
      type: "Staff",
      kind: "object",
      isList: true,
      relationName: "StaffToService",
    }),
  ],
};

const staff: ModelMetadata = {
  name: "Staff",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "name" }),
    field({ name: "organizationId", isRequired: false, isReadOnly: true }),
    field({
      name: "services",
      type: "Service",
      kind: "object",
      isList: true,
      relationName: "StaffToService",
    }),
  ],
};

const metadata: DashildMetadata = {
  formatVersion: 1,
  schemaPath: "/tmp/schema.prisma",
  provider: "postgresql",
  models: [service, staff],
  enums: [],
};

const staffResource: ResourceDefinition = {
  model: "Staff",
  navigation: { label: "Staff", slug: "staff" },
  table: { columns: [{ field: "name" }] },
  form: { fields: [{ field: "name", type: "text" }] },
  policy: { scope: "organization" },
};

const serviceResource: ResourceDefinition = {
  model: "Service",
  navigation: { label: "Services", slug: "services" },
  table: { columns: [{ field: "name" }] },
  form: { fields: [{ field: "name", type: "text" }] },
  policy: { scope: "organization" },
};

function assertUniqueWhere(where: unknown, id: string) {
  const value = where as Record<string, unknown>;
  assert.equal(value.id, id, "unique id must stay at the top level");
}

test("scoped save, remove and relationAction keep the unique id top-level", async () => {
  const calls: { op: string; where: unknown }[] = [];
  const prisma = {
    staff: {
      findFirst: async (args: { where?: unknown }) => {
        calls.push({ op: "staff.findFirst", where: args.where });
        return { id: "staff-1", name: "Ana", organizationId: "org-a" };
      },
      findMany: async () => [{ id: "service-1" }],
      update: async (args: { where?: unknown; data?: unknown }) => {
        assertUniqueWhere(args.where, "staff-1");
        calls.push({ op: "staff.update", where: args.where });
        return { id: "staff-1" };
      },
      delete: async (args: { where?: unknown }) => {
        assertUniqueWhere(args.where, "staff-1");
        calls.push({ op: "staff.delete", where: args.where });
        return {};
      },
    },
    service: {
      findFirst: async (args: { where?: unknown }) => {
        calls.push({ op: "service.findFirst", where: args.where });
        return { id: "service-1" };
      },
      update: async (args: { where?: unknown }) => {
        assertUniqueWhere(args.where, "service-1");
        calls.push({ op: "service.update", where: args.where });
        return { id: "service-1" };
      },
    },
  };

  const runtime = createDashildRuntime({
    prisma,
    metadata,
    resources: [staffResource, serviceResource],
    policies: definePolicies({
      resources: {
        Staff: {
          scope: (ctx) => ({ organizationId: ctx.organizationId }),
          can: { update: () => true, delete: () => true },
        },
        Service: {
          scope: (ctx) => ({ organizationId: ctx.organizationId }),
          can: { update: () => true },
        },
      },
    }),
  });

  const user = { id: "u1", organizationId: "org-a" };

  const saved = await runtime.save(
    { slug: "staff", id: "staff-1", values: { name: "Ana" } },
    user,
  );
  assert.equal(saved.ok, true);
  const removed = await runtime.remove({ slug: "staff", id: "staff-1" }, user);
  assert.equal(removed.ok, true);
  calls.length = 0;
  const attached = await runtime.relationAction(
    {
      parentSlug: "staff",
      relation: "services",
      operation: "attach",
      parentId: "staff-1",
      childId: "service-1",
    },
    user,
  );
  assert.equal(attached.ok, true);
  assert.ok(calls.some((entry) => entry.op === "staff.update"));
  assert.ok(calls.some((entry) => entry.op === "service.findFirst"));
});

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  definePolicies,
  type DashildMetadata,
  type FieldMetadata,
  type ModelMetadata,
  type ResourceDefinition,
} from "../src/index.js";
import { createDashildRuntime, PolicyDeniedError } from "../src/server.js";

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

const customerModel: ModelMetadata = {
  name: "Customer",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "name" }),
    field({ name: "status" }),
  ],
};

const customerResource: ResourceDefinition = {
  model: "Customer",
  navigation: { label: "Customers", slug: "customers" },
  table: { columns: [{ field: "name" }] },
  form: {
    fields: [
      { field: "name", type: "text" },
      { field: "status", type: "text" },
    ],
  },
  policy: { scope: "public" },
};

test("save authorizes the final value after hook transformation", async () => {
  const updates: unknown[] = [];
  const prisma = {
    customer: {
      findFirst: async () => ({ id: "c1", name: "Ana", status: "allowed" }),
      update: async (args: unknown) => {
        updates.push(args);
        return {};
      },
    },
  };
  const runtime = createDashildRuntime({
    prisma,
    metadata: {
      formatVersion: 1,
      schemaPath: "/tmp/schema.prisma",
      models: [customerModel],
      enums: [],
    },
    resources: [customerResource],
    policies: definePolicies({
      resources: {
        Customer: {
          scope: () => ({}),
          can: {
            update: (_ctx, values) => values?.status === "allowed",
          },
        },
      },
    }),
    hooks: {
      Customer: {
        beforeSave: ({ values }) => ({
          ...values,
          status: values.status === "trap" ? "blocked" : "allowed",
        }),
      },
    },
  });

  const denied = await runtime.save(
    { slug: "customers", id: "c1", values: { status: "trap" } },
    { id: "u1" },
  );
  assert.equal(denied.ok, false);
  assert.equal(updates.length, 0);

  const allowed = await runtime.save(
    { slug: "customers", id: "c1", values: { status: "raw" } },
    { id: "u1" },
  );
  assert.equal(allowed.ok, true);
  assert.equal(updates.length, 1);
});

test("runAction authorizes parsed/form-normalized action values", async () => {
  const calls: unknown[] = [];
  const actionResource: ResourceDefinition = {
    ...customerResource,
    table: {
      columns: [{ field: "name" }],
      actions: [
        {
          name: "refund",
          requires: "refund",
          form: [{ field: "currency", type: "currency" }],
        },
      ],
    },
  };
  const runtime = createDashildRuntime({
    prisma: { customer: { findMany: async () => [], count: async () => 0 } },
    metadata: {
      formatVersion: 1,
      schemaPath: "/tmp/schema.prisma",
      models: [customerModel],
      enums: [],
    },
    resources: [actionResource],
    policies: definePolicies({
      resources: {
        Customer: {
          scope: () => ({}),
          can: {
            refund: (_ctx, values) => values?.currency === "EUR",
          },
        },
      },
    }),
    actions: {
      Customer: {
        refund: async ({ values }) => {
          calls.push(values);
          return { ok: true };
        },
      },
    },
  });

  const result = await runtime.runAction(
    { slug: "customers", name: "refund", values: { currency: "eur" } },
    { id: "u1" },
  );
  assert.equal(result.ok, true);
  assert.deepEqual(calls, [{ currency: "EUR" }]);
});

const organizationModel: ModelMetadata = {
  name: "Organization",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "name" }),
  ],
};

const membershipModel: ModelMetadata = {
  name: "Membership",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "title" }),
    field({ name: "organizationId", isReadOnly: true }),
    field({
      name: "organization",
      type: "Organization",
      kind: "object",
      relationName: "OrganizationToMembership",
      relationFromFields: ["organizationId"],
    }),
  ],
};

const organizationResource: ResourceDefinition = {
  model: "Organization",
  navigation: { label: "Organizations", slug: "organizations" },
  table: { columns: [{ field: "name" }] },
  form: { fields: [] },
  policy: { scope: "organization" },
};

const membershipResource: ResourceDefinition = {
  model: "Membership",
  navigation: { label: "Memberships", slug: "memberships" },
  table: {
    columns: [
      { field: "title" },
      { field: "organization", display: "name" },
    ],
  },
  form: { fields: [] },
  policy: { scope: "public" },
};

test("include relations are sanitized against the related resource policy", async () => {
  const organizationQueries: unknown[] = [];
  const prisma = {
    membership: {
      findMany: async () => [
        {
          id: "m1",
          title: "Own",
          organizationId: "org-a",
          organization: { id: "org-a", name: "Acme" },
        },
        {
          id: "m2",
          title: "Other",
          organizationId: "org-b",
          organization: { id: "org-b", name: "Secret" },
        },
      ],
      count: async () => 2,
    },
    organization: {
      findMany: async (args: unknown) => {
        organizationQueries.push(args);
        return [{ id: "org-a" }];
      },
    },
  };
  const runtime = createDashildRuntime({
    prisma,
    metadata: {
      formatVersion: 1,
      schemaPath: "/tmp/schema.prisma",
      models: [organizationModel, membershipModel],
      enums: [],
    },
    resources: [organizationResource, membershipResource],
    policies: definePolicies({
      resources: {
        Organization: {
          scope: () => ({ id: "org-a" }),
          can: { list: () => true, view: () => true },
        },
        Membership: { scope: () => ({}) },
      },
    }),
  });

  const result = await runtime.list(membershipResource, {}, { id: "u1" });
  const first = result.rows[0]?.organization as { display?: unknown } | null;
  assert.equal(first?.display, "Acme");
  assert.equal(result.rows[1]?.organization, null);
  assert.equal(organizationQueries.length, 1);
  assert.match(JSON.stringify(organizationQueries[0]), /org-a/);
});

test("save rejects editable relations whose target has no resource/policy", async () => {
  const created: unknown[] = [];
  const itemModel: ModelMetadata = {
    name: "Item",
    fields: [
      field({ name: "id", isId: true, isReadOnly: true }),
      field({ name: "name" }),
      field({ name: "organizationId", isReadOnly: true }),
      field({
        name: "organization",
        type: "Organization",
        kind: "object",
        relationName: "OrganizationToItem",
        relationFromFields: ["organizationId"],
      }),
    ],
  };
  const itemResource: ResourceDefinition = {
    ...membershipResource,
    model: "Item",
    navigation: { label: "Items", slug: "items" },
    table: { columns: [{ field: "name" }] },
    form: {
      fields: [
        { field: "name", type: "text" },
        {
          field: "organization",
          type: "relation",
          relation: "organization",
          display: "name",
        },
      ],
    },
  };
  const runtime = createDashildRuntime({
    prisma: {
      item: {
        create: async (args: unknown) => {
          created.push(args);
          return {};
        },
      },
    },
    metadata: {
      formatVersion: 1,
      schemaPath: "/tmp/schema.prisma",
      models: [organizationModel, itemModel],
      enums: [],
    },
    resources: [itemResource],
    policies: definePolicies({
      resources: {
        Item: {
          scope: () => ({}),
          can: { create: () => true },
        },
      },
    }),
  });

  const result = await runtime.save(
    { slug: "items", values: { name: "X", organization: "org-a" } },
    { id: "u1" },
  );
  assert.equal(result.ok, false);
  assert.ok(result.fieldErrors?.organization);
  assert.equal(created.length, 0);
});

test("runtime.client fallback client fails closed for unmanaged models and scoped creates", async () => {
  const created: unknown[] = [];
  const prisma = {
    customer: {
      create: async (args: unknown) => {
        created.push(args);
        return {};
      },
      findMany: async (args: unknown) => [args],
      update: async (args: unknown) => args,
    },
    other: {
      findMany: async () => [],
    },
  };
  const metadata: DashildMetadata = {
    formatVersion: 1,
    schemaPath: "/tmp/schema.prisma",
    models: [
      customerModel,
      { name: "Other", fields: [field({ name: "id", isId: true })] },
    ],
    enums: [],
  };
  const runtime = createDashildRuntime({
    prisma,
    metadata,
    resources: [
      {
        ...customerResource,
        policy: { scope: "organization" },
      },
    ],
    policies: definePolicies({
      resources: {
        Customer: {
          scope: (ctx) => ({ organizationId: ctx.organizationId ?? "org-a" }),
        },
      },
    }),
  });
  const user = { id: "u1", organizationId: "org-a" };
  const client = runtime.client(user) as {
    customer: {
      findMany: (args?: unknown) => Promise<unknown[]>;
      create: (args: unknown) => Promise<unknown>;
      update: (args: unknown) => Promise<unknown>;
    };
    other: { findMany: () => Promise<unknown[]> };
  };

  assert.throws(() => client.other, PolicyDeniedError);
  await assert.rejects(
    client.customer.create({ data: { name: "X" } }),
    PolicyDeniedError,
  );
  const rows = (await client.customer.findMany({ where: { name: "X" } })) as Array<{
    where?: unknown;
  }>;
  assert.match(JSON.stringify(rows[0]?.where), /org-a/);

  const allowedRuntime = createDashildRuntime({
    prisma,
    metadata,
    resources: [{ ...customerResource, policy: { scope: "organization" } }],
    policies: definePolicies({
      resources: {
        Customer: {
          scope: () => ({ organizationId: "org-a" }),
          can: { create: (_ctx, values) => values?.name === "Ana" },
        },
      },
    }),
  });
  const allowedClient = allowedRuntime.client(user) as {
    customer: { create: (args: unknown) => Promise<unknown> };
  };
  await assert.rejects(
    allowedClient.customer.create({ data: { name: "Other" } }),
    PolicyDeniedError,
  );
  await allowedClient.customer.create({ data: { name: "Ana" } });
  assert.equal(created.length, 1);
});

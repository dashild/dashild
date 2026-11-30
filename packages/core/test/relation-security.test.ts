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

const organization: ModelMetadata = {
  name: "Organization",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "name" }),
  ],
};

const item: ModelMetadata = {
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

const metadata: DashildMetadata = {
  formatVersion: 1,
  schemaPath: "/tmp/schema.prisma",
  models: [organization, item],
  enums: [],
};

const organizationResource: ResourceDefinition = {
  model: "Organization",
  navigation: { label: "Organizations", slug: "organizations" },
  table: { columns: [] },
  form: { fields: [] },
  policy: { scope: "organization" },
};

const itemResource: ResourceDefinition = {
  model: "Item",
  navigation: { label: "Items", slug: "items" },
  table: { columns: [] },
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
  policy: { scope: "organization" },
};

test("save rejects a relation id outside the related resource scope", async () => {
  const created: unknown[] = [];
  const prisma = {
    organization: {
      findMany: async (args: { where?: unknown }) =>
        JSON.stringify(args.where ?? {}).includes("org-a")
          ? [{ id: "org-a" }]
          : [],
    },
    item: {
      create: async (args: { data: unknown }) => {
        created.push(args.data);
        return args.data;
      },
    },
  };

  const runtime = createDashildRuntime({
    prisma,
    metadata,
    resources: [organizationResource, itemResource],
    policies: definePolicies({
      resources: {
        Organization: { scope: () => ({ id: "org-a" }) },
        Item: {
          scope: () => ({}),
          can: { create: () => true, update: () => true },
        },
      },
    }),
  });

  const denied = await runtime.save(
    { slug: "items", values: { name: "Cross tenant", organization: "org-b" } },
    { id: "user-1" },
  );

  assert.equal(denied.ok, false);
  assert.match(denied.fieldErrors?.organization?.[0] ?? "", /outside your scope/);
  assert.equal(created.length, 0);

  const allowed = await runtime.save(
    { slug: "items", values: { name: "Own tenant", organization: "org-a" } },
    { id: "user-1" },
  );

  assert.equal(allowed.ok, true);
  assert.deepEqual(created, [
    { name: "Own tenant", organization: { connect: { id: "org-a" } } },
  ]);
});

const bundle: ModelMetadata = {
  name: "Bundle",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "name" }),
    field({
      name: "items",
      type: "Item",
      kind: "object",
      isList: true,
      relationName: "BundleToItem",
    }),
  ],
};

const itemWithBundles: ModelMetadata = {
  ...item,
  fields: [
    ...item.fields,
    field({
      name: "bundles",
      type: "Bundle",
      kind: "object",
      isList: true,
      relationName: "BundleToItem",
    }),
  ],
};

const organizationWithItems: ModelMetadata = {
  ...organization,
  fields: [
    ...organization.fields,
    field({
      name: "items",
      type: "Item",
      kind: "object",
      isList: true,
      relationName: "OrganizationToItem",
    }),
  ],
};

const bundleResource: ResourceDefinition = {
  model: "Bundle",
  navigation: { label: "Bundles", slug: "bundles" },
  table: { columns: [] },
  form: { fields: [] },
  policy: { scope: "organization" },
};

test("relationAction validates the parent and child ends", async () => {
  const parentUpdate: unknown[] = [];
  const childUpdate: unknown[] = [];
  const prisma = {
    organization: {
      findFirst: async (args: { where?: unknown }) => {
        const where = JSON.stringify(args.where ?? {});
        if (where.includes("org-b")) return null;
        return where.includes("org-a") ? { id: "org-a" } : null;
      },
    },
    item: {
      findFirst: async (args: { where?: unknown }) => {
        const where = JSON.stringify(args.where ?? {});
        if (where.includes("item-b")) return null;
        return where.includes("item-a") ? { id: "item-a" } : null;
      },
      update: async (args: unknown) => {
        childUpdate.push(args);
        return {};
      },
    },
    bundle: {
      update: async (args: unknown) => {
        parentUpdate.push(args);
        return {};
      },
    },
  };

  const runtime = createDashildRuntime({
    prisma,
    metadata: {
      ...metadata,
      models: [organizationWithItems, itemWithBundles, bundle],
    },
    resources: [
      { ...organizationResource, policy: { scope: "organization" } },
      itemResource,
      bundleResource,
    ],
    policies: definePolicies({
      resources: {
        Organization: {
          scope: () => ({ id: "org-a" }),
          can: { update: () => true },
        },
        Item: {
          scope: () => ({ id: "item-a" }),
          can: { update: () => true },
        },
        Bundle: {
          scope: () => ({ id: "bundle-a" }),
          can: { update: () => true },
        },
      },
    }),
  });

  const crossParent = await runtime.relationAction(
    {
      parentSlug: "organizations",
      parentId: "org-b",
      relation: "items",
      childId: "item-a",
      operation: "associate",
    },
    { id: "user-1" },
  );
  assert.equal(crossParent.ok, false);
  assert.equal(childUpdate.length, 0);

  const crossChild = await runtime.relationAction(
    {
      parentSlug: "bundles",
      parentId: "bundle-a",
      relation: "items",
      childId: "item-b",
      operation: "attach",
    },
    { id: "user-1" },
  );
  assert.equal(crossChild.ok, false);
  assert.equal(parentUpdate.length, 0);

  const validParent = await runtime.relationAction(
    {
      parentSlug: "organizations",
      parentId: "org-a",
      relation: "items",
      childId: "item-a",
      operation: "associate",
    },
    { id: "user-1" },
  );
  assert.equal(validParent.ok, true);
  assert.equal(childUpdate.length, 1);

  const validChild = await runtime.relationAction(
    {
      parentSlug: "bundles",
      parentId: "bundle-a",
      relation: "items",
      childId: "item-a",
      operation: "attach",
    },
    { id: "user-1" },
  );
  assert.equal(validChild.ok, true);
  assert.equal(parentUpdate.length, 1);
});

test("save coerces Int relation ids before the scope check", async () => {
  const intOrganization: ModelMetadata = {
    name: "Team",
    fields: [
      field({ name: "id", type: "Int", isId: true, isReadOnly: true }),
      field({ name: "name" }),
    ],
  };
  const intMember: ModelMetadata = {
    name: "Member",
    fields: [
      field({ name: "id", isId: true, isReadOnly: true }),
      field({ name: "name" }),
      field({ name: "teamId", type: "Int", isReadOnly: true }),
      field({
        name: "team",
        type: "Team",
        kind: "object",
        relationName: "TeamToMember",
        relationFromFields: ["teamId"],
      }),
    ],
  };
  const calls: unknown[] = [];
  const prisma = {
    team: {
      findMany: async (args: unknown) => {
        calls.push(args);
        return [{ id: 1 }];
      },
    },
    member: {
      create: async (args: { data: unknown }) => args.data,
    },
  };

  const runtime = createDashildRuntime({
    prisma,
    metadata: {
      ...metadata,
      models: [intOrganization, intMember],
    },
    resources: [
      {
        model: "Team",
        navigation: { label: "Teams", slug: "teams" },
        table: { columns: [] },
        form: { fields: [] },
        policy: { scope: "team" },
      },
      {
        model: "Member",
        navigation: { label: "Members", slug: "members" },
        table: { columns: [] },
        form: {
          fields: [
            { field: "name", type: "text" },
            {
              field: "team",
              type: "relation",
              relation: "team",
              display: "name",
            },
          ],
        },
        policy: { scope: "team" },
      },
    ],
    policies: definePolicies({
      resources: {
        Team: { scope: () => ({ id: 1 }) },
        Member: {
          scope: () => ({}),
          can: { create: () => true },
        },
      },
    }),
  });

  const result = await runtime.save(
    { slug: "members", values: { name: "Ana", team: "1" } },
    { id: "user-1" },
  );

  assert.equal(result.ok, true);
  assert.match(JSON.stringify(calls[0]), /"in":\[1\]/);
});

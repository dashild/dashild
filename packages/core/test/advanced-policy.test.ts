import assert from "node:assert/strict";
import { test } from "node:test";

import {
  definePolicies,
  type CurrentUser,
  type DashildMetadata,
  type FieldMetadata,
  type ModelMetadata,
  type ResourceDefinition,
} from "../src/index.js";
import {
  buildListQuery,
  canPerform,
  createDashildRuntime,
  resolvePolicy,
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

const user: CurrentUser = { id: "u1", organizationId: "org-a", roles: ["USER"] };

const docModel: ModelMetadata = {
  name: "Doc",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "ownerId" }),
    field({ name: "organizationId" }),
    field({ name: "title" }),
    field({
      name: "tags",
      type: "Tag",
      kind: "object",
      isList: true,
      relationName: "DocTags",
    }),
  ],
};

const tagModel: ModelMetadata = {
  name: "Tag",
  fields: [field({ name: "id", isId: true, isReadOnly: true }), field({ name: "name" })],
};

const metadata: DashildMetadata = {
  formatVersion: 1,
  schemaPath: "/tmp/schema.prisma",
  models: [docModel, tagModel],
  enums: [],
};

const resource: ResourceDefinition = {
  model: "Doc",
  navigation: { label: "Docs", slug: "docs" },
  table: {
    columns: [{ field: "title" }],
    filters: [{ field: "tags", type: "relation" }],
  },
  form: { fields: [{ field: "title", type: "text" }] },
  policy: { scope: "org" },
};

test("async scope resolves and global authorization adapter gates operations", async () => {
  const policies = definePolicies<CurrentUser>({
    authorize: async (request) => request.operation !== "delete",
    resources: {
      Doc: {
        scope: async (ctx) => ({ organizationId: ctx.organizationId }),
        can: { update: () => true },
      },
    },
  });
  const resolved = await resolvePolicy(resource, policies, user);
  assert.equal(resolved.ok, true);
  if (!resolved.ok) return;
  assert.deepEqual(resolved.policy.where, { organizationId: "org-a" });
  assert.equal(await canPerform(resolved.policy, "update"), true);
  assert.equal(await canPerform(resolved.policy, "delete"), false);
});

test("record-level predicates protect view, update and delete after scope", async () => {
  const writes: string[] = [];
  const rows = [
    { id: "d1", ownerId: "u1", organizationId: "org-a", title: "Mine" },
    { id: "d2", ownerId: "u2", organizationId: "org-a", title: "Other" },
  ];
  const prisma = {
    doc: {
      findFirst: async (args: { where?: unknown }) => {
        const where = args.where as {
          AND?: Array<Record<string, unknown>>;
          id?: string;
          organizationId?: string;
        };
        const id =
          where?.id ??
          where?.AND?.find((entry) => typeof entry.id === "string")?.id;
        return rows.find((row) => row.id === id) ?? null;
      },
      update: async (args: { where: unknown }) => {
        writes.push("update");
        return args.where;
      },
      delete: async (args: { where: unknown }) => {
        writes.push("delete");
        return args.where;
      },
    },
  };
  const runtime = createDashildRuntime({
    prisma,
    metadata,
    resources: [resource],
    policies: definePolicies({
      resources: {
        Doc: {
          scope: () => ({ organizationId: "org-a" }),
          can: { update: () => true, delete: () => true },
          canRecord: {
            view: (ctx, record) => record.ownerId === ctx.user.id,
            update: (ctx, record) => record.ownerId === ctx.user.id,
            delete: (ctx, record) => record.ownerId === ctx.user.id,
          },
        },
      },
    }),
  });

  const own = await runtime.record(resource, "d1", user);
  assert.ok(own);
  assert.equal(await runtime.record(resource, "d2", user), null);

  const deniedUpdate = await runtime.save(
    { slug: "docs", id: "d2", values: { title: "Nope" } },
    user,
  );
  assert.equal(deniedUpdate.ok, false);
  const deniedDelete = await runtime.remove(
    { slug: "docs", id: "d2" },
    user,
  );
  assert.equal(deniedDelete.ok, false);
  assert.equal(writes.length, 0);

  const allowedUpdate = await runtime.save(
    { slug: "docs", id: "d1", values: { title: "Yes" } },
    user,
  );
  assert.equal(allowedUpdate.ok, true);
  const allowedDelete = await runtime.remove(
    { slug: "docs", id: "d1" },
    user,
  );
  assert.equal(allowedDelete.ok, true);
  assert.deepEqual(writes, ["update", "delete"]);
});

test("list filters support m2o and list relations with relation predicates", () => {
  const listResource: ResourceDefinition = {
    ...resource,
    table: {
      columns: [{ field: "title" }],
      filters: [{ field: "tags", type: "relation" }],
    },
  };
  const query = buildListQuery(
    listResource,
    docModel,
    {
      page: 1,
      perPage: 25,
      sort: null,
      direction: "desc",
      search: null,
      filters: [{ field: "tags", type: "relation", value: "tag-1" }],
    },
  );
  assert.deepEqual(query.where, { tags: { some: { id: "tag-1" } } });
});

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  definePolicies,
  type CurrentUser,
  type DashildMetadata,
  type FieldMetadata,
  type ModelMetadata,
  type RelationEditorDefinition,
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

const staffModel: ModelMetadata = {
  name: "Staff",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "name" }),
    field({ name: "organizationId" }),
    field({
      name: "services",
      type: "StaffService",
      kind: "object",
      isList: true,
      isRequired: false,
      relationName: "StaffServices",
    }),
  ],
};

const staffServiceModel: ModelMetadata = {
  name: "StaffService",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "staffId" }),
    field({ name: "serviceId" }),
    field({ name: "price", type: "Int" }),
    field({ name: "order", type: "Int" }),
    field({ name: "active", type: "Boolean", isRequired: false }),
    field({ name: "note", isRequired: false }),
    field({
      name: "staff",
      type: "Staff",
      kind: "object",
      relationName: "StaffServices",
      relationFromFields: ["staffId"],
    }),
    field({
      name: "service",
      type: "Service",
      kind: "object",
      relationName: "ServiceStaff",
      relationFromFields: ["serviceId"],
    }),
  ],
};

const serviceModel: ModelMetadata = {
  name: "Service",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "name" }),
    field({ name: "organizationId" }),
  ],
};

const metadata: DashildMetadata = {
  formatVersion: 1,
  schemaPath: "/tmp/schema.prisma",
  models: [staffModel, staffServiceModel, serviceModel],
  enums: [],
};

const editor: RelationEditorDefinition = {
  relation: "services",
  pivotModel: "StaffService",
  childRelation: "service",
  label: { en: "Services", es: "Servicios" },
  fields: [
    { field: "price", type: "number", rules: { required: true } },
    { field: "order", type: "number", rules: { required: true } },
    { field: "active", type: "boolean", tristate: true },
    { field: "note", type: "text" },
  ],
  orderBy: "order",
  searchable: ["note"],
  pageSize: 2,
};

const staffResource: ResourceDefinition = {
  model: "Staff",
  navigation: { label: "Staff", slug: "staff" },
  table: { columns: [{ field: "name" }] },
  form: { fields: [] },
  relations: [editor],
  policy: { scope: "organization" },
};

const staffServiceResource: ResourceDefinition = {
  model: "StaffService",
  navigation: { label: "Staff services", slug: "staff-services" },
  table: { columns: [] },
  form: { fields: [] },
  policy: { scope: "organization" },
};

const serviceResource: ResourceDefinition = {
  model: "Service",
  navigation: { label: "Services", slug: "services" },
  table: { columns: [{ field: "name" }] },
  form: { fields: [] },
  policy: { scope: "organization" },
};

function fakePrisma() {
  let counter = 100;
  let tables: Record<string, Array<Record<string, unknown>>> = {
    staff: [
      { id: "staff-a", name: "Ana", organizationId: "org-a" },
      { id: "staff-b", name: "Beto", organizationId: "org-b" },
    ],
    service: [
      { id: "s1", name: "Cut", organizationId: "org-a" },
      { id: "s2", name: "Color", organizationId: "org-a" },
      { id: "s3", name: "Secret", organizationId: "org-b" },
    ],
    staffService: [
      {
        id: "ps-1",
        staffId: "staff-a",
        serviceId: "s1",
        price: 100,
        order: 0,
        active: false,
        note: "first",
      },
      {
        id: "ps-b",
        staffId: "staff-b",
        serviceId: "s3",
        price: 200,
        order: 0,
        active: true,
        note: "other",
      },
    ],
  };

  // Prisma 7 rejects `{ not: null }` on a required scalar (D1 regression).
  function assertNoNullNot(where: unknown): void {
    if (!where || typeof where !== "object") return;
    const condition = where as Record<string, unknown>;
    for (const [key, value] of Object.entries(condition)) {
      if (key === "AND" || key === "OR") {
        if (Array.isArray(value)) value.forEach(assertNoNullNot);
        continue;
      }
      if (value && typeof value === "object" && !Array.isArray(value)) {
        const filter = value as Record<string, unknown>;
        if ("not" in filter && filter.not === null) {
          throw new Error("Argument `not` must not be null");
        }
      }
    }
  }

  function matches(row: Record<string, unknown>, where: unknown): boolean {
    if (!where || typeof where !== "object") return true;
    const condition = where as Record<string, unknown>;
    for (const [key, expected] of Object.entries(condition)) {
      if (key === "AND") {
        if (
          !Array.isArray(expected) ||
          !expected.every((entry) => matches(row, entry))
        ) {
          return false;
        }
        continue;
      }
      if (key === "OR") {
        if (
          !Array.isArray(expected) ||
          !expected.some((entry) => matches(row, entry))
        ) {
          return false;
        }
        continue;
      }
      const value = row[key];
      if (expected && typeof expected === "object" && !Array.isArray(expected)) {
        const filter = expected as Record<string, unknown>;
        if ("in" in filter) {
          const list = Array.isArray(filter.in) ? filter.in : [];
          if (!list.some((entry) => String(entry) === String(value))) {
            return false;
          }
          continue;
        }
        if ("not" in filter) {
          if (String(filter.not) === String(value)) return false;
          continue;
        }
        if ("notIn" in filter) {
          const list = Array.isArray(filter.notIn) ? filter.notIn : [];
          if (list.some((entry) => String(entry) === String(value))) {
            return false;
          }
          continue;
        }
        if ("contains" in filter) {
          const needle = String(filter.contains ?? "").toLowerCase();
          if (!String(value ?? "").toLowerCase().includes(needle)) {
            return false;
          }
          continue;
        }
        if ("equals" in filter) {
          if (String(filter.equals) !== String(value)) return false;
          continue;
        }
      }
      if (value !== expected && String(value) !== String(expected)) {
        return false;
      }
    }
    return true;
  }

  function hydrate(
    tableName: string,
    row: Record<string, unknown>,
    args: Record<string, unknown>,
  ) {
    const include = args.include as Record<string, unknown> | undefined;
    if (!include) return { ...row };
    const copy = { ...row };
    if (tableName === "staffService" && include.service) {
      copy.service =
        tables.service?.find((entry) => entry.id === row.serviceId) ?? null;
    }
    return copy;
  }

  function delegate(tableName: string) {
    return {
      async findMany(args: Record<string, unknown> = {}) {
        assertNoNullNot(args.where);
        const rows = (tables[tableName] ?? []).filter((row) =>
          matches(row, args.where),
        );
        return rows
          .slice(Number(args.skip ?? 0))
          .slice(0, args.take === undefined ? undefined : Number(args.take))
          .map((row) => hydrate(tableName, row, args));
      },
      async findFirst(args: Record<string, unknown> = {}) {
        assertNoNullNot(args.where);
        const row = (tables[tableName] ?? []).find((entry) =>
          matches(entry, args.where),
        );
        return row ? hydrate(tableName, row, args) : null;
      },
      async count(args: Record<string, unknown> = {}) {
        assertNoNullNot(args.where);
        return (tables[tableName] ?? []).filter((row) =>
          matches(row, args.where),
        ).length;
      },
      async create(args: { data: Record<string, unknown> }) {
        const row = {
          id: args.data.id ?? `${tableName}-${counter++}`,
          ...args.data,
        };
        tables[tableName] = [...(tables[tableName] ?? []), row];
        return { ...row };
      },
      async update(args: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) {
        // Prisma 7 requires a unique field at the top level of WhereUniqueInput.
        if (!args.where || !("id" in args.where)) {
          throw new Error("WhereUniqueInput needs a top-level id");
        }
        const rows = [...(tables[tableName] ?? [])];
        const index = rows.findIndex((row) => matches(row, args.where));
        if (index < 0) throw new Error("P2025");
        rows[index] = { ...rows[index], ...args.data };
        tables[tableName] = rows;
        return { ...rows[index] };
      },
      async delete(args: { where: Record<string, unknown> }) {
        // Prisma 7 requires a unique field at the top level of WhereUniqueInput.
        if (!args.where || !("id" in args.where)) {
          throw new Error("WhereUniqueInput needs a top-level id");
        }
        const rows = [...(tables[tableName] ?? [])];
        const index = rows.findIndex((row) => matches(row, args.where));
        if (index < 0) throw new Error("P2025");
        const [removed] = rows.splice(index, 1);
        tables[tableName] = rows;
        return removed;
      },
    };
  }

  const prisma = {
    staff: delegate("staff"),
    service: delegate("service"),
    staffService: delegate("staffService"),
    async $transaction<T>(callback: (tx: unknown) => Promise<T>) {
      const snapshot = structuredClone(tables);
      try {
        return await callback(prisma);
      } catch (error) {
        tables = snapshot;
        throw error;
      }
    },
  };

  return {
    prisma,
    rows: (table: string) => tables[table] ?? [],
  };
}

function makeRuntime(
  options: {
    pivotCanUpdate?: (ctx: unknown, values?: Record<string, unknown>) => boolean;
    mutations?: Record<string, (input: any) => Promise<{ ok: boolean; message?: string }>>;
  } = {},
) {
  const fake = fakePrisma();
  const runtime = createDashildRuntime<CurrentUser>({
    prisma: fake.prisma,
    metadata,
    resources: [
      staffResource,
      staffServiceResource,
      serviceResource,
    ],
    policies: definePolicies({
      resources: {
        Staff: {
          scope: (ctx) => ({ organizationId: ctx.organizationId }),
          can: {
            update: () => true,
            "relation.delete": () => true,
          },
        },
        StaffService: {
          scope: (ctx) => ({
            staffId: ctx.organizationId === "org-a" ? "staff-a" : "staff-b",
          }),
          can: {
            create: () => true,
            update: options.pivotCanUpdate ?? (() => true),
            delete: () => true,
          },
        },
        Service: {
          scope: (ctx) => ({ organizationId: ctx.organizationId }),
          can: { update: () => true },
        },
      },
    }),
    relationMutations: options.mutations as never,
  });
  return { runtime, fake };
}

const userA: CurrentUser = { id: "u-a", organizationId: "org-a" };
const userB: CurrentUser = { id: "u-b", organizationId: "org-b" };

test("relationEditor works with a required child FK (no not: null filter)", async () => {
  const { runtime } = makeRuntime();
  const data = await runtime.relationEditor(
    staffResource,
    "staff-a",
    "services",
    userA,
  );
  assert.equal(data.total, 1);
  assert.deepEqual(
    data.candidates.map((option) => option.value),
    ["s2"],
  );
});

test("relationEditor lists pivot rows, child display, candidates and pagination", async () => {
  const { runtime } = makeRuntime();
  const data = await runtime.relationEditor(
    staffResource,
    "staff-a",
    "services",
    userA,
    { page: 1, perPage: 1, search: "first" },
  );
  assert.equal(data.total, 1);
  assert.equal(data.page, 1);
  assert.equal(data.perPage, 1);
  assert.equal(data.rows.length, 1);
  assert.equal(data.rows[0]?.id, "ps-1");
  assert.equal(data.rows[0]?.child?.display, "Cut");
  assert.deepEqual(data.rows[0]?.values, {
    price: 100,
    order: 0,
    active: false,
    note: "first",
  });
  assert.deepEqual(
    data.candidates.map((option) => option.value),
    ["s2"],
  );
  assert.deepEqual(data.capabilities, {
    create: true,
    attach: true,
    update: true,
    reorder: true,
    delete: true,
    detach: true,
  });

  await assert.rejects(
    runtime.relationEditor(staffResource, "staff-b", "services", userA),
    PolicyDeniedError,
  );
});

test("default relation mutation creates, updates, reorders and deletes in one transaction", async () => {
  const { runtime, fake } = makeRuntime();

  const created = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [
        {
          op: "create",
          childId: "s2",
          values: { price: 50, order: 1, active: null, note: "new" },
        },
      ],
    },
    userA,
  );
  assert.equal(created.ok, true);
  const newRow = fake
    .rows("staffService")
    .find((row) => row.serviceId === "s2");
  assert.ok(newRow);
  assert.equal(newRow?.active, null);
  assert.equal(newRow?.staffId, "staff-a");

  const updated = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [
        {
          op: "update",
          id: String(newRow!.id),
          values: { price: 60, active: false },
        },
      ],
    },
    userA,
  );
  assert.equal(updated.ok, true);
  assert.equal(
    fake.rows("staffService").find((row) => row.id === newRow!.id)?.price,
    60,
  );
  assert.equal(
    fake.rows("staffService").find((row) => row.id === newRow!.id)?.active,
    false,
  );

  const reordered = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [
        { op: "reorder", ids: [String(newRow!.id), "ps-1"] },
      ],
    },
    userA,
  );
  assert.equal(reordered.ok, true);
  assert.equal(
    fake.rows("staffService").find((row) => row.id === newRow!.id)?.order,
    0,
  );
  assert.equal(
    fake.rows("staffService").find((row) => row.id === "ps-1")?.order,
    1,
  );

  const deleted = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [{ op: "delete", id: String(newRow!.id) }],
    },
    userA,
  );
  assert.equal(deleted.ok, true);
  assert.equal(
    fake.rows("staffService").some((row) => row.id === newRow!.id),
    false,
  );
});

test("mutation rejects cross-tenant child and respects operation permissions", async () => {
  const { runtime, fake } = makeRuntime();
  const cross = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [
        { op: "create", childId: "s3", values: { price: 10, order: 0 } },
      ],
    },
    userA,
  );
  assert.equal(cross.ok, false);
  assert.equal(fake.rows("staffService").length, 2);

  const deniedFake = fakePrisma();
  const restrictedStaffResource: ResourceDefinition = {
    ...staffResource,
    relations: [
      {
        ...editor,
        permissions: { delete: "manageServices" },
      },
    ],
  };
  const restricted = createDashildRuntime<CurrentUser>({
    prisma: deniedFake.prisma,
    metadata,
    resources: [
      restrictedStaffResource,
      staffServiceResource,
      serviceResource,
    ],
    policies: definePolicies({
      resources: {
        Staff: {
          scope: (ctx) => ({ organizationId: ctx.organizationId }),
          can: { update: () => true, manageServices: () => false },
        },
        StaffService: {
          scope: () => ({ staffId: "staff-a" }),
          can: { create: () => true, update: () => true, delete: () => true },
        },
        Service: {
          scope: (ctx) => ({ organizationId: ctx.organizationId }),
          can: { update: () => true },
        },
      },
    }),
  });
  const deniedDelete = await restricted.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [{ op: "delete", id: "ps-1" }],
    },
    userA,
  );
  assert.equal(deniedDelete.ok, false);
  assert.equal(
    deniedFake.rows("staffService").some((row) => row.id === "ps-1"),
    true,
  );
  const caps = await restricted.relationEditor(
    restrictedStaffResource,
    "staff-a",
    "services",
    userA,
  );
  assert.equal(caps.capabilities.delete, false);
  assert.equal(caps.capabilities.update, true);
});

test("custom handlers are transactional: ok:false, thrown errors and shared tx writes roll back", async () => {
  const { runtime, fake } = makeRuntime({
    mutations: {
      "Staff.services": async ({ writer }: any) => {
        await writer.create({
          childId: "s2",
          values: { price: 10, order: 2 },
        });
        return { ok: false, message: "business reject" };
      },
    },
  });
  const rejected = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [
        { op: "create", childId: "s2", values: { price: 10, order: 2 } },
      ],
    },
    userA,
  );
  assert.equal(rejected.ok, false);
  assert.equal(rejected.message, "business reject");
  assert.equal(fake.rows("staffService").length, 2);

  const thrown = makeRuntime({
    mutations: {
      "Staff.services": async ({ writer }: any) => {
        await writer.update({ id: "ps-1", values: { price: 5 } });
        throw new Error("domain boom");
      },
    },
  });
  const failed = await thrown.runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [{ op: "update", id: "ps-1", values: { price: 5 } }],
    },
    userA,
  );
  assert.equal(failed.ok, false);
  assert.equal(failed.message, "domain boom");
  assert.equal(
    thrown.fake.rows("staffService").find((row) => row.id === "ps-1")?.price,
    100,
  );

  const rawTx = makeRuntime({
    mutations: {
      "Staff.services": async ({ context }: any) => {
        await context.tx.staffService.create({
          data: {
            id: "raw-row",
            staffId: "staff-a",
            serviceId: "s2",
            price: 1,
            order: 9,
          },
        });
        return { ok: false, message: "raw reject" };
      },
    },
  });
  const rawResult = await rawTx.runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [{ op: "create", childId: "s2", values: { price: 1, order: 9 } }],
    },
    userA,
  );
  assert.equal(rawResult.ok, false);
  assert.equal(
    rawTx.fake.rows("staffService").some((row) => row.id === "raw-row"),
    false,
  );
});

test("writer authorizes final handler values and rolls back on denial", async () => {
  const { runtime, fake } = makeRuntime({
    pivotCanUpdate: (_ctx, values) =>
      typeof values?.price !== "number" || values.price <= 500,
    mutations: {
      "Staff.services": async ({ writer }: any) => {
        await writer.update({ id: "ps-1", values: { price: 999 } });
        return { ok: true };
      },
    },
  });
  const result = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [{ op: "update", id: "ps-1", values: { price: 999 } }],
    },
    userA,
  );
  assert.equal(result.ok, false);
  assert.match(result.message ?? "", /access|denied|acceso/i);
  assert.equal(
    fake.rows("staffService").find((row) => row.id === "ps-1")?.price,
    100,
  );
});

test("CSV import for a relation uses the mutation contract and rolls back invalid batches", async () => {
  const { runtime, fake } = makeRuntime();
  const ok = await runtime.relationImportCsv(
    staffResource,
    "staff-a",
    "services",
    "childId,price,order,note\ns2,70,2,csv\n",
    userA,
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.imported, 1);
  assert.equal(fake.rows("staffService").length, 3);

  const bad = await runtime.relationImportCsv(
    staffResource,
    "staff-a",
    "services",
    "childId,price,order,note\ns2,80,3,valid\ns3,90,4,forbidden\n",
    userA,
  );
  assert.equal(bad.ok, false);
  assert.equal(bad.imported, 0);
  assert.equal(
    fake.rows("staffService").some((row) => row.note === "valid"),
    false,
  );
});

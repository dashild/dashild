import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { after, before, beforeEach, test } from "node:test";

import { PrismaPg } from "@prisma/adapter-pg";
import {
  createDashildRuntime,
  PolicyDeniedError,
  type RelationMutationHandler,
} from "@dashild/core/server";
import type { CurrentUser } from "@dashild/core";

import {
  createRelationPolicies,
  relationEditorDefinition,
  relationMetadata,
  relationResources,
  staffResource,
} from "./fixtures/relation/definitions";
import {
  MISSING_DB_MESSAGE,
  testDbConfig,
  type TestDbConfig,
} from "./helpers";

interface RelationDelegate {
  create(args: { data: Record<string, unknown> }): Promise<Record<string, any>>;
  findMany(args?: Record<string, unknown>): Promise<Array<Record<string, any>>>;
  findFirst(args?: Record<string, unknown>): Promise<Record<string, any> | null>;
  update(args: {
    where: Record<string, unknown>;
    data: Record<string, unknown>;
  }): Promise<Record<string, any>>;
  delete(args: { where: Record<string, unknown> }): Promise<Record<string, any>>;
  deleteMany(args?: Record<string, unknown>): Promise<{ count: number }>;
  count(args?: Record<string, unknown>): Promise<number>;
}

interface RelationPrisma {
  staff: RelationDelegate;
  service: RelationDelegate;
  staffService: RelationDelegate;
  $transaction: (...args: unknown[]) => Promise<unknown>;
  $disconnect(): Promise<void>;
}

const config = testDbConfig();
let prisma: RelationPrisma | undefined;

async function seedRelationFixture(client: RelationPrisma): Promise<void> {
  await client.staff.create({
    data: { id: "staff-a", name: "Ana", organizationId: "org-a" },
  });
  await client.staff.create({
    data: { id: "staff-b", name: "Beto", organizationId: "org-b" },
  });
  await client.service.create({
    data: { id: "s1", name: "Cut", organizationId: "org-a" },
  });
  await client.service.create({
    data: { id: "s2", name: "Color", organizationId: "org-a" },
  });
  await client.service.create({
    data: { id: "s3", name: "Secret", organizationId: "org-b" },
  });
  await resetPivotData(client);
}

async function resetPivotData(client: RelationPrisma): Promise<void> {
  await client.staffService.deleteMany();
  await client.staffService.create({
    data: {
      id: "ps-1",
      staffId: "staff-a",
      serviceId: "s1",
      price: 100,
      order: 0,
      active: false,
      note: "first",
    },
  });
  await client.staffService.create({
    data: {
      id: "ps-b",
      staffId: "staff-b",
      serviceId: "s3",
      price: 200,
      order: 0,
      active: true,
      note: "other",
    },
  });
}

before(async () => {
  if (!config) return;
  const clientFile = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    ".generated",
    "relation",
    "client.ts",
  );
  const mod = (await import(pathToFileURL(clientFile).href)) as {
    PrismaClient: new (options: unknown) => RelationPrisma;
  };
  prisma = new mod.PrismaClient({
    adapter: new PrismaPg(
      { connectionString: config.url },
      { schema: config.schema },
    ),
  });
  await seedRelationFixture(prisma);
});

beforeEach(async () => {
  if (prisma) await resetPivotData(prisma);
});

after(async () => {
  await prisma?.$disconnect();
});

function ready(t: { skip: (message?: string) => void }): {
  prisma: RelationPrisma;
  config: TestDbConfig;
} | null {
  if (!config || !prisma) {
    t.skip(MISSING_DB_MESSAGE);
    return null;
  }
  return { prisma, config };
}

const userA: CurrentUser = { id: "u-a", organizationId: "org-a" };
const userB: CurrentUser = { id: "u-b", organizationId: "org-b" };

function makeRuntime(
  client: RelationPrisma,
  options: {
    policies?: ReturnType<typeof createRelationPolicies>;
    mutations?: Record<string, RelationMutationHandler<CurrentUser>>;
    resources?: typeof relationResources;
  } = {},
) {
  return createDashildRuntime<CurrentUser>({
    prisma: client,
    metadata: relationMetadata,
    resources: options.resources ?? relationResources,
    policies: options.policies ?? createRelationPolicies(),
    locale: "es",
    ...(options.mutations ? { relationMutations: options.mutations } : {}),
  });
}

test("relationEditor lee filas, hijos y candidatos reales respetando el ámbito", async (t) => {
  const state = ready(t);
  if (!state) return;
  const runtime = makeRuntime(state.prisma);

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
    async () => await runtime.relationEditor(staffResource, "staff-b", "services", userA),
    PolicyDeniedError,
  );

  const otherTenant = await runtime.relationEditor(
    staffResource,
    "staff-b",
    "services",
    userB,
  );
  assert.equal(otherTenant.total, 1);
  assert.equal(otherTenant.rows[0]?.id, "ps-b");
  assert.equal(otherTenant.rows[0]?.child?.display, "Secret");
  assert.deepEqual(otherTenant.candidates, []);
});

test("relationMutation crea, actualiza, reordena y elimina pivotes en transacción real", async (t) => {
  const state = ready(t);
  if (!state) return;
  const runtime = makeRuntime(state.prisma, {
    policies: createRelationPolicies({ pivotScoped: true }),
  });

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
  const newRow = await state.prisma.staffService.findFirst({
    where: { staffId: "staff-a", serviceId: "s2" },
  });
  assert.ok(newRow);
  assert.equal(newRow?.active, null);
  assert.equal(newRow?.note, "new");

  const updated = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [
        {
          op: "update",
          id: String(newRow!.id),
          values: { price: 60, active: false, note: "updated" },
        },
      ],
    },
    userA,
  );
  assert.equal(updated.ok, true);
  let row = await state.prisma.staffService.findFirst({
    where: { id: String(newRow!.id) },
  });
  assert.equal(row?.price, 60);
  assert.equal(row?.active, false);
  assert.equal(row?.note, "updated");

  const reordered = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [{ op: "reorder", ids: [String(newRow!.id), "ps-1"] }],
    },
    userA,
  );
  assert.equal(reordered.ok, true);
  row = await state.prisma.staffService.findFirst({
    where: { id: String(newRow!.id) },
  });
  const first = await state.prisma.staffService.findFirst({
    where: { id: "ps-1" },
  });
  assert.equal(row?.order, 0);
  assert.equal(first?.order, 1);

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
  row = await state.prisma.staffService.findFirst({
    where: { id: String(newRow!.id) },
  });
  assert.equal(row, null);
  assert.ok(await state.prisma.staffService.findFirst({ where: { id: "ps-1" } }));
});

test("relationMutation revierte en PostgreSQL real ante errores y cruces de ámbito", async (t) => {
  const state = ready(t);
  if (!state) return;
  const runtime = makeRuntime(state.prisma, {
    policies: createRelationPolicies({ pivotScoped: true }),
  });

  const crossChild = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [
        { op: "create", childId: "s3", values: { price: 10, order: 2 } },
      ],
    },
    userA,
  );
  assert.equal(crossChild.ok, false);
  assert.equal(
    await state.prisma.staffService.count({
      where: { staffId: "staff-a", serviceId: "s3" },
    }),
    0,
  );
  assert.equal(await state.prisma.staffService.count(), 2);

  const partialUpdate = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [
        { op: "update", id: "ps-1", values: { price: 5 } },
        { op: "update", id: "ps-missing", values: { price: 7 } },
      ],
    },
    userA,
  );
  assert.equal(partialUpdate.ok, false);
  assert.equal(
    (await state.prisma.staffService.findFirst({ where: { id: "ps-1" } }))
      ?.price,
    100,
  );

  const partialCreate = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [
        { op: "create", childId: "s2", values: { price: 15, order: 2 } },
        { op: "delete", id: "ps-missing" },
      ],
    },
    userA,
  );
  assert.equal(partialCreate.ok, false);
  assert.equal(
    await state.prisma.staffService.count({
      where: { staffId: "staff-a", serviceId: "s2" },
    }),
    0,
  );
  assert.equal(await state.prisma.staffService.count(), 2);

  const crossTenantPivot = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [{ op: "update", id: "ps-b", values: { price: 1 } }],
    },
    userA,
  );
  assert.equal(crossTenantPivot.ok, false);
  assert.equal(
    (await state.prisma.staffService.findFirst({ where: { id: "ps-b" } }))
      ?.price,
    200,
  );
});

test("handlers de relación revierten ok:false, errores, escrituras crudas y denegaciones de valores finales", async (t) => {
  const state = ready(t);
  if (!state) return;

  const rejectedRuntime = makeRuntime(state.prisma, {
    policies: createRelationPolicies({ pivotScoped: true }),
    mutations: {
      "Staff.services": async ({ writer }) => {
        await writer.update({ id: "ps-1", values: { price: 5 } });
        return { ok: false, message: "business reject" };
      },
    },
  });
  const rejected = await rejectedRuntime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [{ op: "update", id: "ps-1", values: { price: 5 } }],
    },
    userA,
  );
  assert.equal(rejected.ok, false);
  assert.equal(rejected.message, "business reject");
  assert.equal(
    (await state.prisma.staffService.findFirst({ where: { id: "ps-1" } }))
      ?.price,
    100,
  );

  const thrownRuntime = makeRuntime(state.prisma, {
    policies: createRelationPolicies({ pivotScoped: true }),
    mutations: {
      "Staff.services": async ({ writer }) => {
        await writer.update({ id: "ps-1", values: { price: 5 } });
        throw new Error("domain boom");
      },
    },
  });
  const thrown = await thrownRuntime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [{ op: "update", id: "ps-1", values: { price: 5 } }],
    },
    userA,
  );
  assert.equal(thrown.ok, false);
  assert.equal(thrown.message, "domain boom");
  assert.equal(
    (await state.prisma.staffService.findFirst({ where: { id: "ps-1" } }))
      ?.price,
    100,
  );

  const rawTxRuntime = makeRuntime(state.prisma, {
    policies: createRelationPolicies({ pivotScoped: true }),
    mutations: {
      "Staff.services": async ({ context }) => {
        const tx = context.tx as {
          staffService: {
            create(args: { data: Record<string, unknown> }): Promise<unknown>;
          };
        };
        await tx.staffService.create({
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
  const rawResult = await rawTxRuntime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [
        { op: "create", childId: "s2", values: { price: 1, order: 9 } },
      ],
    },
    userA,
  );
  assert.equal(rawResult.ok, false);
  assert.equal(rawResult.message, "raw reject");
  assert.equal(
    await state.prisma.staffService.count({ where: { id: "raw-row" } }),
    0,
  );

  const authRuntime = makeRuntime(state.prisma, {
    policies: createRelationPolicies({
      pivotScoped: true,
      pivotCanUpdate: (_ctx, values) =>
        typeof values?.price !== "number" || values.price <= 500,
    }),
    mutations: {
      "Staff.services": async ({ writer }) => {
        await writer.update({ id: "ps-1", values: { price: 999 } });
        return { ok: true };
      },
    },
  });
  const denied = await authRuntime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [{ op: "update", id: "ps-1", values: { price: 999 } }],
    },
    userA,
  );
  assert.equal(denied.ok, false);
  assert.match(denied.message ?? "", /acceso|access|denied/i);
  assert.equal(
    (await state.prisma.staffService.findFirst({ where: { id: "ps-1" } }))
      ?.price,
    100,
  );
});

test("relationImportCsv usa la transacción del editor y revierte lotes inválidos", async (t) => {
  const state = ready(t);
  if (!state) return;
  const runtime = makeRuntime(state.prisma);

  const ok = await runtime.relationImportCsv(
    staffResource,
    "staff-a",
    "services",
    "childId,price,order,note\ns2,70,2,csv\n",
    userA,
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.imported, 1);
  const row = await state.prisma.staffService.findFirst({
    where: { staffId: "staff-a", serviceId: "s2" },
  });
  assert.equal(row?.price, 70);
  assert.equal(row?.note, "csv");

  await resetPivotData(state.prisma);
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
    await state.prisma.staffService.count({
      where: { staffId: "staff-a", serviceId: "s2" },
    }),
    0,
  );
  assert.equal(await state.prisma.staffService.count(), 2);
});

test("permisos del editor deniegan operaciones y se reflejan en capabilities", async (t) => {
  const state = ready(t);
  if (!state) return;
  const restrictedResource = {
    ...staffResource,
    relations: [
      {
        ...relationEditorDefinition,
        permissions: { delete: "manageServices" },
      },
    ],
  };
  const resources = [
    restrictedResource,
    relationResources[1]!,
    relationResources[2]!,
  ];
  const runtime = makeRuntime(state.prisma, {
    resources,
    policies: createRelationPolicies({ manageServices: false }),
  });

  const deniedDelete = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [{ op: "delete", id: "ps-1" }],
    },
    userA,
  );
  assert.equal(deniedDelete.ok, false);
  assert.ok(await state.prisma.staffService.findFirst({ where: { id: "ps-1" } }));

  const caps = await runtime.relationEditor(
    restrictedResource,
    "staff-a",
    "services",
    userA,
  );
  assert.equal(caps.capabilities.delete, false);
  assert.equal(caps.capabilities.update, true);
});

test("relationMutation actualiza, reordena y elimina con policy.where no vacío en Prisma 7 real", async (t) => {
  const state = ready(t);
  if (!state) return;
  const runtime = makeRuntime(state.prisma, {
    policies: createRelationPolicies({ pivotScoped: true }),
  });

  const created = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [
        { op: "create", childId: "s2", values: { price: 40, order: 2 } },
      ],
    },
    userA,
  );
  assert.equal(created.ok, true);
  const createdRow = await state.prisma.staffService.findFirst({
    where: { staffId: "staff-a", serviceId: "s2" },
  });
  assert.ok(createdRow);

  const updated = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [{ op: "update", id: "ps-1", values: { price: 5 } }],
    },
    userA,
  );
  assert.equal(updated.ok, true);
  assert.equal(
    (await state.prisma.staffService.findFirst({ where: { id: "ps-1" } }))
      ?.price,
    5,
  );

  const reordered = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [{ op: "reorder", ids: [String(createdRow!.id), "ps-1"] }],
    },
    userA,
  );
  assert.equal(reordered.ok, true);
  assert.equal(
    (await state.prisma.staffService.findFirst({
      where: { id: String(createdRow!.id) },
    }))?.order,
    0,
  );
  assert.equal(
    (await state.prisma.staffService.findFirst({ where: { id: "ps-1" } }))
      ?.order,
    1,
  );

  const deleted = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [{ op: "delete", id: String(createdRow!.id) }],
    },
    userA,
  );
  assert.equal(deleted.ok, true);
  assert.equal(
    await state.prisma.staffService.findFirst({
      where: { id: String(createdRow!.id) },
    }),
    null,
  );

  const denied = await runtime.relationMutation(
    {
      parentSlug: "staff",
      parentId: "staff-a",
      relation: "services",
      changes: [{ op: "update", id: "ps-b", values: { price: 1 } }],
    },
    userA,
  );
  assert.equal(denied.ok, false);
  assert.equal(
    (await state.prisma.staffService.findFirst({ where: { id: "ps-b" } }))
      ?.price,
    200,
  );
});

import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import {
  definePolicies,
  type ActionHandler,
  type PoliciesDefinition,
  type ResourceDefinition,
  type WidgetPreferences,
} from "@dashild/core";
import { PolicyDeniedError } from "@dashild/core/server";

import { labelResource } from "../../src/dashild/resources/label";
import { organizationResource } from "../../src/dashild/resources/organization";
import { postResource } from "../../src/dashild/resources/post";
import { userResource } from "../../src/dashild/resources/user";

import {
  MISSING_DB_MESSAGE,
  createTestPrisma,
  makePlaygroundRuntime,
  metadataWidgetAdapter,
  playgroundMetadata,
  playgroundPolicies,
  playgroundResources,
  scopedPlaygroundClient,
  seedPlaygroundFixture,
  testDbConfig,
  type PlaygroundFixture,
  type PlaygroundPrisma,
  type TestDbConfig,
} from "./helpers";

const config = testDbConfig();
let prisma: PlaygroundPrisma | undefined;
let fixture: PlaygroundFixture | undefined;

before(async () => {
  if (!config) return;
  prisma = createTestPrisma(config);
  fixture = await seedPlaygroundFixture(prisma);
});

after(async () => {
  await prisma?.$disconnect();
});

function ready(t: { skip: (message?: string) => void }): {
  prisma: PlaygroundPrisma;
  fixture: PlaygroundFixture;
  config: TestDbConfig;
} | null {
  if (!config || !prisma || !fixture) {
    t.skip(MISSING_DB_MESSAGE);
    return null;
  }
  return { prisma, fixture, config };
}

function tag(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

test("withDashildScope y runtime.client aíslan list/read/update/delete/create/upsert reales", async (t) => {
  const state = ready(t);
  if (!state) return;
  const { prisma, fixture } = state;

  const scoped = scopedPlaygroundClient(prisma, fixture.ana);
  const users = await scoped.user.findMany({
    select: { id: true, email: true, organizationId: true },
  });
  assert.ok(users.length >= 2);
  assert.ok(users.every((row) => row.organizationId === "org-1"));
  assert.ok(!users.some((row) => row.email === "bruno@beta.test"));

  const brunoRead = await scoped.user.findUnique({
    where: { id: fixture.brunoId },
    select: { id: true },
  });
  assert.equal(brunoRead, null);

  const brunoFirst = await scoped.user.findFirst({
    where: { email: "bruno@beta.test" },
    select: { id: true },
  });
  assert.equal(brunoFirst, null);

  const organizations = await scoped.organization.findMany({
    select: { id: true },
  });
  assert.deepEqual(
    organizations.map((row) => row.id),
    ["org-1"],
  );

  await assert.rejects(
    async () =>
      await scoped.user.update({
        where: { id: fixture.brunoId },
        data: { name: "Hackeado por Ana" },
      }),
  );
  const brunoAfterUpdate = await prisma.user.findUnique({
    where: { id: fixture.brunoId },
    select: { name: true },
  });
  assert.equal(brunoAfterUpdate?.name, "Bruno Díaz");

  await assert.rejects(
    async () => await scoped.user.delete({ where: { id: fixture.brunoId } }),
  );
  assert.ok(
    await prisma.user.findUnique({ where: { id: fixture.brunoId } }),
  );

  await assert.rejects(
    async () => await scoped.session.findMany(),
    PolicyDeniedError,
  );

  const runtimeScoped = makePlaygroundRuntime(prisma).client(
    fixture.ana,
  ) as PlaygroundPrisma;
  const runtimeUsers = await runtimeScoped.user.findMany({
    select: { email: true, organizationId: true },
  });
  assert.ok(runtimeUsers.every((row) => row.organizationId === "org-1"));
  assert.ok(runtimeUsers.length >= 2);

  const unique = tag();
  const carlaScoped = scopedPlaygroundClient(prisma, fixture.carla);
  await assert.rejects(
    async () =>
      await carlaScoped.user.create({
        data: {
          name: "Intento de USER",
          email: `carla-create-${unique}@acme.test`,
          role: "ADMIN",
          organizationId: "org-1",
        },
      }),
    PolicyDeniedError,
  );
  assert.equal(
    await prisma.user.count({
      where: { email: `carla-create-${unique}@acme.test` },
    }),
    0,
  );

  await assert.rejects(
    async () =>
      await carlaScoped.user.upsert({
        where: { email: `carla-upsert-${unique}@acme.test` },
        create: {
          name: "Upsert USER",
          email: `carla-upsert-${unique}@acme.test`,
          organizationId: "org-1",
          role: "USER",
        },
        update: { name: "Upsert USER update" },
      }),
    PolicyDeniedError,
  );
  assert.equal(
    await prisma.user.count({
      where: { email: `carla-upsert-${unique}@acme.test` },
    }),
    0,
  );

  const created = await scoped.user.create({
    data: {
      name: "Creado scopeado",
      email: `scoped-create-${unique}@acme.test`,
      role: "USER",
      organizationId: "org-1",
    },
  });
  assert.equal(created.organizationId, "org-1");
  const updated = await scoped.user.update({
    where: { id: created.id },
    data: { name: "Actualizado scopeado" },
  });
  assert.equal(updated.name, "Actualizado scopeado");

  const upsertEmail = `scoped-upsert-${unique}@acme.test`;
  const upserted = await scoped.user.upsert({
    where: { email: upsertEmail },
    create: {
      name: "Upsert inicial",
      email: upsertEmail,
      role: "USER",
      organizationId: "org-1",
    },
    update: { name: "Upsert actualizado" },
  });
  assert.equal(upserted.name, "Upsert inicial");
  const upsertedAgain = await scoped.user.upsert({
    where: { email: upsertEmail },
    create: {
      name: "No debería crearse",
      email: upsertEmail,
      role: "USER",
      organizationId: "org-1",
    },
    update: { name: "Upsert actualizado" },
  });
  assert.equal(upsertedAgain.name, "Upsert actualizado");

  const crossTenantUpsert = await scoped.user.upsert({
    where: { email: "bruno@beta.test" },
    create: {
      name: "Cruce tenant",
      email: "bruno@beta.test",
      role: "USER",
      organizationId: "org-1",
    },
    update: { name: "Cruce tenant" },
  });
  // Prisma 7 con where extendido devuelve null aquí; lo importante es que no
  // toque la fila de otro tenant ni cree una copia con el mismo email.
  if (crossTenantUpsert !== null) {
    assert.equal(crossTenantUpsert.organizationId, "org-1");
    assert.notEqual(crossTenantUpsert.id, fixture.brunoId);
  }
  const brunoAfterUpsert = await prisma.user.findUnique({
    where: { id: fixture.brunoId },
    select: { name: true, organizationId: true },
  });
  assert.deepEqual(brunoAfterUpsert, {
    name: "Bruno Díaz",
    organizationId: "org-2",
  });
  assert.equal(
    await prisma.user.count({ where: { email: "bruno@beta.test" } }),
    1,
  );

  const deleted = await scoped.user.delete({
    where: { id: upsertedAgain.id },
    select: { id: true },
  });
  assert.equal(deleted.id, upsertedAgain.id);
  assert.equal(
    await prisma.user.count({ where: { id: upsertedAgain.id } }),
    0,
  );
});

test("save autoriza valores finales, relaciones entre tenants y errores reales de PostgreSQL", async (t) => {
  const state = ready(t);
  if (!state) return;
  const { prisma, fixture } = state;
  const runtime = makePlaygroundRuntime(prisma);
  const unique = tag();

  const deniedCreate = await runtime.save(
    {
      slug: "users",
      values: {
        name: "Carla Admin",
        email: `carla-admin-${unique}@acme.test`,
        role: "ADMIN",
        organization: "org-1",
      },
    },
    fixture.carla,
  );
  assert.equal(deniedCreate.ok, false);
  assert.equal(
    await prisma.user.count({
      where: { email: `carla-admin-${unique}@acme.test` },
    }),
    0,
  );

  const crossTenant = await runtime.save(
    {
      slug: "users",
      values: {
        name: "Cruce de ámbito",
        email: `cross-${unique}@acme.test`,
        role: "USER",
        organization: "org-2",
      },
    },
    fixture.ana,
  );
  assert.equal(crossTenant.ok, false);
  assert.ok(crossTenant.fieldErrors?.organization?.length);
  assert.equal(
    await prisma.user.count({
      where: { email: `cross-${unique}@acme.test` },
    }),
    0,
  );

  const validEmail = `save-${unique}@acme.test`;
  const created = await runtime.save(
    {
      slug: "users",
      values: {
        name: "Guardado real",
        email: validEmail,
        role: "USER",
        organization: "org-1",
        balance: "12.34",
        isActive: true,
      },
    },
    fixture.ana,
  );
  assert.equal(created.ok, true);
  const stored = await prisma.user.findUnique({ where: { email: validEmail } });
  assert.equal(stored?.organizationId, "org-1");
  assert.equal(stored?.balance.toString(), "12.34");

  const carlaEdit = await runtime.save(
    {
      slug: "users",
      id: stored!.id,
      values: { name: "Edición de USER" },
    },
    fixture.carla,
  );
  assert.equal(carlaEdit.ok, false);
  assert.equal(
    (
      await prisma.user.findUnique({
        where: { id: stored!.id },
        select: { name: true },
      })
    )?.name,
    "Guardado real",
  );

  const duplicate = await runtime.save(
    {
      slug: "users",
      values: {
        name: "Duplicado",
        email: validEmail,
        role: "USER",
        organization: "org-1",
      },
    },
    fixture.ana,
  );
  assert.equal(duplicate.ok, false);
  assert.equal(await prisma.user.count({ where: { email: validEmail } }), 1);

  const invalid = await runtime.save(
    {
      slug: "users",
      values: {
        email: `invalid-${unique}@acme.test`,
        organization: "org-1",
      },
    },
    fixture.ana,
  );
  assert.equal(invalid.ok, false);
  assert.ok(invalid.fieldErrors?.name?.length);
  assert.equal(
    await prisma.user.count({
      where: { email: `invalid-${unique}@acme.test` },
    }),
    0,
  );
});

test("beforeSave se autoriza sobre los valores finales transformados y persiste en PostgreSQL", async (t) => {
  const state = ready(t);
  if (!state) return;
  const { prisma, fixture } = state;
  const basePolicies = playgroundPolicies as unknown as PoliciesDefinition<TestUserShape>;
  const strictPolicies = definePolicies<TestUserShape>({
    organizationOf: basePolicies.organizationOf,
    rolesOf: basePolicies.rolesOf,
    resources: {
      ...basePolicies.resources,
      Post: {
        scope: () => ({}),
        can: {
          create: (_ctx, values) => values?.published !== true,
          update: (_ctx, values) => values?.published !== true,
          delete: () => true,
          list: () => true,
          view: () => true,
        },
      },
    },
  });
  const unique = tag();
  const deniedTitle = `hook-denegado-${unique}`;
  const hookRuntime = makePlaygroundRuntime(prisma, {
    policies: strictPolicies as never,
    hooks: {
      Post: {
        beforeSave: ({ values }) => ({ ...values, published: true }),
      },
    },
  });

  const denied = await hookRuntime.save(
    {
      slug: "posts",
      values: {
        title: deniedTitle,
        published: false,
        author: fixture.anaId,
      },
    },
    fixture.ana,
  );
  assert.equal(denied.ok, false);
  assert.equal(await prisma.post.count({ where: { title: deniedTitle } }), 0);

  const blockedTitle = `hook-bloqueado-${unique}`;
  const blockedRuntime = makePlaygroundRuntime(prisma, {
    policies: strictPolicies as never,
    hooks: {
      Post: {
        beforeSave: ({ values }) => {
          if (values.title === blockedTitle) {
            return { ok: false, fieldErrors: { title: ["bloqueado"] } };
          }
          return { ...values, published: true };
        },
      },
    },
  });
  const blocked = await blockedRuntime.save(
    {
      slug: "posts",
      values: { title: blockedTitle, published: false, author: fixture.anaId },
    },
    fixture.ana,
  );
  assert.equal(blocked.ok, false);
  assert.deepEqual(blocked.fieldErrors?.title, ["bloqueado"]);
  assert.equal(await prisma.post.count({ where: { title: blockedTitle } }), 0);

  const okTitle = `hook-ok-${unique}`;
  const allowedRuntime = makePlaygroundRuntime(prisma, {
    policies: strictPolicies as never,
    hooks: {
      Post: {
        beforeSave: ({ values }) => ({ ...values, published: false }),
      },
    },
  });
  const allowed = await allowedRuntime.save(
    {
      slug: "posts",
      values: { title: okTitle, published: true, author: fixture.anaId },
    },
    fixture.ana,
  );
  assert.equal(allowed.ok, true);
  const post = await prisma.post.findFirst({ where: { title: okTitle } });
  assert.equal(post?.published, false);
});

type TestUserShape = {
  id: string;
  name: string;
  email: string;
  organizationId: string | null;
  roles: string[];
};

test("runAction valida permisos, actualiza con cliente scopeado y revierte transacciones reales", async (t) => {
  const state = ready(t);
  if (!state) return;
  const { prisma, fixture } = state;
  const unique = tag();
  const actionResource: ResourceDefinition = {
    ...userResource,
    table: {
      ...userResource.table,
      actions: [
        {
          name: "rename",
          requires: "update",
          form: [{ field: "name", type: "text", rules: { required: true } }],
        },
        { name: "createAndFail", requires: "update" },
      ],
    },
  };
  const actions: Record<string, Record<string, ActionHandler>> = {
    User: {
      rename: async ({ id, values, db }) => {
        const client = db as PlaygroundPrisma;
        await client.user.update({
          where: { id: String(id) },
          data: { name: String(values?.name ?? "") },
        });
        return { ok: true, message: "renamed" };
      },
      createAndFail: async ({ db }) => {
        const client = db as PlaygroundPrisma;
        await client.$transaction(async (tx) => {
          await tx.post.create({
            data: {
              title: `tx-rollback-${unique}`,
              authorId: fixture.anaId,
              tags: [],
            },
          });
          throw new Error("boom inside tx");
        });
        return { ok: true };
      },
    },
  };
  const runtime = makePlaygroundRuntime(prisma, {
    resources: [
      actionResource,
      organizationResource,
      postResource,
      labelResource,
    ],
    actions,
  });

  const target = await prisma.user.create({
    data: {
      name: "Antes de acción",
      email: `action-target-${unique}@acme.test`,
      role: "USER",
      organizationId: "org-1",
    },
  });

  const denied = await runtime.runAction(
    {
      slug: "users",
      name: "rename",
      id: target.id,
      values: { name: "No permitido" },
    },
    fixture.carla,
  );
  assert.equal(denied.ok, false);
  assert.equal(
    (
      await prisma.user.findUnique({
        where: { id: target.id },
        select: { name: true },
      })
    )?.name,
    "Antes de acción",
  );

  const renamed = await runtime.runAction(
    {
      slug: "users",
      name: "rename",
      id: target.id,
      values: { name: "Renombrado por acción" },
    },
    fixture.ana,
  );
  assert.equal(renamed.ok, true);
  assert.equal(
    (
      await prisma.user.findUnique({
        where: { id: target.id },
        select: { name: true },
      })
    )?.name,
    "Renombrado por acción",
  );

  const crossTenant = await runtime.runAction(
    {
      slug: "users",
      name: "rename",
      id: fixture.brunoId,
      values: { name: "Hackeado" },
    },
    fixture.ana,
  );
  assert.equal(crossTenant.ok, false);
  assert.equal(
    (
      await prisma.user.findUnique({
        where: { id: fixture.brunoId },
        select: { name: true },
      })
    )?.name,
    "Bruno Díaz",
  );

  const invalidValues = await runtime.runAction(
    {
      slug: "users",
      name: "rename",
      id: target.id,
      values: { name: "" },
    },
    fixture.ana,
  );
  assert.equal(invalidValues.ok, false);
  assert.ok(invalidValues.fieldErrors?.name?.length);

  const failed = await runtime.runAction(
    {
      slug: "users",
      name: "createAndFail",
      id: target.id,
    },
    fixture.ana,
  );
  assert.equal(failed.ok, false);
  assert.equal(
    await prisma.post.count({ where: { title: `tx-rollback-${unique}` } }),
    0,
  );
});

test("exportCsv/importCsv reales respetan ámbito, autorización y errores por fila", async (t) => {
  const state = ready(t);
  if (!state) return;
  const { prisma, fixture } = state;
  const runtime = makePlaygroundRuntime(prisma);
  const unique = tag();

  const exported = await runtime.exportCsv(
    userResource,
    { perPage: "100" },
    fixture.ana,
  );
  assert.equal(exported.ok, true);
  if (!exported.ok || !exported.csv) return;
  assert.match(exported.csv, /ana@acme\.test/);
  assert.match(exported.csv, /carla@acme\.test/);
  assert.doesNotMatch(exported.csv, /bruno@beta\.test/);

  const validEmail = `csv-ok-${unique}@acme.test`;
  const csv = [
    "name,email,role,organization",
    `Importado CSV,${validEmail},USER,org-1`,
    "Duplicado,ana@acme.test,USER,org-1",
  ].join("\n");
  const imported = await runtime.importCsv(userResource, csv, fixture.ana);
  assert.equal(imported.ok, false);
  assert.equal(imported.imported, 1);
  assert.equal(imported.failed, 1);
  assert.equal(imported.errors?.length, 1);
  const row = await prisma.user.findUnique({ where: { email: validEmail } });
  assert.equal(row?.organizationId, "org-1");
  assert.equal(await prisma.user.count({ where: { email: validEmail } }), 1);

  const deniedEmail = `csv-denied-${unique}@acme.test`;
  const deniedCsv = [
    "name,email,role,organization",
    `Admin por CSV,${deniedEmail},ADMIN,org-1`,
  ].join("\n");
  const denied = await runtime.importCsv(userResource, deniedCsv, fixture.carla);
  assert.equal(denied.ok, false);
  assert.equal(denied.imported, 0);
  assert.equal(denied.failed, 1);
  assert.equal(await prisma.user.count({ where: { email: deniedEmail } }), 0);
});

test("loadWidgetPreferences/saveWidgetPreferences persisten con usuario real y política scopeada", async (t) => {
  const state = ready(t);
  if (!state) return;
  const { prisma, fixture } = state;
  const runtime = makePlaygroundRuntime(prisma);

  assert.equal(
    await runtime.loadWidgetPreferences(fixture.ana, metadataWidgetAdapter),
    null,
  );

  await runtime.saveWidgetPreferences(fixture.ana, metadataWidgetAdapter, {
    order: ["w2", "w1", "w2"],
    widths: { w1: "half", w2: "giant" },
    hidden: ["w3"],
  } as unknown as WidgetPreferences);

  const loaded = await runtime.loadWidgetPreferences(
    fixture.ana,
    metadataWidgetAdapter,
  );
  assert.deepEqual(loaded, {
    order: ["w2", "w1"],
    widths: { w1: "half" },
    hidden: ["w3"],
  });

  const raw = await prisma.user.findUnique({
    where: { id: fixture.anaId },
    select: { metadata: true },
  });
  const metadata = raw?.metadata as Record<string, unknown>;
  assert.equal(metadata.theme, "dark");
  assert.equal(metadata.notifications, true);
  assert.deepEqual(metadata.dashildWidgets, loaded);

  const otherRaw = await prisma.user.findUnique({
    where: { id: fixture.brunoId },
    select: { metadata: true },
  });
  assert.equal(otherRaw?.metadata ?? null, null);
});

test("withLocale y escrituras concurrentes funcionan sin interferirse sobre PostgreSQL real", async (t) => {
  const state = ready(t);
  if (!state) return;
  const { prisma, fixture } = state;
  const runtime = makePlaygroundRuntime(prisma, { locale: "es" });
  const unique = tag();

  const [esResult, enResult] = await Promise.all([
    runtime.withLocale("es").save(
      {
        slug: "users",
        values: {
          name: "Locale ES",
          email: "no-es-email",
          organization: "org-1",
        },
      },
      fixture.ana,
    ),
    runtime.withLocale("en").save(
      {
        slug: "users",
        values: {
          name: "Locale EN",
          email: "no-en-email",
          organization: "org-1",
        },
      },
      fixture.ana,
    ),
  ]);
  assert.equal(esResult.ok, false);
  assert.equal(enResult.ok, false);
  assert.match(esResult.fieldErrors?.email?.[0] ?? "", /válido/);
  assert.match(enResult.fieldErrors?.email?.[0] ?? "", /valid email/);
  assert.equal(
    await prisma.user.count({
      where: {
        name: { in: ["Locale ES", "Locale EN"] },
      },
    }),
    0,
  );

  const emails = Array.from(
    { length: 5 },
    (_value, index) => `parallel-${index}-${unique}@acme.test`,
  );
  const created = await Promise.all(
    emails.map((email, index) =>
      runtime.save(
        {
          slug: "users",
          values: {
            name: `Paralelo ${index}`,
            email,
            role: "USER",
            organization: "org-1",
          },
        },
        fixture.ana,
      ),
    ),
  );
  assert.ok(created.every((result) => result.ok));
  assert.equal(
    await prisma.user.count({ where: { email: { in: emails } } }),
    5,
  );

  const raceEmail = `race-${unique}@acme.test`;
  const race = await Promise.all(
    [0, 1].map((index) =>
      runtime.save(
        {
          slug: "users",
          values: {
            name: `Carrera ${index}`,
            email: raceEmail,
            role: "USER",
            organization: "org-1",
          },
        },
        fixture.ana,
      ),
    ),
  );
  assert.equal(race.filter((result) => result.ok).length, 1);
  assert.equal(race.filter((result) => !result.ok).length, 1);
  assert.equal(await prisma.user.count({ where: { email: raceEmail } }), 1);
});

// Evita que los imports de recursos queden sin usar si se amplía el archivo.
void playgroundResources;
void playgroundMetadata;

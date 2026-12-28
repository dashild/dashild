import fs from "node:fs";
import { fileURLToPath } from "node:url";

import { PrismaPg } from "@prisma/adapter-pg";
import type {
  CurrentUser,
  DashildMetadata,
  ResourceDefinition,
  WidgetPreferences,
  WidgetPreferencesAdapter,
} from "@dashild/core";
import {
  createDashildRuntime,
  withDashildScope,
  type DashboardRuntimeOptions,
} from "@dashild/core/server";

import { PrismaClient } from "../../src/generated/prisma/client";
import { policies as playgroundPolicies } from "../../src/dashild/policies";
import { labelResource } from "../../src/dashild/resources/label";
import { organizationResource } from "../../src/dashild/resources/organization";
import { postResource } from "../../src/dashild/resources/post";
import { userResource } from "../../src/dashild/resources/user";

export const MISSING_DB_MESSAGE =
  "DASHILD_TEST_DATABASE_URL/TEST_DATABASE_URL y DASHILD_TEST_SCHEMA no definidos; ejecuta `pnpm --filter playground db:integration` para usar un schema PostgreSQL aislado.";

export interface TestDbConfig {
  url: string;
  schema: string;
}

export interface TestUser extends CurrentUser {
  id: string;
  name: string;
  email: string;
  organizationId: string | null;
  roles: string[];
}

export function testDbConfig(): TestDbConfig | null {
  const url =
    process.env.DASHILD_TEST_DATABASE_URL ?? process.env.TEST_DATABASE_URL;
  const schema = process.env.DASHILD_TEST_SCHEMA;
  if (!url || !schema) return null;
  return { url, schema };
}

export function createTestPrisma(config: TestDbConfig) {
  return new PrismaClient({
    adapter: new PrismaPg(
      { connectionString: config.url },
      { schema: config.schema },
    ),
  });
}

export type PlaygroundPrisma = ReturnType<typeof createTestPrisma>;

function loadMetadata(): DashildMetadata {
  const file = fileURLToPath(
    new URL(
      "../../src/generated/dashild/dashild-metadata.json",
      import.meta.url,
    ),
  );
  return JSON.parse(fs.readFileSync(file, "utf8")) as DashildMetadata;
}

export const playgroundMetadata = loadMetadata();

export const playgroundResources: ResourceDefinition[] = [
  userResource,
  organizationResource,
  postResource,
  labelResource,
];

export { playgroundPolicies };


export function makePlaygroundRuntime(
  prisma: PlaygroundPrisma,
  overrides: Partial<
    Omit<DashboardRuntimeOptions<TestUser>, "prisma" | "metadata">
  > = {},
) {
  return createDashildRuntime<TestUser>({
    prisma,
    metadata: playgroundMetadata,
    resources: playgroundResources,
    policies: playgroundPolicies as DashboardRuntimeOptions<TestUser>["policies"],
    locale: "es",
    ...overrides,
  });
}

export function scopedPlaygroundClient(
  prisma: PlaygroundPrisma,
  user: TestUser,
) {
  return prisma.$extends(
    withDashildScope({
      resources: playgroundResources,
      policies: playgroundPolicies as DashboardRuntimeOptions<TestUser>["policies"],
      user,
    }),
  );
}

export interface PlaygroundFixture {
  ana: TestUser;
  bruno: TestUser;
  carla: TestUser;
  anaId: string;
  brunoId: string;
  carlaId: string;
}

function sessionUser(row: {
  id: string;
  name: string;
  email: string;
  organizationId: string | null;
  role: string;
}): TestUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    organizationId: row.organizationId,
    roles: [row.role],
  };
}

export async function seedPlaygroundFixture(
  prisma: PlaygroundPrisma,
): Promise<PlaygroundFixture> {
  await prisma.organization.createMany({
    data: [
      { id: "org-1", name: "Acme" },
      { id: "org-2", name: "Beta" },
    ],
  });

  await prisma.label.createMany({
    data: [
      { id: "label-alpha", name: "Alpha" },
      { id: "label-beta", name: "Beta" },
      { id: "label-gamma", name: "Gamma" },
    ],
  });

  const anaRow = await prisma.user.create({
    data: {
      email: "ana@acme.test",
      name: "Ana Torres",
      organizationId: "org-1",
      role: "ADMIN",
      balance: "1250.75",
      bigNumber: 9001n,
      metadata: { theme: "dark", notifications: true },
      bio: "Responsable de operaciones.",
      isActive: true,
      labels: { connect: [{ id: "label-alpha" }, { id: "label-beta" }] },
    },
  });

  const brunoRow = await prisma.user.create({
    data: {
      email: "bruno@beta.test",
      name: "Bruno Díaz",
      organizationId: "org-2",
      role: "USER",
      balance: "0.00",
      bigNumber: 42n,
      isActive: true,
    },
  });

  const carlaRow = await prisma.user.create({
    data: {
      email: "carla@acme.test",
      name: "Carla Ruiz",
      organizationId: "org-1",
      role: "USER",
      balance: "999.99",
      bigNumber: 7n,
      isActive: false,
      labels: { connect: [{ id: "label-alpha" }] },
    },
  });

  await prisma.post.createMany({
    data: [
      {
        title: "Bienvenida al panel",
        published: true,
        tags: ["dashild", "next"],
        authorId: anaRow.id,
      },
      {
        title: "Notas internas de Acme",
        published: false,
        tags: ["interno"],
        authorId: anaRow.id,
      },
      {
        title: "Notas de Beta",
        published: true,
        tags: [],
        authorId: brunoRow.id,
      },
    ],
  });

  return {
    ana: sessionUser(anaRow),
    bruno: sessionUser(brunoRow),
    carla: sessionUser(carlaRow),
    anaId: anaRow.id,
    brunoId: brunoRow.id,
    carlaId: carlaRow.id,
  };
}

/**
 * Adaptador real de preferencias de widgets sobre `User.metadata`.
 * Ejercita loadWidgetPreferences/saveWidgetPreferences con Prisma real y el
 * cliente scopeado por la política (sin mocks).
 */
export const metadataWidgetAdapter: WidgetPreferencesAdapter<TestUser> = {
  async load({ user, db }) {
    const client = db as PlaygroundPrisma;
    const row = await client.user.findFirst({
      where: { id: user.id },
      select: { metadata: true },
    });
    const metadata = row?.metadata as Record<string, unknown> | null;
    const stored = metadata?.dashildWidgets as
      | WidgetPreferences
      | undefined
      | null;
    return stored ?? null;
  },
  async save({ user, db, preferences }) {
    const client = db as PlaygroundPrisma;
    const row = await client.user.findFirst({
      where: { id: user.id },
      select: { metadata: true },
    });
    const current = (row?.metadata as Record<string, unknown> | null) ?? {};
    await client.user.update({
      where: { id: user.id },
      data: {
        metadata: JSON.parse(
          JSON.stringify({ ...current, dashildWidgets: preferences }),
        ),
      },
    });
  },
};

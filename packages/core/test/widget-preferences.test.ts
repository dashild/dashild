import assert from "node:assert/strict";
import { test } from "node:test";

import {
  definePolicies,
  jsonFieldWidgetPreferences,
  normalizeWidgetPreferences,
  type CurrentUser,
  type DashildMetadata,
  type WidgetPreferencesAdapter,
} from "../src/index.js";
import { createDashildRuntime } from "../src/server.js";

const metadata: DashildMetadata = {
  formatVersion: 1,
  schemaPath: "/tmp/schema.prisma",
  models: [],
  enums: [],
};

function runtimeWith(prisma: unknown, locale?: "en" | "es") {
  return createDashildRuntime<CurrentUser>({
    prisma,
    metadata,
    resources: [],
    policies: definePolicies({ resources: {} }),
    ...(locale ? { locale } : {}),
  });
}

test("normalizeWidgetPreferences drops invalid shapes and preserves valid values", () => {
  assert.equal(normalizeWidgetPreferences(null), null);
  assert.equal(normalizeWidgetPreferences("not json"), null);
  assert.equal(normalizeWidgetPreferences([]), null);

  const parsed = normalizeWidgetPreferences(
    JSON.stringify({
      order: ["b", "a", "a", 3],
      widths: { a: "half", b: "giant" },
      hidden: ["c", null],
    }),
  );
  assert.deepEqual(parsed, {
    order: ["b", "a"],
    widths: { a: "half" },
    hidden: ["c"],
  });

  assert.equal(
    normalizeWidgetPreferences({
      order: Array.from({ length: 250 }, (_value, index) => `w${index}`),
    })?.order?.length,
    200,
  );
  assert.equal(
    normalizeWidgetPreferences({ order: ["x".repeat(201)] }),
    null,
  );
});

test("jsonFieldWidgetPreferences scopes runtime load/save to user.id", async () => {
  const calls: Array<{ method: string; args: unknown }> = [];
  const prisma = {
    user: {
      findFirst: async (args: unknown) => {
        calls.push({ method: "findFirst", args });
        return { dashboardPreferences: { order: ["b", "a"], hidden: ["c"] } };
      },
      update: async (args: unknown) => {
        calls.push({ method: "update", args });
        return {};
      },
    },
  };
  const adapter = jsonFieldWidgetPreferences({
    model: "User",
    field: "dashboardPreferences",
  });
  const runtime = runtimeWith(prisma);
  const user = { id: "u1" };

  const loaded = await runtime.loadWidgetPreferences(user, adapter);
  assert.deepEqual(loaded, { order: ["b", "a"], hidden: ["c"] });

  await runtime.saveWidgetPreferences(user, adapter, {
    order: ["a"],
    widths: { a: "full" },
    hidden: ["b"],
  });

  assert.deepEqual(calls[0], {
    method: "findFirst",
    args: {
      where: { id: "u1" },
      select: { dashboardPreferences: true },
    },
  });
  assert.deepEqual(calls[1], {
    method: "update",
    args: {
      where: { id: "u1" },
      data: {
        dashboardPreferences: {
          order: ["a"],
          widths: { a: "full" },
          hidden: ["b"],
        },
      },
    },
  });

  await assert.rejects(
    async () => {
      await adapter.load({ user, db: {} });
    },
    /executed by the Dashild runtime/,
  );
});

test("jsonFieldWidgetPreferences uses user.id with a custom unique user field", async () => {
  const calls: unknown[] = [];
  const prisma = {
    user: {
      findFirst: async (args: unknown) => {
        calls.push(args);
        return { dashboardPreferences: null };
      },
      update: async () => ({}),
    },
  };
  const adapter = jsonFieldWidgetPreferences({
    model: "User",
    field: "dashboardPreferences",
    userField: "userId",
  });
  const runtime = runtimeWith(prisma);
  const loaded = await runtime.loadWidgetPreferences(
    { id: "u1", organizationId: "org-1" } as CurrentUser,
    adapter,
  );
  assert.equal(loaded, null);
  assert.deepEqual(calls, [
    { where: { userId: "u1" }, select: { dashboardPreferences: true } },
  ]);
});

test("jsonFieldWidgetPreferences fails closed without user id or model delegate", async () => {
  const prisma = { user: { findFirst: async () => null, update: async () => ({}) } };
  const runtime = runtimeWith(prisma);
  const adapter = jsonFieldWidgetPreferences({
    model: "User",
    field: "dashboardPreferences",
  });
  await assert.rejects(
    async () => {
      await runtime.loadWidgetPreferences({ id: "" }, adapter);
    },
    /authenticated user id/,
  );

  const missing = jsonFieldWidgetPreferences({
    model: "Ghost",
    field: "dashboardPreferences",
  });
  await assert.rejects(
    async () => {
      await runtime.loadWidgetPreferences({ id: "u1" }, missing);
    },
    /not available/,
  );
});

test("custom widget preference adapters still receive the scoped client", async () => {
  const saved: unknown[] = [];
  const adapter: WidgetPreferencesAdapter<CurrentUser> = {
    async load({ user }) {
      return { order: [user.id] };
    },
    async save({ preferences }) {
      saved.push(preferences);
    },
  };
  const runtime = runtimeWith({});
  const view = runtime.withLocale("es", "es-ES");
  const loaded = await view.loadWidgetPreferences({ id: "u1" }, adapter);
  assert.deepEqual(loaded, { order: ["u1"] });
  await view.saveWidgetPreferences(
    { id: "u1" },
    adapter,
    { order: ["a"], widths: { a: "half" }, hidden: ["b"] },
  );
  assert.deepEqual(saved, [
    { order: ["a"], widths: { a: "half" }, hidden: ["b"] },
  ]);
});

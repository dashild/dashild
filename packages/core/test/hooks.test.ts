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

const model: ModelMetadata = {
  name: "Customer",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "name" }),
    field({ name: "email", isRequired: false }),
    field({ name: "phone", isRequired: false }),
  ],
};
const metadata: DashildMetadata = {
  formatVersion: 1,
  schemaPath: "/tmp/schema.prisma",
  models: [model],
  enums: [],
};
const resource: ResourceDefinition = {
  model: "Customer",
  navigation: { label: "Customers", slug: "customers" },
  policy: { scope: "default" },
  table: { columns: [] },
  form: {
    fields: [
      { field: "name", type: "text", rules: { required: true } },
      { field: "email", type: "email" },
      { field: "phone", type: "text" },
    ],
  },
};
const policies = definePolicies<CurrentUser>({
  resources: {
    Customer: {
      scope: () => ({}),
      can: { create: () => true, update: () => true, delete: () => true },
    },
  },
});

function fakeRuntime() {
  const calls: Array<{ op: string; data?: unknown; where?: unknown }> = [];
  const prisma = {
    customer: {
      async create(args: { data: Record<string, unknown> }) {
        calls.push({ op: "create", data: args.data });
        return { id: "c1", ...args.data };
      },
      async update(args: { where: unknown; data: Record<string, unknown> }) {
        calls.push({ op: "update", where: args.where, data: args.data });
        return { id: "c1", ...args.data };
      },
      async delete(args: { where: unknown }) {
        calls.push({ op: "delete", where: args.where });
        return {};
      },
      async findFirst(args: { where?: { AND?: Array<{ id?: string }>; id?: string } }) {
        const id =
          args?.where?.id ??
          args?.where?.AND?.find((entry) => typeof entry.id === "string")?.id;
        return id === "c1" || id === "locked" ? { id } : null;
      },
    },
  };
  const modes: string[] = [];
  const runtime = createDashildRuntime<CurrentUser>({
    prisma,
    metadata,
    resources: [resource],
    policies,
    hooks: {
      Customer: {
        beforeSave: ({ values, mode }) => {
          modes.push(mode);
          if (values.phone === "bad") {
            return {
              ok: false,
              fieldErrors: { phone: ["Invalid phone."] },
              message: "Check the phone.",
            };
          }
          return {
            ...values,
            email:
              typeof values.email === "string"
                ? values.email.trim().toLowerCase()
                : values.email,
          };
        },
        beforeDelete: ({ id }) =>
          id === "locked"
            ? { ok: false, message: "Customer is locked." }
            : undefined,
      },
    },
  });
  return { runtime, calls, modes };
}

test("beforeSave transforms values before validation for forms and CSV import", async () => {
  const { runtime, calls, modes } = fakeRuntime();
  const user: CurrentUser = { id: "u1" };
  const result = await runtime.save(
    {
      slug: "customers",
      values: { name: "Ana", email: "  ANA@Example.TEST  " },
    },
    user,
  );
  assert.equal(result.ok, true);
  assert.equal(modes[0], "create");
  assert.equal((calls[0]?.data as { email: string }).email, "ana@example.test");

  const imported = await runtime.importCsv(
    resource,
    "name,email\nBruno, BRUNO@Example.TEST \n",
    user,
  );
  assert.equal(imported.ok, true);
  assert.equal(modes[1], "import");
  assert.equal((calls[1]?.data as { email: string }).email, "bruno@example.test");
});

test("beforeSave rejects with fieldErrors/message and beforeDelete can block deletes", async () => {
  const { runtime, calls } = fakeRuntime();
  const user: CurrentUser = { id: "u1" };
  const rejected = await runtime.save(
    { slug: "customers", values: { name: "Ana", phone: "bad" } },
    user,
  );
  assert.equal(rejected.ok, false);
  assert.deepEqual(rejected.fieldErrors, { phone: ["Invalid phone."] });
  assert.equal(rejected.message, "Check the phone.");
  assert.equal(calls.length, 0);

  const locked = await runtime.remove(
    { slug: "customers", id: "locked" },
    user,
  );
  assert.equal(locked.ok, false);
  assert.equal(locked.message, "Customer is locked.");

  const deleted = await runtime.remove(
    { slug: "customers", id: "c1" },
    user,
  );
  assert.equal(deleted.ok, true);
  assert.equal(calls.at(-1)?.op, "delete");
});

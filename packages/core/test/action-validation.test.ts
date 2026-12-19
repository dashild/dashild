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
  createDashildRuntime,
  parseActionInput,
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

const model: ModelMetadata = {
  name: "Booking",
  fields: [field({ name: "id", isId: true, isReadOnly: true })],
};
const metadata: DashildMetadata = {
  formatVersion: 1,
  schemaPath: "/tmp/schema.prisma",
  models: [model],
  enums: [],
};
const resource: ResourceDefinition = {
  model: "Booking",
  navigation: { label: "Bookings", slug: "bookings" },
  policy: { scope: "default" },
  table: {
    columns: [],
    actions: [
      {
        name: "cancel",
        label: "Cancel",
        form: [
          {
            field: "reason",
            type: "textarea",
            rules: { required: true, max: 10 },
          },
          {
            field: "priority",
            type: "select",
            options: ["low", "high"],
          },
          {
            field: "amount",
            type: "number",
            minorUnits: true,
            rules: { min: 1, max: 100 },
          },
        ],
      },
    ],
  },
  form: { fields: [] },
};
const policies = definePolicies<CurrentUser>({
  resources: {
    Booking: {
      scope: () => ({}),
      can: { cancel: () => true },
    },
  },
});
const user: CurrentUser = { id: "u1" };

test("parseActionInput validates required, max, options, numbers, minor units and unknown fields", () => {
  const action = resource.table.actions![0]!;
  const valid = parseActionInput(
    action,
    { reason: "short", priority: "low", amount: "1250" },
    "en",
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.deepEqual(valid.data, {
      reason: "short",
      priority: "low",
      amount: "1250",
    });
  }

  const invalid = parseActionInput(
    action,
    {
      reason: "this is too long",
      priority: "urgent",
      amount: "10001",
      extra: "nope",
    },
    "en",
  );
  assert.equal(invalid.ok, false);
  if (!invalid.ok) {
    assert.ok(invalid.fieldErrors.reason);
    assert.ok(invalid.fieldErrors.priority);
    assert.ok(invalid.fieldErrors.amount);
    assert.ok(invalid.fieldErrors.extra);
  }

  const missing = parseActionInput(action, { amount: "50" }, "en");
  assert.equal(missing.ok, false);
  if (!missing.ok) {
    assert.ok(missing.fieldErrors.reason);
    assert.ok(missing.fieldErrors.amount);
  }

  const wrongType = parseActionInput(action, { reason: "ok", amount: "abc" }, "en");
  assert.equal(wrongType.ok, false);
  if (!wrongType.ok) assert.ok(wrongType.fieldErrors.amount);
});

test("runAction validates form values server-side before invoking the handler", async () => {
  let received: Record<string, unknown> | undefined;
  const runtime = createDashildRuntime<CurrentUser>({
    prisma: { booking: {} },
    metadata,
    resources: [resource],
    policies,
    actions: {
      Booking: {
        async cancel(context) {
          received = context.values;
          return { ok: true };
        },
      },
    },
  });

  const rejected = await runtime.runAction(
    {
      slug: "bookings",
      name: "cancel",
      values: { reason: "", amount: "10001", extra: 1 },
    },
    user,
  );
  assert.equal(rejected.ok, false);
  assert.ok(rejected.fieldErrors?.reason);
  assert.ok(rejected.fieldErrors?.amount);
  assert.ok(rejected.fieldErrors?.extra);
  assert.equal(received, undefined);

  const accepted = await runtime.runAction(
    {
      slug: "bookings",
      name: "cancel",
      values: { reason: "ok", amount: "1250" },
    },
    user,
  );
  assert.equal(accepted.ok, true);
  assert.deepEqual(received, { reason: "ok", amount: "1250" });
});

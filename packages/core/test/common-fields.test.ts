import assert from "node:assert/strict";
import { test } from "node:test";

import {
  actionFormOptions,
  commonFieldOptions,
  definePolicies,
  formatPhoneNumber,
  mappingContext,
  normalizeCommonField,
  resolveFormFieldOptions,
  splitPhoneNumber,
  type CurrentUser,
  type DashildMetadata,
  type FieldMetadata,
  type ModelMetadata,
  type ResourceDefinition,
} from "../src/index.js";
import {
  createDashildRuntime,
  parseActionInput,
  parseWriteInput,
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

test("common fields normalize locale, timezone, country and phone", () => {
  assert.deepEqual(normalizeCommonField("locale", "es", {}, "en"), {
    ok: true,
    value: "es-ES",
  });
  assert.deepEqual(normalizeCommonField("locale", "en_gb", {}, "en"), {
    ok: true,
    value: "en-GB",
  });
  assert.equal(normalizeCommonField("locale", "xx-YY", {}, "es").ok, false);
  assert.deepEqual(
    normalizeCommonField("timezone", "europe/madrid", {}, "en"),
    { ok: true, value: "Europe/Madrid" },
  );
  assert.equal(
    normalizeCommonField("timezone", "Mars/Olympus", {}, "en").ok,
    false,
  );
  assert.deepEqual(normalizeCommonField("country", "es", {}, "en"), {
    ok: true,
    value: "ES",
  });
  assert.equal(normalizeCommonField("country", "ZZ", {}, "en").ok, false);
  assert.deepEqual(
    normalizeCommonField(
      "phone",
      "612 34 56 78",
      { defaultCountry: "ES" },
      "en",
    ),
    { ok: true, value: "+34612345678" },
  );
  assert.deepEqual(
    normalizeCommonField("phone", "+1 (416) 555-0199", {}, "en"),
    { ok: true, value: "+14165550199" },
  );
  assert.equal(
    normalizeCommonField(
      "phone",
      "+1 (416) 555-0199",
      { only: ["ES"] },
      "es",
    ).ok,
    false,
  );
  assert.deepEqual(
    normalizeCommonField(
      "country",
      "ES",
      { exclude: ["US"] },
      "en",
    ),
    { ok: true, value: "ES" },
  );
  assert.equal(
    normalizeCommonField("country", "US", { exclude: ["US"] }, "en").ok,
    false,
  );
});

test("common field options are localized, filtered and grouped", () => {
  const countries = commonFieldOptions("country", { only: ["ES", "US"] }, "es");
  assert.deepEqual(
    countries.map((option) => option.value),
    ["ES", "US"],
  );
  assert.equal(countries[0]?.label, "España");
  assert.equal(countries[1]?.label, "Estados Unidos");

  const locales = commonFieldOptions("locale", { only: ["es", "en"] }, "en");
  assert.deepEqual(
    new Set(locales.map((option) => option.value)),
    new Set(["es-ES", "en-US"]),
  );

  const zones = commonFieldOptions(
    "timezone",
    { only: ["Europe/Madrid", "UTC"] },
    "en",
    "Europe/Madrid",
  );
  assert.deepEqual(
    zones.map((option) => option.value),
    ["Europe/Madrid", "UTC"],
  );
  assert.equal(zones[0]?.group, "Europe");
  assert.equal(zones[1]?.group, "UTC");

  const phones = commonFieldOptions("phone", { only: ["ES", "US"] }, "es");
  assert.match(phones.find((option) => option.value === "ES")?.label ?? "", /\+34/);
  assert.match(phones.find((option) => option.value === "US")?.label ?? "", /\+1/);
});

test("phone helpers split and format E.164 values", () => {
  assert.deepEqual(splitPhoneNumber("+34612345678", "US"), {
    country: "ES",
    national: "612345678",
  });
  assert.equal(formatPhoneNumber("ES", "612345678"), "+34612345678");
  assert.equal(formatPhoneNumber("ES", "612"), "+34612");
  assert.equal(formatPhoneNumber("ES", ""), "");
});

test("common form and action options merge explicit options with generated ones", () => {
  const fields = [
    { field: "country", type: "country" as const },
    { field: "language", type: "locale" as const, only: ["es-ES"] },
    { field: "name", type: "text" as const },
  ];
  const resolved = resolveFormFieldOptions(fields, "es", "Europe/Madrid", {
    country: [{ value: "XX", label: "Custom" }],
  });
  assert.deepEqual(resolved.country, [{ value: "XX", label: "Custom" }]);
  assert.deepEqual(
    resolved.language?.map((option) => option.value),
    ["es-ES"],
  );
  assert.equal(resolved.name, undefined);

  const actionOptions = actionFormOptions(
    [
      {
        name: "assign",
        form: [
          { field: "phone", type: "phone", defaultCountry: "ES" },
          { field: "reason", type: "text" },
        ],
      },
      { name: "noop" },
    ],
    "en",
  );
  assert.ok(actionOptions.assign?.phone?.length);
  assert.equal(actionOptions.assign?.reason, undefined);
  assert.equal(actionOptions.noop, undefined);
});

const customerModel: ModelMetadata = {
  name: "Customer",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "language", isRequired: false }),
    field({ name: "timezone", isRequired: false }),
    field({ name: "country", isRequired: false }),
    field({ name: "phone", isRequired: false }),
  ],
};

const customerMetadata: DashildMetadata = {
  formatVersion: 1,
  schemaPath: "/tmp/schema.prisma",
  models: [customerModel],
  enums: [],
};

const customerResource: ResourceDefinition = {
  model: "Customer",
  navigation: { label: "Customers", slug: "customers" },
  policy: { scope: "public" },
  table: { columns: [] },
  form: {
    fields: [
      { field: "language", type: "locale" },
      { field: "timezone", type: "timezone", exclude: ["Asia/Tokyo"] },
      { field: "country", type: "country", only: ["ES", "US"] },
      { field: "phone", type: "phone", defaultCountry: "ES" },
    ],
  },
};

test("formOptions generates common field options on the server", async () => {
  const runtime = createDashildRuntime<CurrentUser>({
    prisma: {},
    metadata: customerMetadata,
    resources: [customerResource],
    policies: definePolicies({
      resources: { Customer: { scope: () => ({}) } },
    }),
    locale: "es",
    timezone: "Europe/Madrid",
  });

  const options = await runtime.formOptions(customerResource, { id: "u1" });
  assert.ok(options.language?.some((option) => option.value === "es-ES"));
  assert.ok(
    options.timezone?.some(
      (option) => option.value === "Europe/Madrid" && option.group === "Europe",
    ),
  );
  assert.deepEqual(
    options.country?.map((option) => option.value),
    ["ES", "US"],
  );
  assert.match(
    options.phone?.find((option) => option.value === "ES")?.label ?? "",
    /España/,
  );
});

test("writes normalize common fields and enforce only/exclude restrictions", () => {
  const context = mappingContext(customerMetadata, "es");
  const parsed = parseWriteInput(
    customerResource,
    customerModel,
    context,
    {
      language: "es",
      timezone: "europe/madrid",
      country: "es",
      phone: "612 34 56 78",
    },
    "create",
  );
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.deepEqual(parsed.data, {
    language: "es-ES",
    timezone: "Europe/Madrid",
    country: "ES",
    phone: "+34612345678",
  });

  const invalid = parseWriteInput(
    customerResource,
    customerModel,
    context,
    {
      language: "xx-YY",
      timezone: "Asia/Tokyo",
      country: "FR",
      phone: "not a phone",
    },
    "create",
  );
  assert.equal(invalid.ok, false);
  if (invalid.ok) return;
  assert.ok(invalid.fieldErrors.language?.[0]);
  assert.match(invalid.fieldErrors.timezone?.[0] ?? "", /zona horaria/);
  assert.ok(invalid.fieldErrors.country?.[0]);
  assert.match(invalid.fieldErrors.phone?.[0] ?? "", /teléfono/);

  const cleared = parseWriteInput(
    customerResource,
    customerModel,
    context,
    { country: "" },
    "update",
  );
  assert.equal(cleared.ok, true);
  if (cleared.ok) assert.deepEqual(cleared.data, { country: null });

  const omitted = parseWriteInput(
    customerResource,
    customerModel,
    context,
    {},
    "update",
  );
  assert.equal(omitted.ok, true);
  if (omitted.ok) assert.deepEqual(omitted.data, {});
});

test("CSV import uses the same normalization and rejects invalid common values", async () => {
  const created: Record<string, unknown>[] = [];
  const runtime = createDashildRuntime<CurrentUser>({
    prisma: {
      customer: {
        create: async (args: { data: Record<string, unknown> }) => {
          created.push(args.data);
          return args.data;
        },
      },
    },
    metadata: customerMetadata,
    resources: [customerResource],
    policies: definePolicies({
      resources: { Customer: { scope: () => ({}) } },
    }),
  });

  const ok = await runtime.importCsv(
    customerResource,
    "country,phone,language\nES,\"612 34 56 78\",es\n",
    { id: "u1" },
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.imported, 1);
  assert.deepEqual(created[0], {
    country: "ES",
    phone: "+34612345678",
    language: "es-ES",
  });

  const withInvalid = await runtime.importCsv(
    customerResource,
    "country,phone\nFR,\"612 34 56 78\"\n",
    { id: "u1" },
  );
  assert.equal(withInvalid.ok, false);
  assert.equal(withInvalid.failed, 1);
});

test("action inputs normalize common fields with the same rules", () => {
  const action = {
    name: "updateContact",
    form: [
      { field: "country", type: "country" as const, only: ["ES"] },
      {
        field: "phone",
        type: "phone" as const,
        required: true,
        defaultCountry: "ES",
      },
      { field: "language", type: "locale" as const },
    ],
  };
  const valid = parseActionInput(
    action,
    { country: "es", phone: "612 34 56 78", language: "en" },
    "en",
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.deepEqual(valid.data, {
      country: "ES",
      phone: "+34612345678",
      language: "en-US",
    });
  }

  const invalid = parseActionInput(
    action,
    { country: "US", phone: "bad" },
    "en",
  );
  assert.equal(invalid.ok, false);
  if (!invalid.ok) {
    assert.ok(invalid.fieldErrors.country);
    assert.ok(invalid.fieldErrors.phone);
  }

  const missing = parseActionInput(action, { country: "ES" }, "en");
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.ok(missing.fieldErrors.phone);
});

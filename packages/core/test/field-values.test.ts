import assert from "node:assert/strict";
import { test } from "node:test";

import {
  commonFieldOptions,
  definePolicies,
  isLinkableUrl,
  mappingContext,
  minutesToTime,
  normalizeColor,
  normalizeCommonField,
  normalizeTime,
  normalizeUrl,
  timeToMinutes,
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

test("colors normalize to uppercase hex with optional shorthand and alpha", () => {
  assert.deepEqual(normalizeColor("#fff", {}, "en"), {
    ok: true,
    value: "#FFFFFF",
  });
  assert.deepEqual(normalizeColor("315faa", {}, "en"), {
    ok: true,
    value: "#315FAA",
  });
  assert.deepEqual(normalizeColor("#AbC", { allowAlpha: true }, "en"), {
    ok: true,
    value: "#AABBCC",
  });
  assert.deepEqual(normalizeColor("#abcd", { allowAlpha: true }, "en"), {
    ok: true,
    value: "#AABBCCDD",
  });
  assert.deepEqual(
    normalizeColor("11223380", { allowAlpha: true }, "en"),
    { ok: true, value: "#11223380" },
  );
  assert.equal(normalizeColor("#11223344", {}, "en").ok, false);
  assert.equal(normalizeColor("#abcd", {}, "en").ok, false);
  assert.equal(normalizeColor("#12345", {}, "es").ok, false);
  assert.match(normalizeColor("#12345", {}, "es").message ?? "", /hexadecimal/);
  assert.deepEqual(normalizeColor("", {}, "en"), { ok: true, value: "" });
});

test("time values are strict HH:mm or HH:mm:ss with optional end of day", () => {
  assert.deepEqual(normalizeTime("09:30", {}, "en"), {
    ok: true,
    value: "09:30",
  });
  assert.equal(normalizeTime("9:30", {}, "en").ok, false);
  assert.equal(normalizeTime("24:00", {}, "en").ok, false);
  assert.deepEqual(normalizeTime("24:00", { allowEndOfDay: true }, "en"), {
    ok: true,
    value: "24:00",
  });
  assert.equal(
    normalizeTime("24:00", { allowEndOfDay: true }, "en").value,
    "24:00",
  );
  assert.deepEqual(
    normalizeTime("09:30:15", { withSeconds: true }, "en"),
    { ok: true, value: "09:30:15" },
  );
  assert.equal(normalizeTime("09:30", { withSeconds: true }, "en").ok, false);
  assert.equal(
    normalizeTime("24:00:15", { withSeconds: true, allowEndOfDay: true }, "en")
      .ok,
    false,
  );
  assert.deepEqual(
    normalizeTime("24:00:00", { withSeconds: true, allowEndOfDay: true }, "en"),
    { ok: true, value: "24:00:00" },
  );

  assert.equal(timeToMinutes("09:30"), 570);
  assert.equal(timeToMinutes("09:30:30"), 570.5);
  assert.equal(timeToMinutes("24:00"), 1440);
  assert.equal(timeToMinutes("24:00:15"), null);
  assert.equal(minutesToTime(570), "09:30");
  assert.equal(minutesToTime(570.5, { withSeconds: true }), "09:30:30");
  assert.equal(minutesToTime(570.5), null);
  assert.equal(minutesToTime(1440), "24:00");
  assert.equal(minutesToTime(1440, { withSeconds: true }), "24:00:00");
});

test("URL validation accepts http(s) and optionally same-origin paths", () => {
  assert.deepEqual(normalizeUrl("https://Example.com/Logo.png", {}, "en"), {
    ok: true,
    value: "https://Example.com/Logo.png",
  });
  assert.equal(normalizeUrl("http://localhost:3000/a", {}, "en").ok, true);
  assert.equal(normalizeUrl("ftp://example.com/a", {}, "en").ok, false);
  assert.equal(normalizeUrl("javascript:alert(1)", {}, "en").ok, false);
  assert.equal(normalizeUrl("https://example.com/a b", {}, "en").ok, false);
  assert.equal(normalizeUrl("/media/logo.png", {}, "en").ok, false);
  assert.deepEqual(
    normalizeUrl(" /media/logo.png#x ", { allowRelative: true }, "en"),
    { ok: true, value: "/media/logo.png#x" },
  );
  assert.equal(
    normalizeUrl("//evil.example/a", { allowRelative: true }, "en").ok,
    false,
  );
  assert.equal(
    normalizeUrl("media/logo.png", { allowRelative: true }, "en").ok,
    false,
  );
  assert.equal(
    normalizeUrl("/a\\b", { allowRelative: true }, "en").ok,
    false,
  );
  assert.match(
    normalizeUrl("bad", {}, "es").message ?? "",
    /URL http\(s\)/,
  );
  assert.equal(isLinkableUrl("https://example.com"), true);
  assert.equal(isLinkableUrl("/media/logo.png"), true);
  assert.equal(isLinkableUrl("javascript:alert(1)"), false);
});

test("currency uses the ISO 4217 catalog with localized labels", () => {
  assert.deepEqual(normalizeCommonField("currency", "eur", {}, "en"), {
    ok: true,
    value: "EUR",
  });
  assert.equal(normalizeCommonField("currency", "EURO", {}, "es").ok, false);
  assert.match(
    normalizeCommonField("currency", "EURO", {}, "es").message ?? "",
    /moneda ISO 4217/,
  );
  assert.equal(
    normalizeCommonField("currency", "USD", { only: ["EUR"] }, "en").ok,
    false,
  );
  assert.equal(
    normalizeCommonField("currency", "EUR", { exclude: ["EUR"] }, "en").ok,
    false,
  );

  const options = commonFieldOptions(
    "currency",
    { only: ["eur", "USD"] },
    "es",
  );
  assert.deepEqual(
    new Set(options.map((option) => option.value)),
    new Set(["EUR", "USD"]),
  );
  assert.match(
    options.find((option) => option.value === "EUR")?.label ?? "",
    /Euro \(EUR, €\)/,
  );
  const all = commonFieldOptions("currency", {}, "en");
  assert.ok(all.length > 150);
  assert.ok(all.some((option) => option.value === "JPY"));
});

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

const settingsModel: ModelMetadata = {
  name: "BusinessSettings",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "color", isRequired: false }),
    field({ name: "openTime", isRequired: false }),
    field({ name: "logoUrl", isRequired: false }),
    field({ name: "currency", isRequired: false }),
  ],
};

const settingsMetadata: DashildMetadata = {
  formatVersion: 1,
  schemaPath: "/tmp/schema.prisma",
  models: [settingsModel],
  enums: [],
};

const settingsResource: ResourceDefinition = {
  model: "BusinessSettings",
  navigation: { label: "Settings", slug: "settings" },
  policy: { scope: "public" },
  table: { columns: [] },
  form: {
    fields: [
      {
        field: "color",
        type: "color",
        allowAlpha: true,
        presets: ["#315FAA", { value: "#fff", label: "White" }],
      },
      { field: "openTime", type: "time", withSeconds: true, allowEndOfDay: true },
      { field: "logoUrl", type: "url", allowRelative: true },
      { field: "currency", type: "currency", only: ["EUR", "USD"] },
    ],
  },
};

test("writes normalize color, time, url and currency consistently", () => {
  const context = mappingContext(settingsMetadata, "es");
  const parsed = parseWriteInput(
    settingsResource,
    settingsModel,
    context,
    {
      color: "#abc8",
      openTime: "09:05:30",
      logoUrl: " /media/logo.png ",
      currency: "eur",
    },
    "create",
  );
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.deepEqual(parsed.data, {
    color: "#AABBCC88",
    openTime: "09:05:30",
    logoUrl: "/media/logo.png",
    currency: "EUR",
  });

  const invalid = parseWriteInput(
    settingsResource,
    settingsModel,
    context,
    {
      color: "#12",
      openTime: "25:00",
      logoUrl: "/\\evil",
      currency: "EURO",
    },
    "create",
  );
  assert.equal(invalid.ok, false);
  if (invalid.ok) return;
  assert.ok(invalid.fieldErrors.color?.[0]);
  assert.match(invalid.fieldErrors.openTime?.[0] ?? "", /hora/);
  assert.ok(invalid.fieldErrors.logoUrl?.[0]);
  assert.ok(invalid.fieldErrors.currency?.[0]);

  const cleared = parseWriteInput(
    settingsResource,
    settingsModel,
    context,
    { color: "", openTime: "", logoUrl: "", currency: "" },
    "update",
  );
  assert.equal(cleared.ok, true);
  if (cleared.ok) {
    assert.deepEqual(cleared.data, {
      color: null,
      openTime: null,
      logoUrl: null,
      currency: null,
    });
  }
});

test("CSV import normalizes the new field types and reports invalid rows", async () => {
  const created: Record<string, unknown>[] = [];
  const runtime = createDashildRuntime<CurrentUser>({
    prisma: {
      businessSettings: {
        create: async (args: { data: Record<string, unknown> }) => {
          created.push(args.data);
          return args.data;
        },
      },
    },
    metadata: settingsMetadata,
    resources: [settingsResource],
    policies: definePolicies({
      resources: { BusinessSettings: { scope: () => ({}) } },
    }),
  });

  const ok = await runtime.importCsv(
    settingsResource,
    "color,openTime,logoUrl,currency\n#abc,24:00:00,/media/a.png,eur\n",
    { id: "u1" },
  );
  assert.equal(ok.ok, true);
  assert.deepEqual(created[0], {
    color: "#AABBCC",
    openTime: "24:00:00",
    logoUrl: "/media/a.png",
    currency: "EUR",
  });

  const failed = await runtime.importCsv(
    settingsResource,
    "color,openTime,logoUrl,currency\nnope,24:00,https://x.test/a,ZZZ\n",
    { id: "u1" },
  );
  assert.equal(failed.ok, false);
  assert.equal(failed.failed, 1);
});

test("action inputs normalize the new fields and formOptions exposes currency", async () => {
  const action = {
    name: "updateSettings",
    form: [
      { field: "color", type: "color" as const, allowAlpha: false },
      { field: "openTime", type: "time" as const, allowEndOfDay: true },
      { field: "logoUrl", type: "url" as const },
      { field: "currency", type: "currency" as const, only: ["EUR", "USD"] },
    ],
  };
  const valid = parseActionInput(
    action,
    {
      color: "#abc",
      openTime: "24:00",
      logoUrl: "https://example.com/logo.png",
      currency: "usd",
    },
    "en",
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.deepEqual(valid.data, {
      color: "#AABBCC",
      openTime: "24:00",
      logoUrl: "https://example.com/logo.png",
      currency: "USD",
    });
  }

  const invalid = parseActionInput(
    action,
    {
      color: "#12345",
      openTime: "25:00",
      logoUrl: "/relative",
      currency: "GBP",
    },
    "en",
  );
  assert.equal(invalid.ok, false);
  if (!invalid.ok) {
    assert.ok(invalid.fieldErrors.color);
    assert.ok(invalid.fieldErrors.openTime);
    assert.ok(invalid.fieldErrors.logoUrl);
    assert.ok(invalid.fieldErrors.currency);
  }

  const runtime = createDashildRuntime<CurrentUser>({
    prisma: {},
    metadata: settingsMetadata,
    resources: [settingsResource],
    policies: definePolicies({
      resources: { BusinessSettings: { scope: () => ({}) } },
    }),
    locale: "es",
  });
  const options = await runtime.formOptions(settingsResource, { id: "u1" });
  assert.deepEqual(
    new Set(options.currency?.map((option) => option.value)),
    new Set(["EUR", "USD"]),
  );
  assert.equal(options.color, undefined);
});

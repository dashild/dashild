import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import type {
  DashildMetadata,
  FieldMetadata,
  ModelMetadata,
} from "@dashild/core";

import {
  analyzeResourceSource,
  formatDoctor,
  runDoctor,
} from "../src/doctor.js";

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

const user: ModelMetadata = {
  name: "User",
  fields: [
    field({ name: "id", isId: true, isReadOnly: true }),
    field({ name: "name" }),
    field({
      name: "organization",
      type: "Organization",
      kind: "object",
      isRequired: false,
    }),
  ],
};

const organization: ModelMetadata = {
  name: "Organization",
  fields: [field({ name: "id", isId: true }), field({ name: "name" })],
};

const metadata: DashildMetadata = {
  formatVersion: 1,
  schemaPath: "/tmp/schema.prisma",
  models: [user, organization],
  enums: [],
};

const valid = `import { defineResource } from "@dashild/core";

export const userResource = defineResource({
  model: "User",
  navigation: { label: "Users", slug: "users" },
  policy: { scope: "organization" },
  table: {
    columns: [{ field: "name" }, { field: "organization", display: "name" }],
  },
  form: { fields: [{ field: "name", type: "text" }] },
});
`;

test("doctor: a valid resource has no issues", () => {
  const report = analyzeResourceSource(valid, "user.ts", metadata);
  assert.equal(report.model, "User");
  assert.equal(report.slug, "users");
  assert.deepEqual(report.issues, []);
});

test("doctor: a missing field is reported with file and line", () => {
  const source = valid.replace('{ field: "name" }', '{ field: "legacyCode" }');
  const report = analyzeResourceSource(source, "user.ts", metadata);
  const issue = report.issues.find((entry) =>
    entry.message.includes("legacyCode"),
  );

  assert.ok(issue);
  assert.equal(issue.severity, "error");
  assert.equal(issue.file, "user.ts");
  assert.equal(issue.line, 8);
  assert.match(issue.suggestion ?? "", /add the field/);
});

test("doctor: a resource without policy fails closed", () => {
  const source = valid.replace('  policy: { scope: "organization" },\n', "");
  const report = analyzeResourceSource(source, "user.ts", metadata);
  const issue = report.issues.find((entry) =>
    entry.message.includes("no policy"),
  );

  assert.ok(issue);
  assert.equal(issue.severity, "error");
  assert.equal(issue.line, 3);
});

test("doctor: a model missing from metadata is an error", () => {
  const source = valid.replace('model: "User"', 'model: "Ghost"');
  const report = analyzeResourceSource(source, "user.ts", metadata);
  const issue = report.issues.find((entry) =>
    entry.message.includes("Ghost"),
  );

  assert.ok(issue);
  assert.equal(issue.severity, "error");
  assert.equal(issue.line, 4);
});

test("doctor: a relation display field must exist", () => {
  const source = valid.replace('display: "name"', 'display: "missing"');
  const report = analyzeResourceSource(source, "user.ts", metadata);
  const issue = report.issues.find((entry) =>
    entry.message.includes("missing"),
  );

  assert.ok(issue);
  assert.equal(issue.severity, "error");
});

test("doctor: duplicate slugs are reported in both files", () => {
  const directory = mkdtempSync(join(tmpdir(), "dashild-doctor-"));

  try {
    const metadataPath = join(
      directory,
      "src/generated/dashild/dashild-metadata.json",
    );
    mkdirSync(join(directory, "src/generated/dashild"), { recursive: true });
    writeFileSync(metadataPath, JSON.stringify(metadata), "utf8");

    const resources = join(directory, "src/dashild/resources");
    mkdirSync(resources, { recursive: true });
    mkdirSync(join(directory, "src/dashild/actions"), { recursive: true });
    writeFileSync(
      join(directory, "src/dashild/policies.ts"),
      `import { definePolicies } from "@dashild/core";
export const policies = definePolicies({
  resources: {
    User: { scope: () => ({}) },
    Organization: { scope: () => ({}) },
  },
});
`,
      "utf8",
    );
    writeFileSync(join(resources, "user.ts"), valid, "utf8");
    const ghost = valid
      .replace('model: "User"', 'model: "Organization"')
      .replace('{ field: "organization", display: "name" }', "");
    writeFileSync(join(resources, "ghost.ts"), ghost, "utf8");

    const report = runDoctor({
      cwd: directory,
      dir: "src/dashild/resources",
    });

    assert.equal(report.ok, false);
    assert.equal(report.errors, 2);
    assert.equal(
      report.resources.filter((resource) =>
        resource.issues.some((issue) => issue.message.includes("Duplicate")),
      ).length,
      2,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("doctor: rejects editable relations whose target has no resource", () => {
  const directory = mkdtempSync(join(tmpdir(), "dashild-doctor-relation-"));

  try {
    mkdirSync(join(directory, "src/generated/dashild"), { recursive: true });
    writeFileSync(
      join(directory, "src/generated/dashild/dashild-metadata.json"),
      JSON.stringify(metadata),
      "utf8",
    );
    const resources = join(directory, "src/dashild/resources");
    mkdirSync(resources, { recursive: true });
    mkdirSync(join(directory, "src/dashild/actions"), { recursive: true });
    writeFileSync(
      join(directory, "src/dashild/policies.ts"),
      `import { definePolicies } from "@dashild/core";
export const policies = definePolicies({
  resources: { User: { scope: () => ({}) } },
});
`,
      "utf8",
    );
    const relationResource = valid.replace(
      'form: { fields: [{ field: "name", type: "text" }] },',
      `form: {
    fields: [
      { field: "name", type: "text" },
      { field: "organization", type: "relation", relation: "organization", display: "name" },
    ],
  },`,
    );
    writeFileSync(join(resources, "user.ts"), relationResource, "utf8");

    const report = runDoctor({
      cwd: directory,
      dir: "src/dashild/resources",
    });
    assert.equal(report.ok, false);
    assert.ok(
      report.resources[0]?.issues.some((issue) =>
        issue.message.includes('targets model "Organization"'),
      ),
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("doctor: checks policies and action handlers", () => {
  const directory = mkdtempSync(join(tmpdir(), "dashild-doctor-policy-"));

  try {
    mkdirSync(join(directory, "src/generated/dashild"), { recursive: true });
    mkdirSync(join(directory, "src/dashild/resources"), { recursive: true });
    mkdirSync(join(directory, "src/dashild/actions"), { recursive: true });

    writeFileSync(
      join(directory, "src/generated/dashild/dashild-metadata.json"),
      JSON.stringify(metadata),
      "utf8",
    );

    writeFileSync(
      join(directory, "src/dashild/resources/user.ts"),
      `import { defineResource } from "@dashild/core";

export const userResource = defineResource({
  model: "User",
  navigation: { label: "Users", slug: "users" },
  policy: { scope: "organization" },
  table: {
    columns: [{ field: "name" }],
    actions: [{ name: "export", requires: "export" }],
  },
  form: { fields: [{ field: "name", type: "text" }] },
});
`,
      "utf8",
    );

    writeFileSync(
      join(directory, "src/dashild/policies.ts"),
      `import { definePolicies } from "@dashild/core";

export const policies = definePolicies({
  resources: {
    User: { scope: () => ({}) },
  },
});
`,
      "utf8",
    );

    writeFileSync(
      join(directory, "src/dashild/actions/index.ts"),
      `export const resourceActions = { User: {} };\n`,
      "utf8",
    );

    const first = runDoctor({
      cwd: directory,
      dir: "src/dashild/resources",
    });

    assert.ok(
      first.resources[0]?.issues.some((issue) =>
        issue.message.includes('Action "export" has no handler'),
      ),
    );
    assert.ok(
      first.resources[0]?.issues.some((issue) =>
        issue.message.includes('requires policy "export"'),
      ),
    );

    writeFileSync(
      join(directory, "src/dashild/actions/index.ts"),
      `export const resourceActions = {\n  User: { export: async () => ({ ok: true }) },\n} satisfies Record<string, Record<string, unknown>>;\n`,
      "utf8",
    );
    writeFileSync(
      join(directory, "src/dashild/policies.ts"),
      `import { definePolicies } from "@dashild/core";

export const policies = definePolicies({
  resources: {
    User: {
      scope: () => ({}),
      can: { export: () => true },
    },
  },
});
`,
      "utf8",
    );

    const second = runDoctor({
      cwd: directory,
      dir: "src/dashild/resources",
    });

    assert.equal(second.errors, 0);
    assert.equal(second.resources[0]?.issues.length, 0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("doctor: a missing policy entry is an error when policies.ts exists", () => {
  const directory = mkdtempSync(join(tmpdir(), "dashild-doctor-entry-"));

  try {
    mkdirSync(join(directory, "src/generated/dashild"), { recursive: true });
    mkdirSync(join(directory, "src/dashild/resources"), { recursive: true });
    mkdirSync(join(directory, "src/dashild/actions"), { recursive: true });

    writeFileSync(
      join(directory, "src/generated/dashild/dashild-metadata.json"),
      JSON.stringify(metadata),
      "utf8",
    );
    writeFileSync(
      join(directory, "src/dashild/resources/user.ts"),
      `import { defineResource } from "@dashild/core";
export const userResource = defineResource({
  model: "User",
  navigation: { label: "Users", slug: "users" },
  policy: { scope: "organization" },
  table: { columns: [{ field: "name" }] },
  form: { fields: [{ field: "name", type: "text" }] },
});
`,
      "utf8",
    );
    writeFileSync(
      join(directory, "src/dashild/policies.ts"),
      `import { definePolicies } from "@dashild/core";
export const policies = definePolicies({
  resources: {
    Organization: { scope: () => ({}) },
  },
});
`,
      "utf8",
    );

    const report = runDoctor({
      cwd: directory,
      dir: "src/dashild/resources",
    });

    assert.ok(
      report.resources[0]?.issues.some((issue) =>
        issue.message.includes('No policy entry for model "User"'),
      ),
    );
    assert.equal(report.errors, 1);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("doctor: make:action assignments count as handlers", () => {
  const directory = mkdtempSync(join(tmpdir(), "dashild-doctor-assign-"));

  try {
    mkdirSync(join(directory, "src/generated/dashild"), { recursive: true });
    mkdirSync(join(directory, "src/dashild/resources"), { recursive: true });
    mkdirSync(join(directory, "src/dashild/actions"), { recursive: true });

    writeFileSync(
      join(directory, "src/generated/dashild/dashild-metadata.json"),
      JSON.stringify(metadata),
      "utf8",
    );
    writeFileSync(
      join(directory, "src/dashild/resources/user.ts"),
      `import { defineResource } from "@dashild/core";
export const userResource = defineResource({
  model: "User",
  navigation: { label: "Users", slug: "users" },
  policy: { scope: "organization" },
  table: {
    columns: [{ field: "name" }],
    actions: [{ name: "export" }],
  },
  form: { fields: [{ field: "name", type: "text" }] },
});
`,
      "utf8",
    );
    writeFileSync(
      join(directory, "src/dashild/policies.ts"),
      `import { definePolicies } from "@dashild/core";
export const policies = definePolicies({
  resources: {
    User: { scope: () => ({}) },
  },
});
`,
      "utf8",
    );
    // Exactly what `dashild make:action User export` appends.
    writeFileSync(
      join(directory, "src/dashild/actions/index.ts"),
      `import type { ActionHandler } from "@dashild/core";

export const resourceActions: Record<string, Record<string, ActionHandler>> =
  {};

resourceActions.User = {
  ...resourceActions.User,
  export: async (_context) => ({ ok: true }),
};
`,
      "utf8",
    );

    const report = runDoctor({
      cwd: directory,
      dir: "src/dashild/resources",
    });

    assert.equal(report.errors, 0);
    assert.ok(
      !report.resources[0]?.issues.some((issue) =>
        issue.message.includes('Action "export" has no handler'),
      ),
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("doctor: warns about common field catalog values and restrictions", () => {
  const source = valid
    .replace(
      'form: { fields: [{ field: "name", type: "text" }] },',
      `form: {
    fields: [
      { field: "name", type: "country", only: ["ES", "Narnia"], exclude: ["XX"], defaultCountry: "ES" },
      { field: "name", type: "phone", defaultCountry: "ZZ" },
    ],
  },`,
    )
    .replace(
      'table: {\n    columns: [{ field: "name" }, { field: "organization", display: "name" }],\n  },',
      `table: {
    columns: [{ field: "name" }, { field: "organization", display: "name" }],
    actions: [
      {
        name: "export",
        form: [{ field: "locale", type: "locale", only: ["not-a-locale"] }],
      },
    ],
  },`,
    );

  const report = analyzeResourceSource(source, "user.ts", metadata);
  const messages = report.issues.map((issue) => issue.message);
  assert.ok(messages.some((message) => message.includes('"Narnia" is not a known country value')));
  assert.ok(messages.some((message) => message.includes('"XX" is not a known country value')));
  assert.ok(messages.some((message) => message.includes("defaultCountry") && message.includes("phone")));
  assert.ok(messages.some((message) => message.includes('"ZZ" is not a known phone country code')));
  assert.ok(messages.some((message) => message.includes('"not-a-locale" is not a known locale value')));
  assert.ok(
    report.issues
      .filter((issue) => issue.message.includes("known") || issue.message.includes("defaultCountry"))
      .every((issue) => issue.severity === "warning"),
  );
});

function writeValidProject(directory: string): void {
  mkdirSync(join(directory, "src/generated/dashild"), { recursive: true });
  mkdirSync(join(directory, "src/dashild/resources"), { recursive: true });
  mkdirSync(join(directory, "src/dashild/actions"), { recursive: true });
  writeFileSync(
    join(directory, "src/generated/dashild/dashild-metadata.json"),
    JSON.stringify(metadata),
    "utf8",
  );
  writeFileSync(
    join(directory, "src/dashild/resources/user.ts"),
    valid,
    "utf8",
  );
  writeFileSync(
    join(directory, "src/dashild/policies.ts"),
    `import { definePolicies } from "@dashild/core";
export const policies = definePolicies({
  resources: { User: { scope: () => ({}) } },
});
`,
    "utf8",
  );
  writeFileSync(
    join(directory, "src/dashild/actions/index.ts"),
    "export const resourceActions = {};\n",
    "utf8",
  );
}

test("doctor: npm app without Prisma overrides reports two warnings and stays ok", () => {
  const directory = mkdtempSync(join(tmpdir(), "dashild-doctor-npm-missing-"));
  try {
    writeValidProject(directory);
    writeFileSync(
      join(directory, "package.json"),
      JSON.stringify({ name: "app" }, null, 2),
      "utf8",
    );

    const report = runDoctor({
      cwd: directory,
      dir: "src/dashild/resources",
    });

    assert.equal(report.ok, true);
    assert.equal(report.errors, 0);
    assert.equal(report.warnings, 2);
    assert.equal(report.diagnostics.length, 2);
    assert.deepEqual(
      report.diagnostics.map((issue) => issue.severity),
      ["warning", "warning"],
    );
    assert.ok(
      report.diagnostics.some((issue) =>
        issue.message.includes('Prisma 7 transitive override "effect" is missing'),
      ),
    );
    assert.ok(
      report.diagnostics.some((issue) =>
        issue.message.includes('Prisma 7 transitive override "mysql2" is missing'),
      ),
    );
    for (const issue of report.diagnostics) {
      assert.equal(issue.file, "package.json");
      assert.match(issue.suggestion ?? "", /"overrides"/);
      assert.match(issue.suggestion ?? "", /"\^3\.22\.6"/);
      assert.match(issue.suggestion ?? "", /"\^3\.27\.0"/);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("doctor: npm app with valid Prisma overrides has no diagnostics", () => {
  const directory = mkdtempSync(join(tmpdir(), "dashild-doctor-npm-valid-"));
  try {
    writeValidProject(directory);
    writeFileSync(
      join(directory, "package.json"),
      JSON.stringify(
        {
          name: "app",
          overrides: { effect: "^3.22.6", mysql2: "^3.27.0" },
        },
        null,
        2,
      ),
      "utf8",
    );

    const report = runDoctor({
      cwd: directory,
      dir: "src/dashild/resources",
    });

    assert.equal(report.ok, true);
    assert.equal(report.diagnostics.length, 0);
    assert.equal(report.warnings, 0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("doctor: exact minimum versions satisfy the Prisma override check", () => {
  const directory = mkdtempSync(join(tmpdir(), "dashild-doctor-npm-exact-"));
  try {
    writeValidProject(directory);
    writeFileSync(
      join(directory, "package.json"),
      JSON.stringify(
        {
          name: "app",
          overrides: { effect: "3.22.1", mysql2: "3.24.7" },
        },
        null,
        2,
      ),
      "utf8",
    );

    const report = runDoctor({
      cwd: directory,
      dir: "src/dashild/resources",
    });

    assert.equal(report.diagnostics.length, 0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("doctor: yarn app with valid resolutions has no diagnostics", () => {
  const directory = mkdtempSync(join(tmpdir(), "dashild-doctor-yarn-"));
  try {
    writeValidProject(directory);
    writeFileSync(join(directory, "yarn.lock"), "", "utf8");
    writeFileSync(
      join(directory, "package.json"),
      JSON.stringify(
        {
          name: "app",
          resolutions: { effect: "^3.22.6", mysql2: "^3.27.0" },
        },
        null,
        2,
      ),
      "utf8",
    );

    const report = runDoctor({
      cwd: directory,
      dir: "src/dashild/resources",
    });

    assert.equal(report.diagnostics.length, 0);
    assert.equal(report.warnings, 0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("doctor: pnpm workspace overrides are read with single or double quotes", () => {
  const directory = mkdtempSync(join(tmpdir(), "dashild-doctor-pnpm-valid-"));
  try {
    writeValidProject(directory);
    writeFileSync(
      join(directory, "package.json"),
      JSON.stringify({ name: "app" }, null, 2),
      "utf8",
    );
    writeFileSync(
      join(directory, "pnpm-workspace.yaml"),
      [
        "allowBuilds:",
        "  prisma: true",
        "overrides:",
        "  'effect': '^3.22.6'",
        '  "mysql2": "^3.27.0"',
        "",
      ].join("\n"),
      "utf8",
    );

    const report = runDoctor({
      cwd: directory,
      dir: "src/dashild/resources",
    });

    assert.equal(report.diagnostics.length, 0);
    assert.equal(report.warnings, 0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("doctor: pnpm reports missing or outdated Prisma overrides", () => {
  const directory = mkdtempSync(join(tmpdir(), "dashild-doctor-pnpm-old-"));
  try {
    writeValidProject(directory);
    writeFileSync(
      join(directory, "package.json"),
      JSON.stringify({ name: "app" }, null, 2),
      "utf8",
    );
    writeFileSync(
      join(directory, "pnpm-workspace.yaml"),
      ["overrides:", '  "effect": "^3.20.0"', ""].join("\n"),
      "utf8",
    );

    const report = runDoctor({
      cwd: directory,
      dir: "src/dashild/resources",
    });

    assert.equal(report.diagnostics.length, 2);
    const effect = report.diagnostics.find((issue) =>
      issue.message.includes('"effect"'),
    );
    const mysql2 = report.diagnostics.find((issue) =>
      issue.message.includes('"mysql2"'),
    );
    assert.ok(effect);
    assert.equal(effect.file, "pnpm-workspace.yaml");
    assert.equal(effect.line, 2);
    assert.match(effect.message, /below the patched minimum 3\.22\.1/);
    assert.ok(mysql2);
    assert.equal(mysql2.file, "pnpm-workspace.yaml");
    assert.match(mysql2.message, /is missing/);
    assert.match(effect.suggestion ?? "", /overrides:/);
    assert.match(effect.suggestion ?? "", /\^3\.27\.0/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("doctor: pnpm does not duplicate warnings when overrides exist in both files", () => {
  const directory = mkdtempSync(join(tmpdir(), "dashild-doctor-pnpm-dupe-"));
  try {
    writeValidProject(directory);
    writeFileSync(
      join(directory, "package.json"),
      JSON.stringify(
        {
          name: "app",
          pnpm: { overrides: { effect: "^3.20.0", mysql2: "^3.20.0" } },
        },
        null,
        2,
      ),
      "utf8",
    );
    writeFileSync(
      join(directory, "pnpm-workspace.yaml"),
      [
        "overrides:",
        '  "effect": "^3.20.0"',
        '  "mysql2": "^3.20.0"',
        "",
      ].join("\n"),
      "utf8",
    );

    const report = runDoctor({
      cwd: directory,
      dir: "src/dashild/resources",
    });

    assert.equal(report.diagnostics.length, 2);
    assert.equal(report.warnings, 2);
    assert.equal(
      report.diagnostics.filter((issue) => issue.message.includes('"effect"'))
        .length,
      1,
    );
    assert.equal(
      report.diagnostics.filter((issue) => issue.message.includes('"mysql2"'))
        .length,
      1,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("doctor: formatDoctor prints the Project section and diagnostics", () => {
  const directory = mkdtempSync(join(tmpdir(), "dashild-doctor-format-"));
  try {
    writeValidProject(directory);
    writeFileSync(
      join(directory, "package.json"),
      JSON.stringify({ name: "app" }, null, 2),
      "utf8",
    );

    const report = runDoctor({
      cwd: directory,
      dir: "src/dashild/resources",
    });
    const output = formatDoctor(report);

    assert.match(output, /^Project:$/m);
    assert.ok(
      output.includes('Prisma 7 transitive override "effect" is missing'),
    );
    assert.ok(output.includes("Suggestion:"));
    assert.ok(output.includes("Result: 0 errors, 2 warnings"));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("doctor: without package.json there are no project diagnostics", () => {
  const directory = mkdtempSync(join(tmpdir(), "dashild-doctor-nopkg-"));
  try {
    writeValidProject(directory);
    const report = runDoctor({
      cwd: directory,
      dir: "src/dashild/resources",
    });

    assert.equal(report.ok, true);
    assert.equal(report.diagnostics.length, 0);
    assert.equal(report.warnings, 0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("doctor: warns about color presets and currency catalog values", () => {
  const source = valid.replace(
    'form: { fields: [{ field: "name", type: "text" }] },',
    `form: {
    fields: [
      { field: "name", type: "color", presets: ["#12345", { value: "#abc" }] },
      { field: "name", type: "currency", only: ["eur", "EURO"] },
    ],
  },`,
  );

  const report = analyzeResourceSource(source, "user.ts", metadata);
  const messages = report.issues.map((issue) => issue.message);
  assert.ok(
    messages.some((message) => message.includes('Color preset "#12345"')),
  );
  assert.ok(
    messages.some((message) => message.includes('"EURO" is not a known currency value')),
  );
  assert.ok(
    !messages.some((message) => message.includes('"eur" is not a known currency value')),
  );
  assert.ok(
    report.issues
      .filter((issue) => issue.message.includes("Color preset") || issue.message.includes("known currency"))
      .every((issue) => issue.severity === "warning"),
  );
});

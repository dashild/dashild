import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { registerWidget } from "../src/register.js";
import {
  generateWidgetFile,
  isChartType,
  isWidgetWidth,
} from "../src/widgets.js";

test("widgets: stats template is a complete file", () => {
  const content = generateWidgetFile({
    name: "RevenueOverview",
    kind: "stats",
  });

  assert.match(content, /import \{ defineWidget \} from "@dashild\/core";/);
  assert.match(content, /export const revenueOverviewWidget = defineWidget\(/);
  assert.match(content, /type: "stats"/);
  assert.match(content, /title: "Revenue Overview"/);
  assert.match(content, /width: "full"/);
  assert.match(content, /async data\(\{ db \}\)/);
});

test("widgets: chart template accepts a type and defaults to half width", () => {
  const content = generateWidgetFile({
    name: "OrdersChart",
    kind: "chart",
    chart: "bar",
  });

  assert.match(content, /type: "chart"/);
  assert.match(content, /chart: "bar"/);
  assert.match(content, /width: "half"/);
  assert.match(content, /labels: \[/);
  assert.match(content, /datasets: \[/);
});

test("widgets: table template has columns and an empty query", () => {
  const content = generateWidgetFile({
    name: "LatestOrders",
    kind: "table",
    width: "two-thirds",
  });

  assert.match(content, /type: "table"/);
  assert.match(content, /width: "two-thirds"/);
  assert.match(content, /columns: \[/);
  assert.match(content, /return \[\];/);
});

test("widgets: chart and width validators reject unknown values", () => {
  assert.equal(isChartType("line"), true);
  assert.equal(isChartType("radar"), false);
  assert.equal(isWidgetWidth("half"), true);
  assert.equal(isWidgetWidth("wide"), false);
});

const panel = `import { definePanel } from "@dashild/core";

export const panel = definePanel({
  title: "Admin",
  path: "/admin",
  resources: [],
  auth: {},
});
`;

const panelWithWidgets = `import { definePanel } from "@dashild/core";

export const panel = definePanel({
  resources: [],
  widgets: [existingWidget],
  auth: {},
});
`;

function fixture(panelSource = panel) {
  const directory = mkdtempSync(join(tmpdir(), "dashild-widget-"));
  mkdirSync(join(directory, "widgets"), { recursive: true });
  const panelPath = join(directory, "panel.ts");
  const widgetFile = join(directory, "widgets/revenue-overview.ts");
  writeFileSync(panelPath, panelSource, "utf8");
  writeFileSync(widgetFile, "export const revenueOverviewWidget = {};\n", "utf8");
  return { directory, panelPath, widgetFile };
}

test("registerWidget: adds the import and a widgets array", () => {
  const f = fixture();

  try {
    const result = registerWidget({
      panelPath: f.panelPath,
      widgetFile: f.widgetFile,
      exportName: "revenueOverviewWidget",
    });

    assert.equal(result.panelUpdated, true);
    const source = readFileSync(f.panelPath, "utf8");
    assert.match(
      source,
      /import \{ revenueOverviewWidget \} from ".\/widgets\/revenue-overview";/,
    );
    assert.match(source, /resources: \[\],/);
    assert.match(source, /widgets: \[\s+revenueOverviewWidget,/);
    assert.ok(!source.includes(",,"));
  } finally {
    rmSync(f.directory, { recursive: true, force: true });
  }
});

test("registerWidget: appends to an existing widgets array", () => {
  const f = fixture(panelWithWidgets);

  try {
    registerWidget({
      panelPath: f.panelPath,
      widgetFile: f.widgetFile,
      exportName: "revenueOverviewWidget",
    });

    const source = readFileSync(f.panelPath, "utf8");
    assert.match(source, /widgets: \[existingWidget, revenueOverviewWidget\]/);
  } finally {
    rmSync(f.directory, { recursive: true, force: true });
  }
});

test("registerWidget: is idempotent", () => {
  const f = fixture();

  try {
    const input = {
      panelPath: f.panelPath,
      widgetFile: f.widgetFile,
      exportName: "revenueOverviewWidget",
    };

    registerWidget(input);
    const afterFirst = readFileSync(f.panelPath, "utf8");
    const second = registerWidget(input);

    assert.equal(second.panelUpdated, false);
    assert.equal(readFileSync(f.panelPath, "utf8"), afterFirst);
    assert.equal(
      afterFirst.match(/revenueOverviewWidget/g)?.length,
      2,
      "one import and one array entry",
    );
  } finally {
    rmSync(f.directory, { recursive: true, force: true });
  }
});

test("registerWidget: missing panel is a warning", () => {
  const f = fixture();

  try {
    rmSync(f.panelPath);
    const result = registerWidget({
      panelPath: f.panelPath,
      widgetFile: f.widgetFile,
      exportName: "revenueOverviewWidget",
    });

    assert.equal(result.panelUpdated, false);
    assert.equal(result.warnings.length, 1);
  } finally {
    rmSync(f.directory, { recursive: true, force: true });
  }
});

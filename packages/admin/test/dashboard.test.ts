import assert from "node:assert/strict";
import { test } from "node:test";

import type { DashboardWidget } from "../src/widgets.js";
import { applyWidgetPreferences } from "../src/widgets.js";
import { parseDashboardFilters } from "../src/dashboard-filters.js";

test("parseDashboardFilters normalizes declared filters and ignores untrusted input", () => {
  const definitions = [
    { field: "range", type: "dateRange" as const, label: { en: "Range", es: "Rango" } },
    { field: "status", type: "select" as const, options: ["OPEN", "CLOSED"] },
    { field: "active", type: "boolean" as const },
    { field: "q", type: "text" as const },
  ];
  const values = parseDashboardFilters(definitions, {
    rangeFrom: "2026-01-01",
    rangeTo: "2026-01-31",
    status: "OPEN",
    active: "true",
    q: "  hello  ",
    extra: "ignored",
  });
  assert.deepEqual(values, {
    rangeFrom: "2026-01-01",
    rangeTo: "2026-01-31",
    range: "2026-01-01..2026-01-31",
    status: "OPEN",
    active: "true",
    q: "hello",
  });

  const invalid = parseDashboardFilters(definitions, {
    rangeFrom: "not-a-date",
    status: "UNKNOWN",
    active: "yes",
    q: "\u0000bad",
  });
  assert.deepEqual(invalid, {});
});

test("parseDashboardFilters applies defaultValue when no query value exists", () => {
  const values = parseDashboardFilters(
    [{ field: "status", type: "select", options: ["OPEN"], defaultValue: "OPEN" }],
    {},
  );
  assert.deepEqual(values, { status: "OPEN" });
});

test("applyWidgetPreferences orders, resizes and hides widgets by stable id", () => {
  const widgets: DashboardWidget[] = [
    { id: "a", type: "stats", items: [], width: "full", sort: 1 },
    { id: "b", type: "chart", chart: "bar", data: { labels: [], datasets: [] }, width: "half", sort: 2 },
    { id: "c", type: "stats", items: [], width: "third", sort: 3 },
  ];
  const applied = applyWidgetPreferences(widgets, {
    order: ["c", "a", "b"],
    widths: { b: "full" },
    hidden: ["a"],
  });
  assert.deepEqual(
    applied.map((widget) => [widget.id, widget.width]),
    [
      ["c", "third"],
      ["b", "full"],
    ],
  );
  assert.equal(applyWidgetPreferences(widgets, null), widgets);
});

test("resolveChartData resolves localized dataset labels", async () => {
  const { resolveChartData } = await import("../src/widgets.js");
  const resolved = resolveChartData(
    {
      labels: ["Jan"],
      datasets: [
        { label: { en: "Bookings", es: "Reservas" }, data: [1] },
        { label: {}, data: [2] },
      ],
    },
    "es",
  );
  assert.equal(resolved.datasets[0]?.label, "Reservas");
  assert.equal(resolved.datasets[1]?.label, "Serie 2");
});

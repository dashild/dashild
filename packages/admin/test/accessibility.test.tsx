import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { AdminShell } from "../src/components/admin-shell.js";
import { DashboardHome } from "../src/components/dashboard-home.js";
import { TableWidgetTable } from "../src/components/dashboard-widgets.js";
import { WidgetChart } from "../src/components/widget-chart.js";
import type { WidgetPreferencesAction } from "../src/types.js";

test("table widgets expose a caption and row/column header scopes", () => {
  const html = renderToStaticMarkup(
    <TableWidgetTable
      locale="en"
      widget={{
        id: "orders",
        type: "table",
        title: "Latest orders",
        width: "full",
        sort: 0,
        columns: [
          { field: "number", label: "Number" },
          { field: "status", label: "Status", format: "badge" },
        ],
        rows: [{ id: "1", number: "A-1", status: "PAID" }],
      }}
    />,
  );
  assert.match(html, /<caption[^>]*>Latest orders<\/caption>/);
  assert.match(html, /<th[^>]*scope="col"[^>]*>Number<\/th>/);
  assert.match(html, /<th[^>]*scope="row"[^>]*>A-1<\/th>/);
});

test("charts resolve localized series labels and expose a summary and data table", () => {
  const html = renderToStaticMarkup(
    <WidgetChart
      locale="es"
      type="bar"
      title="Reservas por mes"
      data={{
        labels: ["Ene", "Feb"],
        datasets: [
          { label: { en: "Bookings", es: "Reservas" }, data: [1, 2] },
          { label: {}, data: [3, 4] },
        ],
      }}
    />,
  );
  assert.match(
    html,
    /role="img"[^>]*aria-label="Reservas por mes: 2 series, 2 puntos\."/,
  );
  assert.match(
    html,
    /<caption[^>]*>Datos del gráfico: Reservas por mes<\/caption>/,
  );
  assert.match(html, /<th[^>]*scope="col"[^>]*>Reservas<\/th>/);
  assert.match(html, /<th[^>]*scope="col"[^>]*>Serie 2<\/th>/);
  assert.match(html, /<th[^>]*scope="row"[^>]*>Ene<\/th>/);
});

test("dashboard dateRange filters label both date inputs", () => {
  const html = renderToStaticMarkup(
    <DashboardHome
      resources={[]}
      widgets={[]}
      path="/admin"
      locale="en"
      filters={[{ field: "range", type: "dateRange", label: "Range" }]}
    />,
  );
  assert.match(html, /<label[^>]*for="dashboard-filter-range"[^>]*>Range<\/label>/);
  assert.match(html, /aria-label="Range From"/);
  assert.match(html, /id="dashboard-filter-range-to"/);
  assert.match(html, /aria-label="Range To"/);
});

test("widget preferences action accepts typed results and legacy void actions", () => {
  const legacy: WidgetPreferencesAction = async () => {};
  const typed: WidgetPreferencesAction = async () => ({
    ok: true,
    message: "Saved",
  });
  assert.equal(typeof legacy, "function");
  assert.equal(typeof typed, "function");
});

test("AdminShell exposes a localized skip link targeting main content", () => {
  const html = renderToStaticMarkup(
    <AdminShell
      title="Acme"
      path="/admin"
      section="Home"
      theme="light"
      themeToggle={false}
      nextPath="/admin"
      groups={[]}
      user={{ name: "Ana", email: "ana@example.com" }}
      locale="en"
    >
      <h1>Content</h1>
    </AdminShell>,
  );
  assert.match(html, /href="#dashild-main-content"/);
  assert.match(html, /Skip to main content/);
  assert.match(html, /<main[^>]*id="dashild-main-content"[^>]*tabindex="-1"/);
  assert.match(html, /focus:ring-foreground/);
});

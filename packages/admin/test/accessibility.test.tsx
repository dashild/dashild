import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime.js";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime.js";

import type {
  FieldDefinition,
  ResourceDefinition,
} from "@dashild/core";
import type {
  NormalizedListParams,
  RelationEditorData,
  RelationManagerData,
} from "@dashild/core/server";

import { actionSuccessMessage } from "../src/components/action-button.js";
import { AdminShell } from "../src/components/admin-shell.js";
import { BytesField } from "../src/components/bytes-field.js";
import { ColorField } from "../src/components/color-field.js";
import { CustomWidgetSlot } from "../src/components/custom-widget-slot.js";
import { DashboardHome } from "../src/components/dashboard-home.js";
import {
  DashboardWidgets,
  TableWidgetTable,
} from "../src/components/dashboard-widgets.js";
import { FilterBar } from "../src/components/filter-bar.js";
import { formatCell } from "../src/components/format-cell.js";
import { NavMain } from "../src/components/nav-main.js";
import { OrganizationSwitcher } from "../src/components/organization-switcher.js";
import { PhoneField } from "../src/components/phone-field.js";
import { RelationEditor } from "../src/components/relation-editor.js";
import { RelationManager } from "../src/components/relation-manager.js";
import { RelationMultiSelect } from "../src/components/relation-multi-select.js";
import {
  renderControl,
  ResourceForm,
} from "../src/components/resource-form.js";
import { ResourceTable } from "../src/components/resource-table.js";
import { RowActions } from "../src/components/row-actions.js";
import { UrlField } from "../src/components/url-field.js";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "../src/ui/breadcrumb.js";
import { Button } from "../src/ui/button.js";
import { Field, FieldError, FieldLabel } from "../src/ui/field.js";
import { Input } from "../src/ui/input.js";
import { SidebarProvider } from "../src/ui/sidebar.js";
import { TooltipProvider } from "../src/ui/tooltip.js";
import { WidgetChart } from "../src/components/widget-chart.js";
import { WidgetPreferencesForm } from "../src/components/widget-preferences-form.js";
import { ThemeScript } from "../src/theme-script.js";
import type { WidgetPreferencesAction } from "../src/types.js";
import type { DashboardWidget } from "../src/widgets.js";
import { applyWidgetPreferences } from "../src/widgets.js";

const routerStub = {
  back() {},
  forward() {},
  refresh() {},
  hmrRefresh() {},
  push() {},
  replace() {},
  prefetch() {},
  experimental_gesturePush() {},
};

/** Renders a client component that calls `useRouter()` outside a Next tree. */
function renderWithRouter(node: ReactNode): string {
  return renderToStaticMarkup(
    <AppRouterContext.Provider value={routerStub as never}>
      {node}
    </AppRouterContext.Provider>,
  );
}

const baseParams: NormalizedListParams = {
  page: 1,
  perPage: 20,
  sort: null,
  direction: "desc",
  search: null,
  filters: [],
};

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
  assert.match(
    html,
    /<div(?=[^>]*data-slot="admin-shell")(?=[^>]*lang="en")[^>]*>/,
  );
  assert.match(html, /<main[^>]*id="dashild-main-content"[^>]*tabindex="-1"/);
  assert.match(html, /focus:ring-foreground/);
});

test("AdminShell applies the resolved locale to the whole shell", () => {
  for (const locale of ["en", "es"] as const) {
    const html = renderToStaticMarkup(
      <AdminShell
        title="Acme"
        path="/admin"
        section="Panel"
        theme="light"
        themeToggle={false}
        nextPath="/admin"
        groups={[]}
        user={{ name: "Ana", email: "ana@example.com" }}
        locale={locale}
      >
        <h1>Content</h1>
      </AdminShell>,
    );
    assert.match(
      html,
      new RegExp(
        `<div(?=[^>]*data-slot="admin-shell")(?=[^>]*lang="${locale}")[^>]*>`,
      ),
    );
    assert.match(html, /<main[^>]*id="dashild-main-content"/);
  }
});

test("AdminShell keeps header, navigation and a single main landmark with localized labels", () => {
  const html = renderToStaticMarkup(
    <AdminShell
      title="Acme"
      path="/admin"
      section="Panel"
      theme="light"
      themeToggle={false}
      nextPath="/admin"
      groups={[
        {
          label: "General",
          resources: [
            { label: "Panel", url: "/admin", kind: "dashboard" },
          ],
        },
      ]}
      user={{ name: "Ana", email: "ana@example.com" }}
      locale="es"
    >
      <h1>Contenido</h1>
    </AdminShell>,
  );
  assert.match(html, /<header[^>]*class="flex h-14/);
  assert.match(html, /<nav[^>]*aria-label="Navegación del panel"/);
  assert.match(html, /<nav[^>]*aria-label="Migas de pan"/);
  assert.match(html, /<span class="sr-only">Mostrar u ocultar barra lateral<\/span>/);
  assert.doesNotMatch(html, /Toggle Sidebar/);
  assert.equal((html.match(/<main\b/g) ?? []).length, 1);
  assert.match(html, /<main[^>]*id="dashild-main-content"/);
  assert.match(html, /<a[^>]*href="#dashild-main-content"/);
  assert.match(html, /Saltar al contenido principal/);
  assert.match(html, /<a[^>]*href="\/admin"[^>]*>[\s\S]*Panel/);
  assert.match(
    html,
    /<span(?=[^>]*aria-current="page")(?![^>]*role="link")(?![^>]*aria-disabled)[^>]*>Panel<\/span>/,
  );
});

test("action success feedback uses the completed message instead of confirm", () => {
  assert.equal(actionSuccessMessage("es"), "Acción completada.");
  assert.equal(actionSuccessMessage("en"), "Action completed.");
  assert.notEqual(actionSuccessMessage("es"), "Confirmar");
});

test("breadcrumb current page is plain text with aria-current", () => {
  const html = renderToStaticMarkup(
    <Breadcrumb label="Migas de pan">
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbPage>Panel</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>,
  );
  assert.match(html, /<nav[^>]*aria-label="Migas de pan"/);
  assert.match(html, /<span[^>]*aria-current="page"[^>]*>Panel<\/span>/);
  assert.doesNotMatch(html, /role="link"/);
  assert.doesNotMatch(html, /aria-disabled="true"/);
});

test("AdminShell theme toggle exposes the current mode in its accessible name", () => {
  const html = renderToStaticMarkup(
    <AdminShell
      title="Acme"
      path="/admin"
      section="Panel"
      theme="dark"
      themeToggle
      themeAction={async () => {}}
      nextPath="/admin/orders"
      groups={[]}
      user={{ name: "Ana", email: "ana@example.com" }}
      locale="es"
    >
      <h1>Contenido</h1>
    </AdminShell>,
  );
  assert.match(html, /aria-label="Cambiar tema: Oscuro"/);
  assert.match(html, /<input type="hidden" name="next" value="\/admin\/orders"\/>/);
});

test("DashboardHome localizes filter labels, options and date range accessible names", () => {
  const html = renderToStaticMarkup(
    <DashboardHome
      resources={[]}
      widgets={[]}
      path="/admin"
      locale="es"
      filters={[
        {
          field: "range",
          type: "dateRange",
          label: { en: "Range", es: "Rango" },
        },
        {
          field: "status",
          type: "select",
          label: { en: "Status", es: "Estado" },
          options: [
            { value: "OPEN", label: { en: "Open", es: "Abierto" } },
          ],
        },
      ]}
    />,
  );
  assert.match(html, /<form[^>]*aria-label="Filtros"/);
  assert.match(html, /<label[^>]*for="dashboard-filter-range"[^>]*>Rango<\/label>/);
  assert.match(html, /<input[^>]*id="dashboard-filter-range"[^>]*aria-label="Rango Desde"/);
  assert.match(html, /<input[^>]*id="dashboard-filter-range-to"[^>]*aria-label="Rango Hasta"/);
  assert.match(html, /<label[^>]*for="dashboard-filter-status"[^>]*>Estado<\/label>/);
  assert.match(html, /<select[^>]*id="dashboard-filter-status"[^>]*>/);
  assert.match(html, /<option value="OPEN">Abierto<\/option>/);
  assert.match(html, /<option value=""[^>]*>Todos<\/option>/);
});

test("dashboard widgets keep a heading hierarchy and hide decorative sparklines", () => {
  const widgets: DashboardWidget[] = [
    {
      id: "sales",
      type: "stats",
      title: "Ventas",
      description: "Resumen",
      width: "full",
      sort: 0,
      items: [
        {
          label: { en: "Revenue", es: "Ingresos" },
          value: "1250",
          description: { en: "Total", es: "Total" },
          chart: [1, 2, 3],
          href: "/admin/orders",
          descriptionIcon: "trending-up",
        },
      ],
    },
    {
      id: "broken",
      type: "error",
      title: "Pedidos",
      width: "half",
      sort: 1,
      message: "No disponible",
    },
  ];
  const html = renderWithRouter(
    <DashboardWidgets widgets={widgets} locale="es" />,
  );
  assert.match(html, /<section[^>]*>[\s\S]*<h2[^>]*>Ventas<\/h2>/);
  assert.match(html, /Ingresos/);
  assert.match(html, /<svg[^>]*aria-hidden="true"/);
  assert.match(html, /<a[^>]*href="\/admin\/orders"/);
  assert.match(html, /<div[^>]*data-slot="card-title"[^>]*>Pedidos<\/div>/);
  assert.match(html, /No disponible/);
});

test("table widgets localize empty states and keep caption, scoped headers and mobile cards", () => {
  const empty = renderToStaticMarkup(
    <TableWidgetTable
      locale="es"
      widget={{
        id: "orders",
        type: "table",
        width: "full",
        sort: 0,
        columns: [{ field: "number", label: "Número" }],
        rows: [],
      }}
    />,
  );
  assert.match(empty, /Todavía no hay datos\./);

  const html = renderToStaticMarkup(
    <TableWidgetTable
      locale="es"
      widget={{
        id: "orders",
        type: "table",
        width: "full",
        sort: 0,
        mobileCards: true,
        columns: [
          { field: "number", label: "Número" },
          { field: "amount", label: "Importe" },
        ],
        rows: [{ id: "1", number: "A-1", amount: "10" }],
      }}
    />,
  );
  assert.match(html, /<caption[^>]*>Tabla del widget<\/caption>/);
  assert.match(html, /<th[^>]*scope="col"[^>]*>Número<\/th>/);
  assert.match(html, /<th[^>]*scope="row"[^>]*>A-1<\/th>/);
  assert.match(html, /<ul[^>]*data-slot="widget-cards"/);
  assert.match(html, /<dt[^>]*>Importe<\/dt>/);
  assert.match(html, /<dd[^>]*>10<\/dd>/);
  assert.match(html, /<div class="hidden md:block">/);
});

test("charts localize empty states and still expose a summary and data table", () => {
  const empty = renderToStaticMarkup(
    <WidgetChart
      locale="es"
      type="line"
      data={{ labels: [], datasets: [] }}
    />,
  );
  assert.match(empty, /Todavía no hay datos\./);
  assert.doesNotMatch(empty, /role="img"/);

  const html = renderToStaticMarkup(
    <WidgetChart
      locale="es"
      type="pie"
      data={{
        labels: ["Ene", "Feb"],
        datasets: [{ label: { en: "Sales", es: "Ventas" }, data: [4, 7] }],
      }}
    />,
  );
  assert.match(html, /role="img"[^>]*aria-label="Gráfico: 1 serie, 2 puntos\."/);
  assert.match(html, /<caption[^>]*>Datos del gráfico<\/caption>/);
  assert.match(html, /<th[^>]*scope="col"[^>]*>Ventas<\/th>/);
  assert.match(html, /<th[^>]*scope="row"[^>]*>Feb<\/th>/);
  assert.match(html, /<td[^>]*tabular-nums[^>]*>7<\/td>/);
});

test("widget preferences form labels every control and keeps localized feedback regions", () => {
  const widget: DashboardWidget = {
    id: "sales",
    type: "stats",
    title: "Ventas",
    width: "half",
    sort: 0,
    items: [],
  };
  const html = renderToStaticMarkup(
    <WidgetPreferencesForm
      widgets={[widget]}
      preferences={{
        order: ["sales"],
        hidden: ["sales"],
        widths: { sales: "full" },
      }}
      action={async () => ({ ok: true, message: "Guardado" })}
      locale="es"
    />,
  );
  assert.match(html, /<summary[^>]*>Personalizar dashboard<\/summary>/);
  assert.match(html, /name="widgetIds" value="\[&quot;sales&quot;\]"/);
  assert.match(html, /name="order:sales"/);
  assert.match(html, /name="width:sales"/);
  assert.match(html, /name="hidden:sales"/);
  assert.match(html, /<fieldset[^>]*>[\s\S]*<legend[^>]*>Ventas<\/legend>/);
  assert.match(html, /aria-label="Orden: Ventas"/);
  assert.match(html, /aria-label="Ancho: Ventas"/);
  assert.match(html, /aria-label="Oculto: Ventas"/);
  assert.match(html, /<label[^>]*>[\s\S]*Orden[\s\S]*<input[^>]*name="order:sales"/);
  assert.match(html, /<label[^>]*>[\s\S]*Ancho[\s\S]*<select[^>]*name="width:sales"/);
  assert.match(html, /checked=""/);
  assert.match(html, /<button[^>]*type="submit"[^>]*>[\s\S]*Aplicar/);
});

test("filter bar localizes its form label and names every filter control", () => {
  const html = renderToStaticMarkup(
    <FilterBar
      filters={[
        {
          field: "range",
          type: "dateRange",
          label: { en: "Range", es: "Rango" },
        },
        {
          field: "status",
          type: "enum",
          label: { en: "Status", es: "Estado" },
        },
      ]}
      options={{ status: [{ value: "OPEN", label: "Abierto" }] }}
      params={baseParams}
      basePath="/admin/orders"
      locale="es"
    />,
  );
  assert.match(html, /<form[^>]*aria-label="Filtros"/);
  assert.match(html, /<label[^>]*for="filter-range"[^>]*>Rango<\/label>/);
  assert.match(html, /<input[^>]*id="filter-range"/);
  assert.match(html, /<input[^>]*id="filter-range-to"/);
  assert.match(html, /<input[^>]*name="rangeTo"/);
  assert.match(html, /aria-label="Rango Desde"/);
  assert.match(html, /aria-label="Rango Hasta"/);
  assert.equal((html.match(/aria-label="Rango[^"]*"/g) ?? []).length, 2);
  assert.match(html, /<label[^>]*for="filter-status"[^>]*>Estado<\/label>/);
  assert.match(html, /<select[^>]*id="filter-status"[^>]*>/);
  assert.match(html, /<option value="OPEN">Abierto<\/option>/);
  assert.match(html, /<button[^>]*type="submit"[^>]*>Aplicar<\/button>/);
});

test("resource form associates labels with text, switch and multi-relation controls", () => {
  const resource = {
    model: "Widget",
    navigation: { slug: "widgets", label: "Widgets" },
    table: { columns: [] },
    form: {
      fields: [
        {
          field: "title",
          type: "text",
          label: { en: "Title", es: "Título" },
          required: true,
        },
        {
          field: "active",
          type: "boolean",
          label: { en: "Active", es: "Activo" },
        },
        {
          field: "owners",
          type: "relation",
          multiple: true,
          label: { en: "Owners", es: "Propietarios" },
        },
      ],
    },
  } as unknown as ResourceDefinition;
  const html = renderToStaticMarkup(
    <ResourceForm
      slug="widgets"
      path="/admin"
      resource={resource}
      options={{ owners: [{ value: "u1", label: "Ana" }] }}
      actions={[]}
      saveAction={async () => ({ ok: true })}
      runAction={async () => ({ ok: true })}
      locale="es"
    />,
  );
  assert.match(html, /<label[^>]*for="title"[^>]*>Título<\/label>/);
  assert.match(html, /<input[^>]*id="title"/);
  assert.match(html, /<label[^>]*for="active"[^>]*>Activo<\/label>/);
  assert.match(html, /<button[^>]*id="active"/);
  assert.match(html, /<label[^>]*id="owners-label"[^>]*>Propietarios<\/label>/);
  assert.doesNotMatch(html, /<label[^>]*for="owners"/);
  assert.match(
    html,
    /<div[^>]*id="owners"[^>]*role="group"[^>]*aria-labelledby="owners-label"/,
  );
  assert.doesNotMatch(html, /aria-label="Selección múltiple"/);
  assert.match(html, /id="owners"[^>]*>[\s\S]*<input[^>]*type="checkbox"/);
  assert.match(html, /<label[^>]*>[\s\S]*Ana/);
});

test("resource form labels phone and color fields with their field name", () => {
  const resource = {
    model: "Widget",
    navigation: { slug: "widgets", label: "Widgets" },
    table: { columns: [] },
    form: {
      fields: [
        {
          field: "phone",
          type: "phone",
          label: { en: "Phone", es: "Teléfono" },
        },
        {
          field: "brand",
          type: "color",
          label: { en: "Brand", es: "Marca" },
          presets: ["#112233"],
        },
      ],
    },
  } as unknown as ResourceDefinition;
  const html = renderToStaticMarkup(
    <ResourceForm
      slug="widgets"
      path="/admin"
      resource={resource}
      options={{ phone: [{ value: "ES", label: "España" }] }}
      actions={[]}
      saveAction={async () => ({ ok: true })}
      runAction={async () => ({ ok: true })}
      locale="es"
    />,
  );
  assert.match(html, /<label[^>]*id="phone-label"[^>]*>Teléfono<\/label>/);
  assert.doesNotMatch(html, /<label[^>]*for="phone"/);
  assert.match(
    html,
    /<div[^>]*role="group"[^>]*aria-labelledby="phone-label"/,
  );
  assert.match(html, /aria-label="Prefijo telefónico"/);
  assert.match(html, /aria-label="Teléfono"/);
  assert.match(html, /<label[^>]*for="brand"[^>]*>Marca<\/label>/);
  assert.match(html, /aria-label="Marca: Elegir color"/);
  assert.match(html, /aria-label="Marca: Colores predefinidos"/);
  assert.match(html, /aria-label="Marca: #112233"/);
});

test("resource table localizes headings, search and filter controls", () => {
  const resource = {
    model: "Order",
    navigation: {
      slug: "orders",
      label: { en: "Orders", es: "Pedidos" },
    },
    table: {
      actions: [],
      columns: [
        {
          field: "number",
          label: { en: "Number", es: "Número" },
          sortable: true,
        },
        {
          field: "status",
          label: { en: "Status", es: "Estado" },
          format: "badge",
        },
      ],
      filters: [
        {
          field: "status",
          type: "enum",
          label: { en: "Status", es: "Estado" },
        },
      ],
    },
    form: { fields: [] },
  } as unknown as ResourceDefinition;
  const html = renderToStaticMarkup(
    <ResourceTable
      resource={resource}
      rows={[{ id: "1", number: "A-1", status: "PAID" }]}
      total={1}
      params={baseParams}
      basePath="/admin/orders"
      locale="es"
      filterOptions={{ status: [{ value: "PAID", label: "Pagado" }] }}
      deleteAction={async () => ({ ok: true })}
      runAction={async () => ({ ok: true })}
    />,
  );
  assert.match(html, /<h1[^>]*>Pedidos<\/h1>/);
  assert.match(html, /1 registro/);
  assert.match(html, /<form[^>]*role="search"[^>]*aria-label="Buscar"/);
  assert.match(html, /<input[^>]*type="search"[^>]*aria-label="Buscar"/);
  assert.match(html, /<caption[^>]*>Pedidos<\/caption>/);
  assert.match(
    html,
    /<th(?=[^>]*scope="col")(?=[^>]*aria-sort="none")[^>]*>[\s\S]*?Número/,
  );
  assert.match(
    html,
    /<th(?=[^>]*scope="col")(?![^>]*aria-sort=)[^>]*>Estado<\/th>/,
  );
  assert.doesNotMatch(html, /<th(?=[\s>])(?![^>]*scope=)/);
  assert.match(html, /<a[^>]*href="\/admin\/orders\?sort=number&amp;dir=asc&amp;page=1"/);
  assert.match(html, /<td[^>]*>A-1<\/td>/);
  assert.match(html, /aria-disabled="true"/);
  assert.equal((html.match(/aria-disabled="true"/g) ?? []).length, 2);

  const ascending = renderToStaticMarkup(
    <ResourceTable
      resource={resource}
      rows={[{ id: "1", number: "A-1", status: "PAID" }]}
      total={1}
      params={{ ...baseParams, sort: "number", direction: "asc" }}
      basePath="/admin/orders"
      locale="es"
      filterOptions={{ status: [{ value: "PAID", label: "Pagado" }] }}
      deleteAction={async () => ({ ok: true })}
      runAction={async () => ({ ok: true })}
    />,
  );
  assert.match(ascending, /<th(?=[^>]*scope="col")(?=[^>]*aria-sort="ascending")[^>]*>/);
  assert.equal((ascending.match(/aria-sort="ascending"/g) ?? []).length, 1);

  const descending = renderToStaticMarkup(
    <ResourceTable
      resource={resource}
      rows={[{ id: "1", number: "A-1", status: "PAID" }]}
      total={1}
      params={{ ...baseParams, sort: "number", direction: "desc" }}
      basePath="/admin/orders"
      locale="es"
      filterOptions={{ status: [{ value: "PAID", label: "Pagado" }] }}
      deleteAction={async () => ({ ok: true })}
      runAction={async () => ({ ok: true })}
    />,
  );
  assert.match(descending, /<th(?=[^>]*scope="col")(?=[^>]*aria-sort="descending")[^>]*>/);
  assert.equal((descending.match(/aria-sort="descending"/g) ?? []).length, 1);
});

test("relation editor keeps a labelled section and localizes reorder and search controls", () => {
  const data: RelationEditorData = {
    relation: "items",
    label: "Elementos",
    pivotModel: "Pivot",
    childModel: "Item",
    childRelation: "items",
    fields: [
      {
        field: "qty",
        type: "number",
        label: { en: "Quantity", es: "Cantidad" },
      },
    ],
    fieldOptions: {},
    searchable: ["name"],
    search: "",
    childSearch: "",
    page: 1,
    perPage: 20,
    pageSize: 20,
    total: 2,
    rows: [
      {
        id: "p1",
        childId: "c1",
        child: { id: "c1", display: "Pan" },
        values: { qty: 2 },
      },
      {
        id: "p2",
        childId: "c2",
        child: { id: "c2", display: "Café" },
        values: { qty: 1 },
      },
    ],
    candidates: [{ value: "c3", label: "Té" }],
    capabilities: {
      create: true,
      attach: true,
      update: true,
      reorder: true,
      delete: true,
      detach: true,
    },
  };
  const html = renderWithRouter(
    <RelationEditor
      data={data}
      parentSlug="orders"
      parentId="o1"
      basePath="/admin"
      locale="es"
      runMutation={async () => ({ ok: true })}
    />,
  );
  assert.match(html, /<section[^>]*aria-labelledby="relation-items"/);
  assert.match(html, /<h2[^>]*id="relation-items"[^>]*>Elementos<\/h2>/);
  assert.match(html, /<input[^>]*type="search"[^>]*aria-label="Buscar registros relacionados…"/);
  assert.match(html, /aria-label="Subir Pan"/);
  assert.match(html, /aria-label="Bajar Pan"/);
  assert.match(html, /aria-label="Subir Café"/);
  assert.match(html, /aria-label="Editar Pan"/);
  assert.match(html, /aria-label="Quitar Pan"/);
  assert.match(html, /<button[^>]*>Quitar<\/button>/);
  assert.match(
    html,
    /<button(?=[^>]*aria-label="Editar Pan")(?=[^>]*aria-expanded="false")(?=[^>]*aria-controls="edit-items-p1")[^>]*>Editar<\/button>/,
  );
  assert.match(
    html,
    /<button(?=[^>]*aria-label="Quitar Pan")(?=[^>]*aria-haspopup="dialog")[^>]*>Quitar<\/button>/,
  );
  assert.match(html, /<h3[^>]*>Añadir relación<\/h3>/);
  assert.match(html, /<label[^>]*for="create-items-qty"[^>]*>Cantidad<\/label>/);
  assert.match(html, /<input[^>]*id="create-items-qty"/);
  assert.match(html, /<label[^>]*for="relation-child-items"[^>]*>Relacionado<\/label>/);
});

test("relation manager localizes action header, edit links and association controls", () => {
  const data: RelationManagerData[] = [
    {
      field: "items",
      label: "Elementos",
      kind: "o2m",
      childSlug: "items",
      columns: [
        { field: "name", label: { en: "Name", es: "Nombre" } },
      ],
      rows: [{ id: "c1", name: "Pan" }],
      canAssociate: true,
      canDissociate: true,
      canDelete: true,
      candidates: [{ value: "c2", label: "Té" }],
    },
  ];
  const html = renderWithRouter(
    <RelationManager
      data={data}
      parentSlug="orders"
      parentId="o1"
      basePath="/admin"
      locale="es"
      runAction={async () => ({ ok: true })}
    />,
  );
  assert.match(html, /<h2[^>]*>Elementos<\/h2>/);
  assert.match(html, /<section[^>]*aria-labelledby="relation-manager-items"/);
  assert.match(html, /<h2[^>]*id="relation-manager-items"[^>]*>Elementos<\/h2>/);
  assert.match(html, /<caption[^>]*>Elementos<\/caption>/);
  assert.match(html, /<th[^>]*scope="col"[^>]*>Nombre<\/th>/);
  assert.match(html, /<th(?=[^>]*scope="col")(?=[^>]*w-12 text-right)[^>]*>/);
  assert.match(html, /Relación uno a muchos\./);
  assert.match(html, /<span[^>]*class="sr-only"[^>]*>Acciones<\/span>/);
  assert.match(html, /<a(?=[^>]*href="\/admin\/items\/c1\/edit")(?=[^>]*aria-label="Editar Pan")[^>]*>Editar<\/a>/);
  assert.match(html, /<button[^>]*aria-label="Desasociar Pan"[^>]*>Desasociar<\/button>/);
  assert.match(
    html,
    /<button(?=[^>]*aria-label="Eliminar Pan")(?=[^>]*aria-haspopup="dialog")[^>]*>Eliminar<\/button>/,
  );
  assert.match(html, /<select[^>]*aria-label="Seleccionar relacionado"/);
  assert.match(html, /<option value="c2">Té<\/option>/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>\s*Asociar\s*<\/button>/);
});

test("row actions keep an accessible trigger name and larger mobile touch targets", () => {
  const html = renderWithRouter(
    <RowActions
      slug="orders"
      id="1"
      actions={[
        { name: "view", label: { en: "View", es: "Ver" } },
        { name: "edit", label: { en: "Edit", es: "Editar" } },
        { name: "delete", label: { en: "Delete", es: "Eliminar" } },
      ]}
      viewHref="/admin/orders/1"
      editHref="/admin/orders/1/edit"
      deleteAction={async () => ({ ok: true })}
      runAction={async () => ({ ok: true })}
      locale="es"
      touch
    />,
  );
  assert.match(html, /<span[^>]*class="sr-only"[^>]*>Acciones<\/span>/);
  assert.match(html, /class="[^"]*size-11/);
  assert.doesNotMatch(html, />Actions</);
});

test("format cell hides decorative swatches and marks external links safely", () => {
  const color = renderToStaticMarkup(
    formatCell(
      "#112233",
      { field: "brand", format: "color" },
      "es",
    ) as React.ReactElement,
  );
  assert.match(color, /<span[^>]*aria-hidden="true"[^>]*background-color/);
  assert.match(color, /<code[^>]*>#112233<\/code>/);

  const link = renderToStaticMarkup(
    formatCell(
      "https://example.com/path",
      { field: "site", format: "url" },
      "es",
    ) as React.ReactElement,
  );
  assert.match(link, /<a[^>]*href="https:\/\/example\.com\/path"/);
  assert.match(link, /target="_blank"/);
  assert.match(link, /rel="noopener noreferrer"/);
});

test("url field exposes a localized safe preview link", () => {
  const html = renderToStaticMarkup(
    <UrlField
      id="site"
      field={{
        field: "site",
        type: "url",
        label: { en: "Site", es: "Sitio" },
      }}
      value="https://example.com"
      onChange={() => {}}
      onBlur={() => {}}
      locale="es"
    />,
  );
  assert.match(html, /<input[^>]*type="url"[^>]*id="site"/);
  assert.match(html, /<a[^>]*href="https:\/\/example\.com"/);
  assert.match(html, /aria-label="Abrir URL"/);
  assert.match(html, /target="_blank"/);
  assert.match(html, /rel="noopener noreferrer"/);
});

test("color field labels its trigger, hex input and preset group", () => {
  const html = renderToStaticMarkup(
    <ColorField
      id="brandColor"
      field={{
        field: "brandColor",
        type: "color",
        label: { en: "Brand", es: "Marca" },
        presets: ["#112233", "#445566"],
      }}
      value="#112233"
      onChange={() => {}}
      onBlur={() => {}}
      locale="es"
    />,
  );
  assert.match(html, /<button[^>]*aria-label="Marca: Elegir color"/);
  assert.match(html, /<input[^>]*id="brandColor"/);
  assert.match(html, /<div[^>]*role="group"[^>]*aria-label="Marca: Colores predefinidos"/);
  assert.match(html, /aria-label="Marca: #112233"/);
  assert.match(html, /aria-pressed="(?:true|false)"/);
});

test("theme script sets color scheme before paint for system and explicit modes", () => {
  const html = renderToStaticMarkup(
    <ThemeScript defaultMode="system" cookieName="dashild_theme" />,
  );
  assert.match(html, /^<script>/);
  assert.match(html, /prefers-color-scheme: dark/);
  assert.match(html, /style\.colorScheme=dark\?"dark":"light"/);
  assert.match(html, /classList\.toggle\("dark",dark\)/);
});

test("applying widget preferences does not mutate the input widget list", () => {
  const widgets: DashboardWidget[] = [
    { id: "a", type: "stats", items: [], width: "full", sort: 1 },
    { id: "b", type: "stats", items: [], width: "half", sort: 2 },
  ];
  const applied = applyWidgetPreferences(widgets, {
    order: ["b", "a"],
    widths: { a: "third" },
    hidden: [],
  });
  assert.deepEqual(
    widgets.map((widget) => [widget.id, widget.width]),
    [
      ["a", "full"],
      ["b", "half"],
    ],
  );
  assert.deepEqual(
    applied.map((widget) => [widget.id, widget.width]),
    [
      ["b", "half"],
      ["a", "third"],
    ],
  );
});

test("resource table renders disabled pagination controls without links and keeps enabled links", () => {
  const resource = {
    model: "Order",
    navigation: {
      slug: "orders",
      label: { en: "Orders", es: "Pedidos" },
    },
    table: {
      actions: [],
      columns: [
        {
          field: "number",
          label: { en: "Number", es: "Número" },
        },
      ],
    },
    form: { fields: [] },
  } as unknown as ResourceDefinition;
  const props = {
    resource,
    rows: [{ id: "1", number: "A-1" }],
    basePath: "/admin/orders",
    locale: "es" as const,
    deleteAction: async () => ({ ok: true }),
    runAction: async () => ({ ok: true }),
  };

  const singlePage = renderToStaticMarkup(
    <ResourceTable {...props} total={20} params={baseParams} />,
  );
  assert.equal((singlePage.match(/aria-disabled="true"/g) ?? []).length, 2);
  assert.match(
    singlePage,
    /<span[^>]*aria-disabled="true"[^>]*>Anterior<\/span>/,
  );
  assert.match(
    singlePage,
    /<span[^>]*aria-disabled="true"[^>]*>Siguiente<\/span>/,
  );
  assert.doesNotMatch(singlePage, /<a[^>]*href="[^"]*page=/);
  assert.doesNotMatch(singlePage, /<a[^>]*disabled/);

  const middlePage = renderToStaticMarkup(
    <ResourceTable
      {...props}
      total={40}
      params={{ ...baseParams, page: 2 }}
    />,
  );
  assert.match(
    middlePage,
    /<a[^>]*href="\/admin\/orders\?page=1"[^>]*>Anterior<\/a>/,
  );
  assert.match(
    middlePage,
    /<span[^>]*aria-disabled="true"[^>]*>Siguiente<\/span>/,
  );
  assert.doesNotMatch(middlePage, /<a[^>]*>Siguiente<\/a>/);

  const firstPage = renderToStaticMarkup(
    <ResourceTable {...props} total={40} params={baseParams} />,
  );
  assert.match(
    firstPage,
    /<span[^>]*aria-disabled="true"[^>]*>Anterior<\/span>/,
  );
  assert.match(
    firstPage,
    /<a[^>]*href="\/admin\/orders\?page=2"[^>]*>Siguiente<\/a>/,
  );
});

test("resource form controls wire validation errors through aria-invalid and aria-describedby", () => {
  const aria = {
    "aria-invalid": true as const,
    "aria-describedby": "title-error",
  };
  const html = renderToStaticMarkup(
    <Field data-invalid>
      <FieldLabel htmlFor="title">Title</FieldLabel>
      {renderControl(
        { field: "title", type: "text", label: "Title", required: true },
        {
          value: "",
          onChange: () => {},
          onBlur: () => {},
          ref: () => {},
          name: "title",
          ...aria,
        },
        [],
        "en",
      )}
      <FieldError
        id="title-error"
        errors={[{ message: "This field is required." }]}
      />
    </Field>,
  );
  assert.match(html, /<input[^>]*aria-invalid="true"/);
  assert.match(html, /<input[^>]*aria-describedby="title-error"/);
  assert.match(html, /<div[^>]*role="alert"[^>]*id="title-error"/);
  assert.match(html, /This field is required\./);

  const switchHtml = renderToStaticMarkup(
    renderControl(
      { field: "active", type: "boolean", label: "Active" },
      {
        value: false,
        onChange: () => {},
        onBlur: () => {},
        ref: () => {},
        name: "active",
        ...aria,
      },
      [],
      "en",
    ) as React.ReactElement,
  );
  assert.match(switchHtml, /<button[^>]*aria-invalid="true"/);
  assert.match(switchHtml, /<button[^>]*aria-describedby="title-error"/);

  const selectHtml = renderToStaticMarkup(
    renderControl(
      {
        field: "status",
        type: "select",
        label: "Status",
        options: ["OPEN"],
      },
      {
        value: "OPEN",
        onChange: () => {},
        onBlur: () => {},
        ref: () => {},
        name: "status",
        ...aria,
      },
      [{ value: "OPEN", label: "Open" }],
      "en",
    ) as React.ReactElement,
  );
  assert.match(selectHtml, /<button[^>]*aria-invalid="true"/);
  assert.match(selectHtml, /<button[^>]*aria-describedby="title-error"/);

  const cleanHtml = renderToStaticMarkup(
    renderControl(
      { field: "title", type: "text", label: "Title" },
      {
        value: "Ok",
        onChange: () => {},
        onBlur: () => {},
        ref: () => {},
        name: "title",
      },
      [],
      "en",
    ) as React.ReactElement,
  );
  assert.doesNotMatch(cleanHtml, /aria-invalid="/);
  assert.doesNotMatch(cleanHtml, /aria-describedby="/);
});

test("form primitives expose solid focus rings instead of half-alpha ones", () => {
  const button = renderToStaticMarkup(<Button>Guardar</Button>);
  assert.match(button, /focus-visible:ring-ring(?:\s|")/);
  assert.doesNotMatch(button, /focus-visible:ring-ring\/50/);
  const destructive = renderToStaticMarkup(
    <Button variant="destructive">Eliminar</Button>,
  );
  assert.match(destructive, /focus-visible:ring-destructive(?:\s|")/);
  assert.doesNotMatch(destructive, /focus-visible:ring-destructive\/20/);
  const input = renderToStaticMarkup(<Input aria-label="Nombre" />);
  assert.match(input, /focus-visible:ring-ring(?:\s|")/);
  assert.doesNotMatch(input, /ring-ring\/50/);
});

test("field compound controls localize their labels and empty states", () => {
  const multi = renderToStaticMarkup(
    <RelationMultiSelect
      id="owners"
      labelId="owners-label"
      value={[]}
      onChange={() => {}}
      options={[]}
      locale="es"
    />,
  );
  assert.match(multi, /aria-labelledby="owners-label"/);
  assert.doesNotMatch(multi, /aria-label="Selección múltiple"/);
  assert.match(multi, /Sin opciones disponibles\./);

  const standalone = renderToStaticMarkup(
    <RelationMultiSelect
      id="owners"
      value={[]}
      onChange={() => {}}
      options={[]}
      locale="es"
    />,
  );
  assert.match(standalone, /aria-label="Selección múltiple"/);

  const fallback = renderToStaticMarkup(
    <RelationMultiSelect
      id="owners"
      value={[]}
      onChange={() => {}}
      options={[]}
      locale="fr"
    />,
  );
  assert.match(fallback, /aria-label="Multiple selection"/);
  assert.match(fallback, /No options available\./);

  const widget = renderToStaticMarkup(
    <CustomWidgetSlot component="missing" data={{}} locale="es" />,
  );
  assert.match(widget, /Widget no registrado: missing/);
});

test("bytes and phone fields localize status text and placeholders", () => {
  const bytes = renderToStaticMarkup(
    <BytesField
      id="file"
      value={Buffer.from("hola").toString("base64")}
      onChange={() => {}}
      onBlur={() => {}}
      locale="es"
    />,
  );
  assert.match(bytes, /Archivo actual: \d+ B/);
  assert.match(bytes, />Quitar</);

  const emptyBytes = renderToStaticMarkup(
    <BytesField
      id="file"
      value=""
      onChange={() => {}}
      onBlur={() => {}}
      locale="en"
    />,
  );
  assert.match(emptyBytes, /No file\./);

  const phoneField: FieldDefinition = {
    field: "phone",
    type: "phone",
    label: { en: "Phone", es: "Teléfono" },
  };
  const phoneEs = renderToStaticMarkup(
    <PhoneField
      id="phone"
      field={phoneField}
      value=""
      onChange={() => {}}
      onBlur={() => {}}
      options={[{ value: "ES", label: "España" }]}
      locale="es"
    />,
  );
  assert.match(phoneEs, /role="group"[^>]*aria-label="Teléfono"/);
  assert.match(phoneEs, /placeholder="612 34 56 78"/);

  const phoneEn = renderToStaticMarkup(
    <PhoneField
      id="phone"
      field={phoneField}
      value=""
      onChange={() => {}}
      onBlur={() => {}}
      options={[{ value: "US", label: "United States" }]}
      locale="en"
    />,
  );
  assert.match(phoneEn, /role="group"[^>]*aria-label="Phone"/);
  assert.match(phoneEn, /placeholder="555 123 4567"/);

  const phoneGrouped = renderToStaticMarkup(
    <PhoneField
      id="phone"
      labelId="phone-label"
      field={phoneField}
      value=""
      onChange={() => {}}
      onBlur={() => {}}
      options={[{ value: "US", label: "United States" }]}
      locale="en"
    />,
  );
  assert.match(phoneGrouped, /role="group"[^>]*aria-labelledby="phone-label"/);
  assert.doesNotMatch(phoneGrouped, /aria-label="Phone"/);
});

test("relation manager localizes many-to-many and empty relation states", () => {
  const data: RelationManagerData[] = [
    {
      field: "tags",
      label: "Etiquetas",
      kind: "m2m",
      childSlug: "tags",
      columns: [{ field: "name", label: { en: "Name", es: "Nombre" } }],
      rows: [],
      canAssociate: false,
      canDissociate: false,
      canDelete: false,
      candidates: [],
    },
  ];
  const html = renderWithRouter(
    <RelationManager
      data={data}
      parentSlug="orders"
      parentId="o1"
      basePath="/admin"
      locale="es"
      runAction={async () => ({ ok: true })}
    />,
  );
  assert.match(html, /Relación muchos a muchos\./);
  assert.match(html, /No hay registros relacionados\./);
  assert.match(html, />Crear relacionado</);
});

test("dashboard home resource links include the resource name", () => {
  const resource = {
    model: "Order",
    navigation: {
      slug: "orders",
      label: { en: "Orders", es: "Pedidos" },
    },
  } as unknown as ResourceDefinition;
  const html = renderToStaticMarkup(
    <DashboardHome resources={[resource]} path="/admin" locale="es" />,
  );
  assert.match(html, />Pedidos</);
  assert.match(html, /<a[^>]*aria-label="Abrir Pedidos"[^>]*>Abrir<\/a>/);
});

test("row actions and resource rows include the record name in the actions label", () => {
  const actions = [
    { name: "view", label: { en: "View", es: "Ver" } },
    { name: "edit", label: { en: "Edit", es: "Editar" } },
    { name: "delete", label: { en: "Delete", es: "Eliminar" } },
  ];
  const direct = renderWithRouter(
    <RowActions
      slug="orders"
      id="1"
      rowLabel="A-1"
      actions={actions}
      viewHref="/admin/orders/1"
      editHref="/admin/orders/1/edit"
      deleteAction={async () => ({ ok: true })}
      runAction={async () => ({ ok: true })}
      locale="es"
    />,
  );
  assert.match(direct, /aria-label="Acciones para A-1"/);

  const resource = {
    model: "Order",
    navigation: {
      slug: "orders",
      label: { en: "Orders", es: "Pedidos" },
    },
    table: {
      columns: [{ field: "number", label: { en: "Number", es: "Número" } }],
    },
    form: { fields: [] },
  } as unknown as ResourceDefinition;
  const table = renderWithRouter(
    <ResourceTable
      resource={resource}
      rows={[{ id: "1", number: "A-1" }]}
      total={1}
      params={baseParams}
      basePath="/admin/orders"
      locale="es"
      deleteAction={async () => ({ ok: true })}
      runAction={async () => ({ ok: true })}
    />,
  );
  assert.match(table, /aria-label="Acciones para A-1"/);
});

test("navigation labels each resource list and marks the current page", () => {
  const groups = [
    {
      label: "General",
      resources: [
        { label: "Panel", url: "/admin", kind: "dashboard" as const },
        { label: "Pedidos", url: "/admin/orders", kind: "resource" as const },
        { label: "Ajustes", url: "/admin/settings", kind: "page" as const },
      ],
    },
  ];
  const renderNav = (pathname: string) =>
    renderToStaticMarkup(
      <PathnameContext.Provider value={pathname}>
        <TooltipProvider>
          <SidebarProvider>
            <NavMain groups={groups} locale="es" />
          </SidebarProvider>
        </TooltipProvider>
      </PathnameContext.Provider>,
    );

  const orders = renderNav("/admin/orders");
  assert.match(orders, /aria-label="Listado de Pedidos"/);
  assert.match(
    orders,
    /<a(?=[^>]*href="\/admin\/orders")(?=[^>]*aria-label="Listado de Pedidos")(?=[^>]*aria-current="page")[^>]*>/,
  );
  assert.doesNotMatch(
    orders,
    /<a(?=[^>]*href="\/admin\/orders")(?=[^>]*aria-label="Listado de Pedidos")(?![^>]*aria-current)[^>]*>/,
  );

  const settings = renderNav("/admin/settings");
  assert.match(
    settings,
    /<a(?=[^>]*href="\/admin\/settings")(?=[^>]*aria-current="page")[^>]*>/,
  );

  const dashboard = renderNav("/admin");
  assert.match(
    dashboard,
    /<a(?=[^>]*href="\/admin")(?=[^>]*aria-current="page")[^>]*>/,
  );
});

test("organization switcher exposes the active organization in its trigger", () => {
  const html = renderToStaticMarkup(
    <SidebarProvider>
      <OrganizationSwitcher
        organizations={[
          { id: "o1", name: "Acme" },
          { id: "o2", name: "Beta" },
        ]}
        activeId="o2"
        title="Panel"
        switchOrganization={async () => {}}
        locale="es"
      />
    </SidebarProvider>,
  );
  assert.match(html, /<button[^>]*aria-haspopup="menu"[^>]*>[\s\S]*Beta[\s\S]*<\/button>/);
  assert.match(html, /data-slot="dropdown-menu-trigger"/);
});

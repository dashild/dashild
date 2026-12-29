import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime.js";

import type {
  FieldDefinition,
  ResourceDefinition,
} from "@dashild/core";
import type { RelationEditorData } from "@dashild/core/server";

import { HydrationFieldset } from "../src/components/form-hydration.js";
import { PageForm } from "../src/components/page-form.js";
import { RelationEditor } from "../src/components/relation-editor.js";
import { ResourceForm } from "../src/components/resource-form.js";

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

function renderWithRouter(node: ReactNode): string {
  return renderToStaticMarkup(
    <AppRouterContext.Provider value={routerStub as never}>
      {node}
    </AppRouterContext.Provider>,
  );
}

const textField: FieldDefinition = {
  field: "title",
  type: "text",
  label: { en: "Title", es: "Título" },
  rules: { required: true },
};

test("hydration fieldset gates controls and announces loading and ready states", () => {
  const loading = renderToStaticMarkup(
    <HydrationFieldset hydrated={false} locale="es">
      <input id="name" />
    </HydrationFieldset>,
  );
  assert.match(loading, /<fieldset[^>]*data-slot="form-gate"/);
  assert.match(loading, /<fieldset[^>]*data-hydrated="false"/);
  assert.match(loading, /<fieldset[^>]*disabled=""/);
  assert.match(loading, /<fieldset[^>]*aria-label="Formulario"/);
  assert.match(loading, /<fieldset[^>]*aria-busy="true"/);
  assert.match(loading, /<fieldset[^>]*aria-describedby="[^"]+"/);
  assert.doesNotMatch(loading, /\binert\b|aria-hidden="true"[^>]*fieldset/);
  assert.match(
    loading,
    /<p[^>]*role="status"[^>]*aria-live="polite"[^>]*aria-atomic="true"[^>]*>[\s\S]*Preparando el formulario…/,
  );
  assert.match(loading, /<svg[^>]*aria-hidden="true"/);

  const ready = renderToStaticMarkup(
    <HydrationFieldset hydrated locale="es">
      <input id="name" />
    </HydrationFieldset>,
  );
  assert.match(ready, /<fieldset[^>]*data-hydrated="true"/);
  assert.doesNotMatch(ready, /<fieldset[^>]*disabled=""/);
  assert.doesNotMatch(ready, /<fieldset[^>]*aria-busy=/);
  assert.doesNotMatch(ready, /<fieldset[^>]*aria-describedby=/);
  assert.match(ready, /<p[^>]*role="status"[^>]*class="sr-only"[^>]*>Formulario listo<\/p>/);
  assert.doesNotMatch(ready, /Preparando el formulario…/);

  const english = renderToStaticMarkup(
    <HydrationFieldset hydrated={false} locale="en">
      <input id="name" />
    </HydrationFieldset>,
  );
  assert.match(english, /aria-label="Form"/);
  assert.match(english, /Preparing form…/);
});

test("ResourceForm SSR keeps values readable and disables controls until hydration", () => {
  const resource = {
    model: "Post",
    navigation: { slug: "posts", label: "Posts" },
    table: { columns: [] },
    form: {
      fields: [
        textField,
        { field: "body", type: "textarea", label: "Body" },
        { field: "published", type: "boolean", label: "Published" },
      ],
    },
  } as unknown as ResourceDefinition;
  const html = renderToStaticMarkup(
    <ResourceForm
      slug="posts"
      path="/admin"
      resource={resource}
      values={{ title: "Existing title", body: "", published: false }}
      options={{}}
      actions={[
        { name: "save", label: "Save" },
        { name: "cancel", label: "Cancel" },
      ]}
      saveAction={async () => ({ ok: true })}
      runAction={async () => ({ ok: true })}
      locale="en"
    />,
  );
  assert.match(html, /<form[^>]*method="post"/);
  assert.match(html, /<fieldset[^>]*data-slot="form-gate"[^>]*disabled=""/);
  assert.match(html, /<fieldset[^>]*aria-busy="true"/);
  assert.match(html, /<fieldset[^>]*aria-label="Form"/);
  assert.match(html, /role="status"[^>]*>[\s\S]*Preparing form…/);
  assert.match(html, /<label[^>]*for="title"[^>]*>Title<\/label>/);
  assert.match(html, /<input[^>]*id="title"[^>]*value="Existing title"/);
  assert.match(html, /<textarea[^>]*id="body"[^>]*><\/textarea>/);
  assert.match(html, /<button[^>]*id="published"/);
  assert.match(html, /<a[^>]*href="\/admin\/posts"[^>]*>Cancel<\/a>/);
  assert.match(html, /<button[^>]*type="submit"[^>]*disabled=""/);
  assert.doesNotMatch(html, /\binert\b/);
});

test("PageForm SSR keeps defaults, null/empty/false/zero values and gates submission", () => {
  const fields: FieldDefinition[] = [
    { field: "name", type: "text", label: "Name" },
    { field: "note", type: "text", label: "Note" },
    { field: "active", type: "boolean", label: "Active" },
    { field: "count", type: "number", label: "Count" },
  ];
  const html = renderToStaticMarkup(
    <PageForm
      fields={fields}
      action={async () => {
        return { ok: true };
      }}
      defaultValues={{ name: "Ana", note: "", active: false, count: 0 }}
      cancelHref="/admin"
      locale="es"
      mode="edit"
      submitMode="full"
    />,
  );
  assert.match(html, /<form[^>]*method="post"/);
  assert.match(html, /<fieldset[^>]*data-slot="form-gate"[^>]*disabled=""/);
  assert.match(html, /<fieldset[^>]*aria-busy="true"/);
  assert.match(html, /data-slot="form-status"[^>]*>[\s\S]*Preparando el formulario…/);
  assert.match(html, /id="page-name"[^>]*value="Ana"/);
  assert.match(html, /id="page-note"[^>]*value=""/);
  assert.match(html, /id="page-count"[^>]*value="0"/);
  assert.match(html, /<button[^>]*id="page-active"/);
  assert.match(html, /<a[^>]*href="\/admin"[^>]*>Cancelar<\/a>/);
  assert.match(html, /<button[^>]*type="submit"[^>]*disabled=""/);
  assert.doesNotMatch(html, /\binert\b/);
});

test("RelationEditor gates create/edit forms but keeps GET search usable in SSR", () => {
  const data: RelationEditorData = {
    relation: "items",
    label: "Elementos",
    pivotModel: "Pivot",
    childModel: "Item",
    childRelation: "items",
    fields: [{ field: "qty", type: "number", label: "Cantidad" }],
    fieldOptions: {},
    searchable: ["name"],
    search: "",
    childSearch: "",
    page: 1,
    perPage: 20,
    pageSize: 20,
    total: 1,
    rows: [
      {
        id: "p1",
        childId: "c1",
        child: { id: "c1", display: "Pan" },
        values: { qty: 2 },
      },
    ],
    candidates: [{ value: "c2", label: "Café" }],
    capabilities: {
      create: true,
      attach: true,
      update: true,
      reorder: false,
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
  assert.match(
    html,
    /<form[^>]*action="\/admin\/orders\/o1"[^>]*method="get"[^>]*>[\s\S]*type="search"/,
  );
  assert.match(html, /<fieldset[^>]*data-slot="form-gate"[^>]*disabled=""/);
  assert.match(html, /data-slot="form-status"[^>]*>[\s\S]*Preparando el formulario…/);
  assert.match(html, /<label[^>]*for="create-items-qty"[^>]*>Cantidad<\/label>/);
  assert.match(html, /<button[^>]*type="submit"[^>]*disabled=""/);
  assert.doesNotMatch(html, /\binert\b/);
});

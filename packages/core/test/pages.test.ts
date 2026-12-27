import assert from "node:assert/strict";
import { test } from "node:test";

import {
  assertUniquePanelSlugs,
  definePage,
  definePanel,
  type CurrentUser,
  type ResourceDefinition,
} from "../src/index.js";

function resource(model: string, slug: string): ResourceDefinition {
  return {
    model,
    navigation: { label: model, slug },
    table: { columns: [] },
    form: { fields: [] },
  };
}

test("definePage keeps a server-only page definition", () => {
  const page = definePage({
    slug: "calendar",
    label: "Calendar",
    icon: "calendar",
    group: "Clinic",
    canView: () => true,
    render: () => null,
  });

  assert.equal(page.slug, "calendar");
  assert.equal(page.label, "Calendar");
  assert.equal(page.icon, "calendar");
  assert.equal(page.group, "Clinic");
});

test("panel slugs are unique across resources and pages", () => {
  const page = definePage({
    slug: "calendar",
    label: "Calendar",
    render: () => null,
  });

  const panel = definePanel<CurrentUser>({
    title: "Admin",
    path: "/admin",
    resources: [resource("Appointment", "appointments")],
    pages: [page],
    auth: { getCurrentUser: async () => null },
  });
  assert.doesNotThrow(() => assertUniquePanelSlugs(panel));

  const conflict = definePanel<CurrentUser>({
    title: "Admin",
    path: "/admin",
    resources: [resource("Appointment", "calendar")],
    pages: [page],
    auth: { getCurrentUser: async () => null },
  });
  assert.throws(
    () => assertUniquePanelSlugs(conflict),
    /duplicate panel slug "calendar"/,
  );

  const duplicatePages = definePanel<CurrentUser>({
    title: "Admin",
    path: "/admin",
    resources: [],
    pages: [
      page,
      definePage({ slug: "calendar", label: "Other", render: () => null }),
    ],
    auth: { getCurrentUser: async () => null },
  });
  assert.throws(
    () => assertUniquePanelSlugs(duplicatePages),
    /duplicate panel slug "calendar"/,
  );

  const nested = definePanel<CurrentUser>({
    title: "Admin",
    path: "/admin",
    resources: [],
    pages: [
      definePage({ slug: "a/b", label: "Nested", render: () => null }),
    ],
    auth: { getCurrentUser: async () => null },
  });
  assert.throws(() => assertUniquePanelSlugs(nested), /invalid panel slug/);
});

test("page definitions preserve an extended CurrentUser type", () => {
  interface AppUser extends CurrentUser {
    permissions: string[];
    role: string | null;
  }

  const page = definePage<AppUser>({
    slug: "reports",
    label: { en: "Reports", es: "Informes" },
    canView: ({ user }) => user.permissions.includes("report.view"),
    render: ({ user }) => user.role ?? user.permissions.length,
  });

  const panel = definePanel<AppUser>({
    title: "Admin",
    path: "/admin",
    resources: [],
    pages: [page],
    auth: { getCurrentUser: async () => null },
  });
  assert.doesNotThrow(() => assertUniquePanelSlugs(panel));
});

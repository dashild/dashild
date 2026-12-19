import { notFound, redirect } from "next/navigation";
import type { ComponentType, ReactNode } from "react";

import {
  assertUniquePanelSlugs,
  isBuiltInAction,
  resolveFormActions,
  resolveTableActions,
  translate,
  type CurrentUser,
  type Locale,
  type PageDefinition,
  type PanelDefinition,
  type PoliciesDefinition,
  type ResourceDefinition,
  type WidgetDefinition,
} from "@dashild/core";
import {
  canPerform,
  canRunAction,
  PolicyDeniedError,
  resolvePolicy,
  type DashboardRuntime,
} from "@dashild/core/server";

import { AdminShell } from "./components/admin-shell.js";
import { DashboardHome } from "./components/dashboard-home.js";
import { ResourceDetail } from "./components/resource-detail.js";
import { ResourceForm } from "./components/resource-form.js";
import { ResourceTable } from "./components/resource-table.js";
import type { NavGroup } from "./components/nav-main.js";
import type { ThemeMode } from "./theme.js";
import type {
  DeleteAction,
  ExportAction,
  ImportAction,
  RelationAction,
  RunAction,
  SaveAction,
} from "./types.js";
import type { DashboardWidget } from "./widgets.js";

type SearchParams = Record<string, string | string[] | undefined>;

export interface AdminPageProps<TUser extends CurrentUser> {
  panel: PanelDefinition<TUser>;
  policies: PoliciesDefinition<TUser>;
  runtime: DashboardRuntime<TUser>;
  saveAction: SaveAction;
  deleteAction: DeleteAction;
  runAction: RunAction;
  relationAction?: RelationAction;
  exportAction?: ExportAction;
  importAction?: ImportAction;
  /** A client component that mounts the app's icon registry. */
  IconProvider: ComponentType<{ children: ReactNode }>;
  params: Promise<{ dashild?: string[] }>;
  searchParams: Promise<SearchParams>;
  theme: ThemeMode;
  themeToggle?: boolean;
  themeAction?: (formData: FormData) => Promise<void>;
  organizations?: { id: string; name: string }[];
  activeOrganizationId?: string | null;
  switchOrganization?: (formData: FormData) => Promise<void>;
  accountHref?: string;
  loginPath?: string;
}

/**
 * The panel route.
 *
 * A server component: it resolves the session, policies and data, then hands
 * serializable data and server actions to the shell. The mount route stays a
 * few lines and does not know about resources, policies or Prisma queries.
 */
export async function AdminPage<TUser extends CurrentUser>({
  panel,
  policies,
  runtime,
  saveAction,
  deleteAction,
  runAction,
  exportAction,
  importAction,
  relationAction,
  IconProvider,
  params,
  searchParams,
  theme,
  themeToggle = false,
  themeAction,
  organizations,
  activeOrganizationId,
  switchOrganization,
  accountHref,
  loginPath = "/login",
}: AdminPageProps<TUser>) {
  const user = await panel.auth.getCurrentUser();
  if (!user) redirect(`${loginPath}?next=${encodeURIComponent(panel.path)}`);

  const { dashild = [] } = await params;
  const raw = await searchParams;
  const [slug, second, third] = dashild;

  assertUniquePanelSlugs(panel);

  const resource = slug
    ? panel.resources.find((entry) => entry.navigation.slug === slug)
    : undefined;

  const locale = panel.locale ?? "en";
  const pageEntries: {
    definition: PageDefinition;
    visible: boolean;
  }[] = [];
  for (const definition of panel.pages ?? []) {
    const visible = definition.canView
      ? Boolean(await definition.canView({ user, locale }))
      : true;
    pageEntries.push({ definition, visible });
  }
  const page = slug
    ? pageEntries.find(
        (entry) => entry.definition.slug === slug && entry.visible,
      )?.definition
    : undefined;

  if (slug && !resource && !page) notFound();
  if (page && second) notFound();

  const widgets =
    !resource && !page
      ? await loadDashboardWidgets(panel.widgets ?? [], runtime, user, locale)
      : [];
  const section = page
    ? page.label
    : !resource
      ? translate(locale, "shell.dashboard")
      : second === "create"
        ? translate(locale, "shell.createTitle", {
            label: resource.navigation.label,
          })
        : third === "edit"
          ? translate(locale, "shell.editTitle", {
              label: resource.navigation.label,
            })
          : resource.navigation.label;
  const nextPath = page
    ? `${panel.path}/${page.slug}`
    : resource
      ? `${panel.path}/${resource.navigation.slug}`
      : panel.path;

  const groupsMap = new Map<string, NavGroup>();
  for (const entry of panel.resources) {
    const label = entry.navigation.group ?? "General";
    const group = groupsMap.get(label) ?? { label, resources: [] };
    group.resources.push({
      label: entry.navigation.label,
      url: `${panel.path}/${entry.navigation.slug}`,
      icon: entry.navigation.icon,
    });
    groupsMap.set(label, group);
  }
  for (const entry of pageEntries) {
    if (!entry.visible) continue;
    const label = entry.definition.group ?? "General";
    const group = groupsMap.get(label) ?? { label, resources: [] };
    group.resources.push({
      label: entry.definition.label,
      url: `${panel.path}/${entry.definition.slug}`,
      icon: entry.definition.icon,
      kind: "page",
    });
    groupsMap.set(label, group);
  }
  const groups = [...groupsMap.values()];
  const pageContent = page
    ? await page.render({
        user,
        locale,
        path: panel.path,
        searchParams: raw,
      })
    : null;

  return (
    <IconProvider>
      <AdminShell
        title={panel.title}
        path={panel.path}
        section={section}
        theme={theme}
        primary={panel.theme?.primary}
        themeToggle={themeToggle}
        nextPath={nextPath}
        maxContentWidth={panel.maxContentWidth}
        sidebarCollapsible={panel.sidebar?.collapsible}
        groups={groups}
        user={{
          name: user.name ?? user.email ?? translate(locale, "shell.user"),
          email: user.email ?? "",
        }}
        signOut={panel.auth.signOut}
        organizations={organizations}
        activeOrganizationId={activeOrganizationId}
        switchOrganization={switchOrganization}
        themeAction={themeAction}
        locale={locale}
        timezone={panel.timezone}
        accountHref={accountHref}
        brand={panel.brand}
      >
        {page ? (
          (pageContent as ReactNode)
        ) : !resource ? (
          <DashboardHome
            resources={panel.resources}
            widgets={widgets}
            path={panel.path}
            locale={locale}
          />
        ) : second === "create" ? (
          <ResourceFormPage
            runtime={runtime}
            resource={resource}
            locale={locale}
            user={user}
            policies={policies}
            saveAction={saveAction}
            runAction={runAction}
            basePath={panel.path}
            mode="create"
          />
        ) : second && third === "edit" ? (
          <ResourceFormPage
            runtime={runtime}
            resource={resource}
            id={second}
            locale={locale}
            user={user}
            policies={policies}
            saveAction={saveAction}
            runAction={runAction}
            basePath={panel.path}
            mode="edit"
          />
        ) : second ? (
          <ResourceViewPage
            runtime={runtime}
            resource={resource}
            id={second}
            locale={locale}
            user={user}
            policies={policies}
            {...(relationAction ? { relationAction } : {})}
            basePath={panel.path}
          />
        ) : (
          <ResourceContent
            runtime={runtime}
            resource={resource}
            raw={raw}
            locale={locale}
            user={user}
            policies={policies}
            deleteAction={deleteAction}
            runAction={runAction}
            exportAction={exportAction}
            importAction={importAction}
            basePath={panel.path}
          />
        )}
      </AdminShell>
    </IconProvider>
  );
}

/** Loads widget data with the scoped client and returns serializable values. */
async function loadDashboardWidgets<TUser extends CurrentUser>(
  definitions: WidgetDefinition[],
  runtime: DashboardRuntime<TUser>,
  user: TUser,
  locale: Locale,
): Promise<DashboardWidget[]> {
  if (definitions.length === 0) return [];

  const ordered = [...definitions].sort(
    (left, right) => (left.sort ?? 0) - (right.sort ?? 0),
  );
  const db = runtime.client(user);
  const now = new Date();
  const widgets: DashboardWidget[] = [];

  for (const [index, definition] of ordered.entries()) {
    const base = {
      id: `${definition.type}-${index}`,
      title: definition.title,
      description: definition.description,
      width:
        definition.width ??
        (definition.type === "chart" ? "half" : "full"),
      sort: definition.sort ?? 0,
    };

    try {
      if (
        definition.canView &&
        !(await definition.canView({ user, locale }))
      ) {
        continue;
      }

      if (definition.type === "stats") {
        const items = await definition.data({ user, db, locale, now });
        widgets.push({ ...base, type: "stats", items });
        continue;
      }

      if (definition.type === "chart") {
        const data = await definition.data({ user, db, locale, now });
        widgets.push({
          ...base,
          type: "chart",
          chart: definition.chart,
          data,
        });
        continue;
      }

      if (definition.type === "custom") {
        if (definition.render) {
          const content = await definition.render({ user, db, locale, now });
          widgets.push({ ...base, type: "custom", content });
          continue;
        }
        if (definition.component) {
          const data = definition.data
            ? await definition.data({ user, db, locale, now })
            : {};
          widgets.push({
            ...base,
            type: "custom",
            component: definition.component,
            data,
          });
          continue;
        }
        throw new Error(
          "Custom widget needs a server render() or a component + data.",
        );
      }

      const rows = await definition.data({ user, db, locale, now });
      widgets.push({
        ...base,
        type: "table",
        columns: definition.columns,
        rows,
        ...(definition.empty ? { empty: definition.empty } : {}),
        ...(definition.mobileCards !== undefined
          ? { mobileCards: definition.mobileCards }
          : {}),
      });
    } catch (error) {
      console.error(
        `[dashild] widget "${definition.title ?? index}" failed to load`,
        error,
      );
      widgets.push({ ...base, type: "error" });
    }
  }

  return widgets;
}

/** Operations the current user may perform on a resource. */
async function resourceCapabilities<TUser extends CurrentUser>(
  resource: ResourceDefinition,
  policies: PoliciesDefinition<TUser>,
  locale: Locale,
  user: TUser,
) {
  const resolved = await resolvePolicy(resource, policies, user);
  if (!resolved.ok) {
    return {
      ok: false as const,
      canCreate: false,
      canView: false,
      canUpdate: false,
      canDelete: false,
      allowedActions: [] as string[],
    };
  }

  // A create predicate may depend on the values (for example, the target
  // organization). The UI asks with the active organization as the candidate;
  // the server still checks the values actually submitted.
  const candidate = resolved.policy.context.organizationId
    ? {
        organization: resolved.policy.context.organizationId,
        organizationId: resolved.policy.context.organizationId,
      }
    : undefined;

  const [canCreate, canView, canUpdate, canDelete] = await Promise.all([
    canPerform(resolved.policy, "create", candidate),
    canPerform(resolved.policy, "view"),
    canPerform(resolved.policy, "update"),
    canPerform(resolved.policy, "delete"),
  ]);

  const custom = [
    ...resolveTableActions(resource, locale),
    ...resolveFormActions(resource, locale),
  ].filter((action) => !isBuiltInAction(action.name));

  const allowedActions = (
    await Promise.all(
      custom.map(async (action) =>
        (await canRunAction(resolved.policy, action)) ? action.name : null,
      ),
    )
  ).filter((name): name is string => name !== null);

  return {
    ok: true as const,
    canCreate,
    canView,
    canUpdate,
    canDelete,
    allowedActions: [...new Set(allowedActions)],
  };
}

async function ResourceContent<TUser extends CurrentUser>({
  runtime,
  resource,
  raw,
  locale,
  user,
  policies,
  deleteAction,
  runAction,
  exportAction,
  importAction,
  basePath,
}: {
  runtime: DashboardRuntime<TUser>;
  resource: ResourceDefinition;
  raw: SearchParams;
  locale: Locale;
  user: TUser;
  policies: PoliciesDefinition<TUser>;
  deleteAction: DeleteAction;
  runAction: RunAction;
  exportAction?: ExportAction;
  importAction?: ImportAction;
  basePath: string;
}) {
  let data;
  try {
    data = await runtime.list(resource, raw, user);
  } catch (error) {
    if (error instanceof PolicyDeniedError) notFound();
    throw error;
  }

  const capabilities = await resourceCapabilities(
    resource,
    policies,
    locale,
    user,
  );

  const filterOptions = resource.table.filters?.length
    ? await runtime.filterOptions(resource, user)
    : {};

  return (
    <ResourceTable
      resource={resource}
      rows={data.rows}
      total={data.total}
      params={data.params}
      locale={locale}
      canCreate={capabilities.canCreate}
      canView={capabilities.canView}
      canUpdate={capabilities.canUpdate}
      canDelete={capabilities.canDelete}
      allowedActions={capabilities.allowedActions}
      filterOptions={filterOptions}
      exportAction={exportAction}
      importAction={importAction}
      deleteAction={deleteAction}
      runAction={runAction}
      basePath={`${basePath}/${resource.navigation.slug}`}
    />
  );
}

async function ResourceFormPage<TUser extends CurrentUser>({
  runtime,
  resource,
  id,
  locale,
  user,
  policies,
  saveAction,
  runAction,
  basePath,
  mode,
}: {
  runtime: DashboardRuntime<TUser>;
  resource: ResourceDefinition;
  id?: string;
  locale: Locale;
  user: TUser;
  policies: PoliciesDefinition<TUser>;
  saveAction: SaveAction;
  runAction: RunAction;
  basePath: string;
  mode: "create" | "edit";
}) {
  const capabilities = await resourceCapabilities(
    resource,
    policies,
    locale,
    user,
  );
  if (mode === "create" ? !capabilities.canCreate : !capabilities.canUpdate) {
    notFound();
  }

  let options;
  let values = null;

  try {
    options = await runtime.formOptions(resource, user, id);
    values = id ? await runtime.record(resource, id, user) : null;
  } catch (error) {
    if (error instanceof PolicyDeniedError) notFound();
    throw error;
  }

  if (id && !values) notFound();

  const title =
    mode === "create"
      ? translate(locale, "shell.createTitle", {
          label: resource.navigation.label,
        })
      : translate(locale, "shell.editTitle", {
          label: resource.navigation.label,
        });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">
          {translate(locale, "shell.formHint")}
        </p>
      </div>
      <ResourceForm
        slug={resource.navigation.slug}
        path={basePath}
        resource={resource}
        id={id}
        values={values}
        options={options}
        actions={resolveFormActions(resource, locale)}
        saveAction={saveAction}
        runAction={runAction}
        locale={locale}
        allowedActions={capabilities.allowedActions}
      />
    </div>
  );
}

async function ResourceViewPage<TUser extends CurrentUser>({
  runtime,
  resource,
  id,
  locale,
  user,
  policies,
  relationAction,
  basePath,
}: {
  runtime: DashboardRuntime<TUser>;
  resource: ResourceDefinition;
  id: string;
  locale: Locale;
  user: TUser;
  policies: PoliciesDefinition<TUser>;
  relationAction?: RelationAction;
  exportAction?: ExportAction;
  importAction?: ImportAction;
  basePath: string;
}) {
  let row;
  try {
    row = await runtime.record(resource, id, user);
  } catch (error) {
    if (error instanceof PolicyDeniedError) notFound();
    throw error;
  }

  if (!row) notFound();

  const capabilities = await resourceCapabilities(
    resource,
    policies,
    locale,
    user,
  );
  let relations: Awaited<
    ReturnType<DashboardRuntime<TUser>["relationManagers"]>
  > = [];
  if (relationAction) {
    try {
      relations = await runtime.relationManagers(resource, id, user);
    } catch (error) {
      if (!(error instanceof PolicyDeniedError)) throw error;
    }
  }

  return (
    <ResourceDetail
      resource={resource}
      path={basePath}
      row={row}
      locale={locale}
      canUpdate={capabilities.canUpdate}
      relations={relations}
      relationAction={relationAction}
    />
  );
}

import { notFound, redirect } from "next/navigation";
import type { ComponentType, ReactNode } from "react";

import {
  actionFormOptions,
  assertUniquePanelSlugs,
  isBuiltInAction,
  matchLocale,
  normalizeLocale,
  resolveFormatLocale,
  resolveFormActions,
  resolveLocalized,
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

import { parseDashboardFilters } from "./dashboard-filters.js";
import { applyWidgetPreferences } from "./widgets.js";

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
  RelationMutationAction,
  RunAction,
  SaveAction,
  WidgetPreferencesAction,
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
  relationMutationAction?: RelationMutationAction;
  widgetPreferencesAction?: WidgetPreferencesAction;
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
  /** Optional request locale resolved by the route (cookie/session/header). */
  locale?: Locale;
  /** Optional regional format locale for this request. */
  formatLocale?: string;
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
  relationMutationAction,
  widgetPreferencesAction,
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
  locale: requestedLocale,
  formatLocale: requestedFormatLocale,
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

  // Locale precedence: user preference → request locale (cookie/header) →
  // panel default → English. The format locale is regional and independent.
  const locale =
    matchLocale(user.locale) ??
    matchLocale(requestedLocale) ??
    normalizeLocale(panel.locale);
  const formatLocale = resolveFormatLocale(
    locale,
    requestedFormatLocale ?? panel.formatLocale,
  );
  const requestRuntime =
    typeof runtime.withLocale === "function"
      ? runtime.withLocale(locale, formatLocale)
      : runtime;
  let headerSlot: ReactNode = null;
  if (panel.headerSlot) {
    try {
      headerSlot = (await panel.headerSlot({
        user,
        locale,
        formatLocale,
        db: requestRuntime.client(user),
      })) as ReactNode;
    } catch (error) {
      console.error("[dashild] header slot failed", error);
    }
  }
  const pageEntries: {
    definition: PageDefinition<TUser>;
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

  const dashboardFilters = panel.dashboardFilters ?? [];
  const filterValues = parseDashboardFilters(dashboardFilters, raw);
  let widgetPreferences = null;
  if (!resource && !page && panel.widgetPreferences) {
    try {
      widgetPreferences = await requestRuntime.loadWidgetPreferences(
        user,
        panel.widgetPreferences,
      );
    } catch (error) {
      console.error("[dashild] widget preferences failed to load", error);
      widgetPreferences = null;
    }
  }
  let widgetCatalog: DashboardWidget[] = [];
  let widgets: DashboardWidget[] = [];
  if (!resource && !page) {
    widgetCatalog = await loadDashboardWidgets(
      panel.widgets ?? [],
      requestRuntime,
      user,
      locale,
      formatLocale,
      filterValues,
    );
    widgets = applyWidgetPreferences(widgetCatalog, widgetPreferences);
  }
  const section = page
    ? resolveLocalized(page.label, locale)
    : !resource
      ? translate(locale, "shell.dashboard")
      : second === "create"
        ? translate(locale, "shell.createTitle", {
            label: resolveLocalized(resource.navigation.label, locale),
          })
        : third === "edit"
          ? translate(locale, "shell.editTitle", {
              label: resolveLocalized(resource.navigation.label, locale),
            })
          : resolveLocalized(resource.navigation.label, locale);
  const nextPath = page
    ? `${panel.path}/${page.slug}`
    : resource
      ? `${panel.path}/${resource.navigation.slug}`
      : panel.path;

  const navigation = panel.navigation?.dashboard ?? {};
  const groupsMap = new Map<
    string,
    {
      label: string;
      entries: Array<{
        label: string;
        url: string;
        icon?: string;
        kind: "resource" | "page" | "dashboard";
        order: number;
        sequence: number;
      }>;
    }
  >();
  let entrySequence = 0;
  const addNavigationEntry = (
    groupLabel: string,
    entry: {
      label: string;
      url: string;
      icon?: string;
      kind: "resource" | "page" | "dashboard";
      order: number;
    },
  ) => {
    const group = groupsMap.get(groupLabel) ?? {
      label: groupLabel,
      entries: [],
    };
    group.entries.push({ ...entry, sequence: entrySequence++ });
    groupsMap.set(groupLabel, group);
  };

  if (navigation.show !== false) {
    addNavigationEntry(
      resolveLocalized(
        navigation.group,
        locale,
        translate(locale, "shell.panel"),
      ),
      {
      label: resolveLocalized(
        navigation.label,
        locale,
        translate(locale, "shell.dashboard"),
      ),
      url: panel.path,
      icon: navigation.icon ?? "layout-dashboard",
      kind: "dashboard",
      order: navigation.order ?? 0,
      },
    );
  }
  for (const entry of panel.resources) {
    addNavigationEntry(
      resolveLocalized(entry.navigation.group, locale, "General"),
      {
      label: resolveLocalized(entry.navigation.label, locale),
      url: `${panel.path}/${entry.navigation.slug}`,
      ...(entry.navigation.icon ? { icon: entry.navigation.icon } : {}),
      kind: "resource",
      order: entry.navigation.order ?? 0,
      },
    );
  }
  for (const entry of pageEntries) {
    if (!entry.visible) continue;
    addNavigationEntry(
      resolveLocalized(entry.definition.group, locale, "General"),
      {
      label: resolveLocalized(entry.definition.label, locale),
      url: `${panel.path}/${entry.definition.slug}`,
      ...(entry.definition.icon ? { icon: entry.definition.icon } : {}),
      kind: "page",
      order: entry.definition.order ?? 0,
      },
    );
  }

  const groups: NavGroup[] = [...groupsMap.values()].map((group) => ({
    label: group.label,
    resources: [...group.entries]
      .sort(
        (left, right) =>
          left.order - right.order || left.sequence - right.sequence,
      )
      .map((entry) => ({
        label: entry.label,
        url: entry.url,
        ...(entry.icon ? { icon: entry.icon } : {}),
        kind: entry.kind,
      })),
  }));
  const preferredGroups = (panel.navigation?.groups ?? []).map((label) =>
    resolveLocalized(label, locale),
  );
  if (preferredGroups.length > 0) {
    const groupOrder = new Map<string, number>();
    preferredGroups.forEach((label, index) => {
      if (!groupOrder.has(label)) groupOrder.set(label, index);
    });
    groups.sort((left, right) => {
      const leftOrder = groupOrder.get(left.label);
      const rightOrder = groupOrder.get(right.label);
      if (leftOrder !== undefined && rightOrder !== undefined) {
        return leftOrder - rightOrder;
      }
      if (leftOrder !== undefined) return -1;
      if (rightOrder !== undefined) return 1;
      return 0;
    });
  }

  const pageContent = page
    ? await page.render({
        user,
        locale,
        formatLocale,
        timezone: panel.timezone,
        path: panel.path,
        searchParams: raw,
      })
    : null;

  return (
    <IconProvider>
      <AdminShell
        title={resolveLocalized(panel.title, locale)}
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
        formatLocale={formatLocale}
        timezone={panel.timezone}
        headerSlot={headerSlot}
        accountHref={accountHref}
        brand={panel.brand}
      >
        {page ? (
          (pageContent as ReactNode)
        ) : !resource ? (
          <DashboardHome
            resources={panel.resources}
            widgets={widgets}
            widgetCatalog={widgetCatalog}
            widgetPreferences={widgetPreferences}
            widgetPreferencesAction={widgetPreferencesAction}
            filters={dashboardFilters}
            filterValues={filterValues}
            path={panel.path}
            locale={locale}
            home={panel.home}
          />
        ) : second === "create" ? (
          <ResourceFormPage
            runtime={requestRuntime}
            resource={resource}
            locale={locale}
            formatLocale={formatLocale}
            timezone={panel.timezone}
            user={user}
            policies={policies}
            saveAction={saveAction}
            runAction={runAction}
            basePath={panel.path}
            mode="create"
          />
        ) : second && third === "edit" ? (
          <ResourceFormPage
            runtime={requestRuntime}
            resource={resource}
            id={second}
            locale={locale}
            formatLocale={formatLocale}
            timezone={panel.timezone}
            user={user}
            policies={policies}
            saveAction={saveAction}
            runAction={runAction}
            basePath={panel.path}
            mode="edit"
          />
        ) : second ? (
          <ResourceViewPage
            runtime={requestRuntime}
            resource={resource}
            id={second}
            locale={locale}
            user={user}
            policies={policies}
            raw={raw}
            {...(relationAction ? { relationAction } : {})}
            {...(relationMutationAction ? { relationMutationAction } : {})}
            basePath={panel.path}
          />
        ) : (
          <ResourceContent
            runtime={requestRuntime}
            resource={resource}
            raw={raw}
            locale={locale}
            formatLocale={formatLocale}
            timezone={panel.timezone}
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
  formatLocale: string,
  filters: Record<string, string>,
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
      id: definition.id ?? `${definition.type}-${index}`,
      ...(definition.refreshSeconds !== undefined
        ? { refreshSeconds: definition.refreshSeconds }
        : {}),
      title: definition.title
        ? resolveLocalized(definition.title, locale)
        : undefined,
      description: definition.description
        ? resolveLocalized(definition.description, locale)
        : undefined,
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
        const items = await definition.data({ user, db, locale, formatLocale, filters, now });
        widgets.push({ ...base, type: "stats", items });
        continue;
      }

      if (definition.type === "chart") {
        const data = await definition.data({ user, db, locale, formatLocale, filters, now });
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
          const content = await definition.render({ user, db, locale, formatLocale, filters, now });
          widgets.push({ ...base, type: "custom", content });
          continue;
        }
        if (definition.component) {
          const data = definition.data
            ? await definition.data({ user, db, locale, formatLocale, filters, now })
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

      const rows = await definition.data({ user, db, locale, formatLocale, filters, now });
      widgets.push({
        ...base,
        type: "table",
        columns: definition.columns,
        rows,
        ...(definition.empty
          ? { empty: resolveLocalized(definition.empty, locale) }
          : {}),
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
  formatLocale,
  timezone,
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
  formatLocale: string;
  timezone?: string;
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
  const actionOptions = actionFormOptions(
    resolveTableActions(resource, locale),
    locale,
    timezone,
    formatLocale,
  );

  return (
    <ResourceTable
      resource={resource}
      actionOptions={actionOptions}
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
  formatLocale,
  timezone,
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
  formatLocale: string;
  timezone?: string;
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
          label: resolveLocalized(resource.navigation.label, locale),
        })
      : translate(locale, "shell.editTitle", {
          label: resolveLocalized(resource.navigation.label, locale),
        });
  const formActions = resolveFormActions(resource, locale);
  const actionOptions = actionFormOptions(formActions, locale, timezone, formatLocale);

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
        actions={formActions}
        actionOptions={actionOptions}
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
  raw,
  relationAction,
  relationMutationAction,
  basePath,
}: {
  runtime: DashboardRuntime<TUser>;
  resource: ResourceDefinition;
  id: string;
  locale: Locale;
  user: TUser;
  policies: PoliciesDefinition<TUser>;
  raw: SearchParams;
  relationAction?: RelationAction;
  relationMutationAction?: RelationMutationAction;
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

  const relationEditors: Awaited<
    ReturnType<DashboardRuntime<TUser>["relationEditor"]>
  >[] = [];
  if (relationMutationAction && resource.relations?.length) {
    const param = (value: string | string[] | undefined) =>
      Array.isArray(value) ? value[0] : value;
    for (const editor of resource.relations) {
      try {
        relationEditors.push(
          await runtime.relationEditor(resource, id, editor.relation, user, {
            search: param(raw[`re_${editor.relation}_q`]),
            childSearch: param(raw[`re_${editor.relation}_child`]),
            page: param(raw[`re_${editor.relation}_page`]),
          }),
        );
      } catch (error) {
        if (!(error instanceof PolicyDeniedError)) throw error;
      }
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
      relationEditors={relationEditors}
      relationMutationAction={relationMutationAction}
    />
  );
}

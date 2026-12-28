import Link from "next/link";
import { Table2 } from "lucide-react";

import {
  resolveLocalized,
  translate,
  type DashboardFilterDefinition,
  type Locale,
  type PanelHomeDefinition,
  type ResourceDefinition,
  type WidgetPreferences,
} from "@dashild/core";

import { Button } from "../ui/button.js";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui/card.js";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "../ui/empty.js";
import type { WidgetPreferencesAction } from "../types.js";
import type { DashboardWidget } from "../widgets.js";

import {
  dashboardFilterLabel,
  dashboardFilterOptionLabels,
} from "../dashboard-filters.js";
import { DashboardWidgets } from "./dashboard-widgets.js";
import { WidgetPreferencesForm } from "./widget-preferences-form.js";
import { Input } from "../ui/input.js";

interface DashboardHomeProps {
  resources: ResourceDefinition[];
  widgets?: DashboardWidget[];
  path: string;
  locale?: Locale;
  /** `panel.home`: heading, subtitle and resource card customization. */
  home?: PanelHomeDefinition;
  filters?: DashboardFilterDefinition[];
  filterValues?: Record<string, string>;
  widgetCatalog?: DashboardWidget[];
  widgetPreferences?: WidgetPreferences | null;
  widgetPreferencesAction?: WidgetPreferencesAction;
}

export function DashboardHome({
  resources,
  widgets = [],
  path,
  locale,
  home,
  filters = [],
  filterValues = {},
  widgetCatalog = [],
  widgetPreferences = null,
  widgetPreferencesAction,
}: DashboardHomeProps) {
  const hasWidgets = widgets.length > 0;
  const title = resolveLocalized(
    home?.title,
    locale,
    translate(locale, "shell.dashboard"),
  );
  const subtitle =
    home?.subtitle === false
      ? null
      : home?.subtitle !== undefined
        ? resolveLocalized(home.subtitle, locale)
        : translate(locale, "shell.dashboardDescription");
  const resourcesConfig = home?.resources;
  const showResources = resourcesConfig !== false;
  const resourcesObject =
    resourcesConfig && typeof resourcesConfig === "object"
      ? resourcesConfig
      : {};
  const resourcesTitle = resolveLocalized(
    resourcesObject.title,
    locale,
    translate(locale, "shell.resources"),
  );
  const showModel = resourcesObject.showModel !== false;
  const showResourcesTitle =
    hasWidgets || resourcesObject.title !== undefined;

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle !== null ? (
          subtitle === translate(locale, "shell.dashboardDescription") ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {translate(locale, "shell.dashboardDescription").split("panel.ts")[0]}
              <code className="text-foreground">panel.ts</code>
              {translate(locale, "shell.dashboardDescription").split("panel.ts")[1] ?? ""}
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
          )
        ) : null}
      </div>

      {filters.length > 0 ? (
        <form
          action={path}
          method="get"
          className="flex flex-wrap items-end gap-3 rounded-lg border bg-muted/30 p-3"
          aria-label={translate(locale, "shell.filters")}
        >
          {filters.map((filter) => {
            const label = dashboardFilterLabel(filter, locale);
            const id = `dashboard-filter-${filter.field}`;
            if (filter.type === "dateRange") {
              return (
                <div key={filter.field} className="flex min-w-40 flex-col gap-1">
                  <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
                    {label}
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      id={id}
                      name={`${filter.field}From`}
                      type="date"
                      aria-label={`${label} ${translate(locale, "shell.from")}`}
                      defaultValue={filterValues[`${filter.field}From`] ?? ""}
                      className="min-h-11 min-w-36 sm:min-h-9 sm:h-9"
                    />
                    <span
                      aria-hidden="true"
                      className="text-xs text-muted-foreground"
                    >
                      –
                    </span>
                    <Input
                      id={`${id}-to`}
                      name={`${filter.field}To`}
                      type="date"
                      aria-label={`${label} ${translate(locale, "shell.to")}`}
                      defaultValue={filterValues[`${filter.field}To`] ?? ""}
                      className="min-h-11 min-w-36 sm:min-h-9 sm:h-9"
                    />
                  </div>
                </div>
              );
            }
            if (filter.type === "select" || filter.type === "boolean") {
              const options =
                filter.type === "boolean"
                  ? [
                      { value: "true", label: translate(locale, "shell.yes") },
                      { value: "false", label: translate(locale, "shell.no") },
                    ]
                  : dashboardFilterOptionLabels(filter, locale);
              return (
                <div key={filter.field} className="flex min-w-40 flex-col gap-1">
                  <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
                    {label}
                  </label>
                  <select
                    id={id}
                    name={filter.field}
                    defaultValue={filterValues[filter.field] ?? ""}
                    className="min-h-11 rounded-md border border-input bg-transparent px-2 text-sm sm:min-h-9"
                  >
                    <option value="">{translate(locale, "shell.anyOption")}</option>
                    {options.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              );
            }
            return (
              <div key={filter.field} className="flex min-w-40 flex-col gap-1">
                <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
                  {label}
                </label>
                <Input
                  id={id}
                  name={filter.field}
                  type="text"
                  defaultValue={filterValues[filter.field] ?? filter.defaultValue ?? ""}
                  className="min-h-11 sm:min-h-9"
                />
              </div>
            );
          })}
          <Button type="submit" size="sm" variant="secondary" className="min-h-11 sm:min-h-7">
            {translate(locale, "shell.apply")}
          </Button>
          {Object.keys(filterValues).length > 0 ? (
            <Button asChild size="sm" variant="ghost" className="min-h-11 sm:min-h-7">
              <Link href={path}>{translate(locale, "shell.clearFilters")}</Link>
            </Button>
          ) : null}
        </form>
      ) : null}

      {widgetPreferencesAction && widgetCatalog.length > 0 ? (
        <WidgetPreferencesForm
          widgets={widgetCatalog}
          preferences={widgetPreferences}
          action={widgetPreferencesAction}
          locale={locale}
        />
      ) : null}

      {hasWidgets ? (
        <DashboardWidgets widgets={widgets} locale={locale} />
      ) : null}

      {showResources && resources.length === 0 && !hasWidgets ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Table2 />
            </EmptyMedia>
            <EmptyTitle>{translate(locale, "shell.noResources")}</EmptyTitle>
            <EmptyDescription>
              {translate(locale, "shell.noResourcesDescription")}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <code className="rounded-md bg-muted px-3 py-2 text-sm">
              pnpm dashild make:resource User
            </code>
          </EmptyContent>
        </Empty>
      ) : showResources && resources.length > 0 ? (
        <section className="flex flex-col gap-3">
          {showResourcesTitle ? (
            <h2 className="text-sm font-medium">{resourcesTitle}</h2>
          ) : null}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {resources.map((resource) => {
              const resourceLabel = resolveLocalized(
                resource.navigation.label,
                locale,
              );
              return (
                <Card key={resource.navigation.slug}>
                  <CardHeader>
                    <CardTitle>{resourceLabel}</CardTitle>
                    {showModel ? (
                      <CardDescription>
                        {translate(locale, "shell.model")}{" "}
                        <code>{resource.model}</code>
                      </CardDescription>
                    ) : null}
                  </CardHeader>
                  <CardContent>
                    <Button asChild size="sm">
                      <Link
                        href={`${path}/${resource.navigation.slug}`}
                        aria-label={`${translate(locale, "shell.open")} ${resourceLabel}`}
                      >
                        {translate(locale, "shell.open")}
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}

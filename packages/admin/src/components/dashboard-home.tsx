import Link from "next/link";
import { Table2 } from "lucide-react";

import {
  resolveLocalized,
  translate,
  type Locale,
  type PanelHomeDefinition,
  type ResourceDefinition,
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
import type { DashboardWidget } from "../widgets.js";

import { DashboardWidgets } from "./dashboard-widgets.js";

interface DashboardHomeProps {
  resources: ResourceDefinition[];
  widgets?: DashboardWidget[];
  path: string;
  locale?: Locale;
  /** `panel.home`: heading, subtitle and resource card customization. */
  home?: PanelHomeDefinition;
}

export function DashboardHome({
  resources,
  widgets = [],
  path,
  locale,
  home,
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
            {resources.map((resource) => (
              <Card key={resource.navigation.slug}>
                <CardHeader>
                  <CardTitle>{resolveLocalized(resource.navigation.label, locale)}</CardTitle>
                  {showModel ? (
                    <CardDescription>
                      {translate(locale, "shell.model")}{" "}
                      <code>{resource.model}</code>
                    </CardDescription>
                  ) : null}
                </CardHeader>
                <CardContent>
                  <Button asChild size="sm">
                    <Link href={`${path}/${resource.navigation.slug}`}>
                      {translate(locale, "shell.open")}
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

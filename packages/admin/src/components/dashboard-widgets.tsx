import Link from "next/link";
import type { ReactNode } from "react";

import {
  resolveLocalized,
  translate,
  type Locale,
  type StatWidgetItem,
  type WidgetColor,
} from "@dashild/core";

import { Card, CardContent, CardHeader, CardTitle } from "../ui/card.js";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table.js";
import type { DashboardWidget } from "../widgets.js";
import { resolveColumnCardLayout } from "./card-layout.js";
import { CellValue } from "./cell-value.js";
import { CustomWidgetSlot } from "./custom-widget-slot.js";
import { resolveIcon } from "./icon-map.js";
import { WidgetChart } from "./widget-chart.js";
import { WidgetRefresh } from "./widget-refresh.js";

const WIDTH_CLASS: Record<DashboardWidget["width"], string> = {
  full: "md:col-span-2 xl:col-span-6",
  half: "md:col-span-1 xl:col-span-3",
  third: "md:col-span-1 xl:col-span-2",
  "two-thirds": "md:col-span-2 xl:col-span-4",
};

const COLOR_VALUE: Record<WidgetColor, string> = {
  default: "text-foreground",
  info: "text-sky-700 dark:text-sky-300",
  success: "text-emerald-700 dark:text-emerald-300",
  warning: "text-amber-700 dark:text-amber-300",
  danger: "text-red-700 dark:text-red-300",
};

const COLOR_DESCRIPTION: Record<WidgetColor, string> = {
  default: "text-muted-foreground",
  info: "text-sky-700 dark:text-sky-300",
  success: "text-emerald-700 dark:text-emerald-300",
  warning: "text-amber-700 dark:text-amber-300",
  danger: "text-red-700 dark:text-red-300",
};

interface DashboardWidgetsProps {
  widgets: DashboardWidget[];
  locale?: Locale;
}

/** Rendered above the resource cards on the dashboard home. */
export function DashboardWidgets({
  widgets,
  locale,
}: DashboardWidgetsProps) {
  if (widgets.length === 0) return null;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
      {widgets.map((widget) => (
        <div key={widget.id} className={WIDTH_CLASS[widget.width]}>
          <WidgetRefresh seconds={widget.refreshSeconds}>
            <WidgetBlock widget={widget} locale={locale} />
          </WidgetRefresh>
        </div>
      ))}
    </div>
  );
}

function WidgetBlock({
  widget,
  locale,
}: {
  widget: DashboardWidget;
  locale?: Locale;
}) {
  if (widget.type === "stats") {
    return <StatsBlock widget={widget} locale={locale} />;
  }

  if (widget.type === "error") {
    return (
      <Card className="h-full">
        <CardHeader>
          <CardTitle>
            {widget.title ?? translate(locale, "widget.untitled")}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {widget.message ?? translate(locale, "widget.error")}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="h-full">
      {widget.title || widget.description ? (
        <CardHeader>
          {widget.title ? <CardTitle>{widget.title}</CardTitle> : null}
          {widget.description ? (
            <p className="text-sm text-muted-foreground">{widget.description}</p>
          ) : null}
        </CardHeader>
      ) : null}
      <CardContent className={widget.title ? "" : "pt-0"}>
        {widget.type === "chart" ? (
          <WidgetChart
            data={widget.data}
            type={widget.chart}
            locale={locale}
            title={widget.title}
          />
        ) : widget.type === "custom" ? (
          widget.content !== undefined ? (
            (widget.content as ReactNode)
          ) : widget.component ? (
            <CustomWidgetSlot
              component={widget.component}
              data={widget.data ?? {}}
              title={widget.title}
              description={widget.description}
              locale={locale}
            />
          ) : null
        ) : (
          <TableWidgetTable widget={widget} locale={locale} />
        )}
      </CardContent>
    </Card>
  );
}

function StatsBlock({
  widget,
  locale,
}: {
  widget: Extract<DashboardWidget, { type: "stats" }>;
  locale?: Locale;
}) {
  const grid =
    widget.items.length >= 4
      ? "sm:grid-cols-2 xl:grid-cols-4"
      : widget.items.length === 3
        ? "sm:grid-cols-3"
        : widget.items.length === 2
          ? "sm:grid-cols-2"
          : "";

  return (
    <section className="flex h-full flex-col gap-3">
      {widget.title || widget.description ? (
        <div>
          {widget.title ? (
            <h2 className="text-sm font-medium">{widget.title}</h2>
          ) : null}
          {widget.description ? (
            <p className="text-sm text-muted-foreground">
              {widget.description}
            </p>
          ) : null}
        </div>
      ) : null}
      <div className={`grid grid-cols-1 gap-4 ${grid}`}>
        {widget.items.map((item, index) => (
          <StatCard key={`${String(item.label)}-${index}`} item={item} locale={locale} />
        ))}
      </div>
    </section>
  );
}

function StatCard({ item, locale }: { item: StatWidgetItem; locale?: Locale }) {
  const color = item.color ?? "default";
  const Icon = resolveIcon(item.descriptionIcon);
  const content = (
    <Card
      size="sm"
      className={item.href ? "h-full transition-colors hover:bg-muted/40" : "h-full"}
    >
      <CardHeader>
        <p className="text-sm text-muted-foreground">
          {resolveLocalized(item.label, locale)}
        </p>
        <CardTitle
          className={`text-2xl font-semibold tracking-tight tabular-nums ${COLOR_VALUE[color]}`}
        >
          {item.value}
        </CardTitle>
      </CardHeader>
      {item.description || item.chart ? (
        <CardContent className="flex flex-col gap-2">
          {item.description ? (
            <p
              className={`flex items-center gap-1.5 text-xs ${COLOR_DESCRIPTION[color]}`}
            >
              {Icon ? <Icon className="size-3.5" aria-hidden="true" /> : null}
              {resolveLocalized(item.description, locale)}
            </p>
          ) : null}
          {item.chart && item.chart.length > 1 ? (
            <span className={COLOR_DESCRIPTION[color]}>
              <StatSparkline values={item.chart} />
            </span>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );

  return item.href ? <Link href={item.href}>{content}</Link> : content;
}

function StatSparkline({ values }: { values: number[] }) {
  const width = 120;
  const height = 28;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = width / Math.max(values.length - 1, 1);
  const points = values.map((value, index) => {
    const x = index * step;
    const y = height - ((value - min) / span) * (height - 2) - 1;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-7 w-full max-w-[7.5rem]"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d={`M${points.join(" L")}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function TableWidgetTable({
  widget,
  locale,
}: {
  widget: Extract<DashboardWidget, { type: "table" }>;
  locale?: Locale;
}) {
  if (widget.rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {widget.empty ?? translate(locale, "widget.empty")}
      </p>
    );
  }

  const table = (
    <Table>
      <TableCaption className="sr-only">
        {widget.title ?? translate(locale, "widget.tableCaption")}
      </TableCaption>
      <TableHeader>
        <TableRow>
          {widget.columns.map((column) => (
            <TableHead key={column.field} scope="col">
              {resolveLocalized(column.label, locale, column.field)}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {widget.rows.map((row, index) => (
          <TableRow key={String(row.id ?? index)}>
            {widget.columns.map((column, columnIndex) =>
              columnIndex === 0 ? (
                <TableHead
                  key={column.field}
                  scope="row"
                  className="h-auto font-medium"
                >
                  <CellValue
                    value={row[column.field]}
                    row={row}
                    column={column}
                    locale={locale}
                  />
                </TableHead>
              ) : (
                <TableCell key={column.field}>
                  <CellValue
                    value={row[column.field]}
                    row={row}
                    column={column}
                    locale={locale}
                  />
                </TableCell>
              ),
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );

  const layout = resolveColumnCardLayout(
    widget.columns,
    widget.mobileCards === true ? undefined : widget.mobileCards,
  );
  const cards =
    widget.mobileCards === true
      ? resolveColumnCardLayout(widget.columns, {
          primary: widget.columns[0]?.field ?? "id",
        })
      : layout;

  if (!widget.mobileCards || !cards) {
    return table;
  }

  return (
    <>
      <ul
        data-slot="widget-cards"
        className="flex min-w-0 flex-col gap-3 md:hidden"
      >
        {widget.rows.map((row, index) => (
          <li
            key={String(row.id ?? index)}
            data-slot="resource-card"
            className="min-w-0 rounded-xl border p-3"
          >
            <div
              data-slot="resource-card-primary"
              data-field={cards.primary.field}
              className="min-w-0 break-words text-base font-medium"
            >
              <CellValue
                value={row[cards.primary.field]}
                row={row}
                column={cards.primary}
                locale={locale}
              />
            </div>
            {cards.secondary.length > 0 ? (
              <dl className="mt-2 flex min-w-0 flex-col gap-1.5 text-sm">
                {cards.secondary.map((column) => (
                  <div
                    key={column.field}
                    className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"
                  >
                    <dt className="text-xs text-muted-foreground">
                      {resolveLocalized(column.label, locale, column.field)}
                    </dt>
                    <dd className="min-w-0 break-words text-right">
                      <CellValue
                        value={row[column.field]}
                        row={row}
                        column={column}
                        locale={locale}
                      />
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </li>
        ))}
      </ul>
      <div className="hidden md:block">{table}</div>
    </>
  );
}

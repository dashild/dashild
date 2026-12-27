"use client";

import type { ReactNode } from "react";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  translate,
  type ChartData,
  type ChartType,
  type Locale,
} from "@dashild/core";

import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table.js";
import { resolveChartData } from "../widgets.js";

const COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

const TOOLTIP_STYLE = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: "8px",
  color: "var(--popover-foreground)",
  fontSize: "12px",
};

const AXIS_TICK = { fill: "var(--muted-foreground)", fontSize: 12 };

export function WidgetChart({
  data,
  type,
  locale,
  title,
}: {
  data: ChartData;
  type: ChartType;
  locale?: Locale;
  /** Widget title used to disambiguate the accessible summary and data table. */
  title?: string;
}) {
  if (data.labels.length === 0 || data.datasets.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {translate(locale, "widget.empty")}
      </p>
    );
  }

  const resolved = resolveChartData(data, locale);
  const { labels } = resolved;
  const datasets =
    type === "pie" || type === "doughnut"
      ? resolved.datasets.slice(0, 1)
      : resolved.datasets;
  const seriesText =
    datasets.length === 1
      ? translate(locale, "widget.chartSeriesOne")
      : translate(locale, "widget.chartSeriesMany", {
          count: datasets.length,
        });
  const pointsText =
    labels.length === 1
      ? translate(locale, "widget.chartPointOne")
      : translate(locale, "widget.chartPointMany", { count: labels.length });
  const summary = translate(
    locale,
    title ? "widget.chartSummaryTitled" : "widget.chartSummary",
    {
      ...(title ? { title } : {}),
      series: seriesText,
      points: pointsText,
    },
  );
  const dataLabel = title
    ? translate(locale, "widget.chartDataTitle", { title })
    : translate(locale, "widget.chartData");

  let chart: ReactNode;

  if (type === "pie" || type === "doughnut") {
    const dataset = datasets[0];
    const slices = labels.map((label, index) => ({
      name: label,
      value: dataset?.data[index] ?? 0,
    }));

    chart = (
      <ResponsiveContainer width="100%" height={280}>
        <PieChart accessibilityLayer={false}>
          <Pie
            data={slices}
            dataKey="value"
            nameKey="name"
            innerRadius={type === "doughnut" ? 64 : 0}
            outerRadius={96}
            paddingAngle={2}
          >
            {slices.map((slice, index) => (
              <Cell
                key={slice.name}
                fill={
                  dataset?.color
                    ? dataset.color
                    : COLORS[index % COLORS.length]
                }
              />
            ))}
          </Pie>
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    );
  } else {
    const rows = labels.map((label, index) => {
      const row: Record<string, string | number> = { label };
      datasets.forEach((dataset, datasetIndex) => {
        row[`series-${datasetIndex}`] = dataset.data[index] ?? 0;
      });
      return row;
    });

    if (type === "bar") {
      chart = (
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={rows} accessibilityLayer={false}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={32} />
            <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "var(--muted)" }} />
            {datasets.length > 1 ? <Legend /> : null}
            {datasets.map((dataset, index) => (
              <Bar
                key={`${dataset.label}-${index}`}
                dataKey={`series-${index}`}
                name={dataset.label}
                fill={dataset.color ?? COLORS[index % COLORS.length]}
                radius={[4, 4, 0, 0]}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      );
    } else if (type === "area") {
      chart = (
        <ResponsiveContainer width="100%" height={280}>
          <AreaChart data={rows} accessibilityLayer={false}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={32} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            {datasets.length > 1 ? <Legend /> : null}
            {datasets.map((dataset, index) => {
              const color = dataset.color ?? COLORS[index % COLORS.length];
              return (
                <Area
                  key={`${dataset.label}-${index}`}
                  type="monotone"
                  dataKey={`series-${index}`}
                  name={dataset.label}
                  stroke={color}
                  fill={color}
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              );
            })}
          </AreaChart>
        </ResponsiveContainer>
      );
    } else {
      chart = (
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={rows} accessibilityLayer={false}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={32} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            {datasets.length > 1 ? <Legend /> : null}
            {datasets.map((dataset, index) => (
              <Line
                key={`${dataset.label}-${index}`}
                type="monotone"
                dataKey={`series-${index}`}
                name={dataset.label}
                stroke={dataset.color ?? COLORS[index % COLORS.length]}
                strokeWidth={2}
                dot={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      );
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div role="img" aria-label={summary}>
        {chart}
      </div>
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer select-none">
          {translate(locale, "widget.chartData")}
        </summary>
        <div className="mt-2 overflow-x-auto">
          <Table>
            <TableCaption className="sr-only">{dataLabel}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">
                  {translate(locale, "widget.chartCategory")}
                </TableHead>
                {datasets.map((dataset, index) => (
                  <TableHead key={`${dataset.label}-${index}`} scope="col">
                    {dataset.label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {labels.map((label, rowIndex) => (
                <TableRow key={`${label}-${rowIndex}`}>
                  <TableHead scope="row" className="h-auto font-normal">
                    {label}
                  </TableHead>
                  {datasets.map((dataset, datasetIndex) => (
                    <TableCell
                      key={`${dataset.label}-${datasetIndex}`}
                      className="tabular-nums"
                    >
                      {dataset.data[rowIndex] ?? 0}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </details>
    </div>
  );
}

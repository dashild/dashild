"use client";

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

import { translate, type ChartData, type ChartType, type Locale } from "@dashild/core";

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
}: {
  data: ChartData;
  type: ChartType;
  locale?: Locale;
}) {
  if (data.labels.length === 0 || data.datasets.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {translate(locale, "widget.empty")}
      </p>
    );
  }

  if (type === "pie" || type === "doughnut") {
    const dataset = data.datasets[0];
    const slices = data.labels.map((label, index) => ({
      name: label,
      value: dataset?.data[index] ?? 0,
    }));

    return (
      <ResponsiveContainer width="100%" height={280}>
        <PieChart>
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
  }

  const rows = data.labels.map((label, index) => {
    const row: Record<string, string | number> = { label };
    for (const dataset of data.datasets) {
      row[dataset.label] = dataset.data[index] ?? 0;
    }
    return row;
  });

  if (type === "bar") {
    return (
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={rows}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={32} />
          <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "var(--muted)" }} />
          {data.datasets.length > 1 ? <Legend /> : null}
          {data.datasets.map((dataset, index) => (
            <Bar
              key={dataset.label}
              dataKey={dataset.label}
              fill={dataset.color ?? COLORS[index % COLORS.length]}
              radius={[4, 4, 0, 0]}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    );
  }

  if (type === "area") {
    return (
      <ResponsiveContainer width="100%" height={280}>
        <AreaChart data={rows}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={32} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          {data.datasets.length > 1 ? <Legend /> : null}
          {data.datasets.map((dataset, index) => {
            const color = dataset.color ?? COLORS[index % COLORS.length];
            return (
              <Area
                key={dataset.label}
                type="monotone"
                dataKey={dataset.label}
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
  }

  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={rows}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
        <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={32} />
        <Tooltip contentStyle={TOOLTIP_STYLE} />
        {data.datasets.length > 1 ? <Legend /> : null}
        {data.datasets.map((dataset, index) => (
          <Line
            key={dataset.label}
            type="monotone"
            dataKey={dataset.label}
            stroke={dataset.color ?? COLORS[index % COLORS.length]}
            strokeWidth={2}
            dot={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

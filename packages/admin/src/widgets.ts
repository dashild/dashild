import {
  resolveLocalized,
  translate,
  type ChartData,
  type ChartType,
  type ColumnDefinition,
  type Locale,
  type MobileCardLayout,
  type StatWidgetItem,
  type WidgetPreferences,
  type WidgetWidth,
} from "@dashild/core";

/**
 * A widget after its server data has been loaded.
 *
 * This is the only shape the dashboard component sees: definitions carry
 * `data()` closures, loaded widgets carry plain, serializable values.
 */
interface DashboardWidgetBase {
  id: string;
  title?: string;
  description?: string;
  width: WidgetWidth;
  sort: number;
  refreshSeconds?: number;
}

export interface DashboardStatsWidget extends DashboardWidgetBase {
  type: "stats";
  items: StatWidgetItem[];
}

export interface DashboardChartWidget extends DashboardWidgetBase {
  type: "chart";
  chart: ChartType;
  data: ChartData;
}

export interface DashboardTableWidget extends DashboardWidgetBase {
  type: "table";
  columns: ColumnDefinition[];
  rows: Record<string, unknown>[];
  empty?: string;
  mobileCards?: MobileCardLayout | boolean;
}

export interface DashboardCustomWidget extends DashboardWidgetBase {
  type: "custom";
  /** Server-rendered content (when the definition provided `render`). */
  content?: unknown;
  /** Registered client component name (when the definition provided `component`). */
  component?: string;
  /** Serializable props loaded on the server. */
  data?: Record<string, unknown>;
}

export interface DashboardWidgetError extends DashboardWidgetBase {
  type: "error";
  message?: string;
}

export type DashboardWidget =
  | DashboardStatsWidget
  | DashboardChartWidget
  | DashboardTableWidget
  | DashboardCustomWidget
  | DashboardWidgetError;

/** Chart data with dataset labels resolved for the active UI language. */
export interface ResolvedChartData {
  labels: string[];
  datasets: Array<{ label: string; data: number[]; color?: string }>;
}

/** Resolves localized dataset labels before the client chart renders them. */
export function resolveChartData(
  data: ChartData,
  locale?: Locale,
): ResolvedChartData {
  return {
    labels: data.labels,
    datasets: data.datasets.map((dataset, index) => ({
      ...dataset,
      label: resolveLocalized(
        dataset.label,
        locale,
        translate(locale, "widget.series", { number: index + 1 }),
      ),
    })),
  };
}

/** Applies persisted per-user order, width and visibility to loaded widgets. */
export function applyWidgetPreferences(
  widgets: DashboardWidget[],
  preferences: WidgetPreferences | null | undefined,
): DashboardWidget[] {
  if (!preferences) return widgets;
  const hidden = new Set(preferences.hidden ?? []);
  const widths = preferences.widths ?? {};
  const widthValues = new Set<WidgetWidth>(["full", "half", "third", "two-thirds"]);
  const prepared = widgets
    .filter((widget) => !hidden.has(widget.id))
    .map((widget) => {
      const width = widths[widget.id];
      return width && widthValues.has(width) ? { ...widget, width } : widget;
    });
  const order = preferences.order ?? [];
  if (order.length === 0) return prepared;
  const positions = new Map(order.map((id, index) => [id, index]));
  return [...prepared].sort((left, right) => {
    const leftOrder = positions.get(left.id);
    const rightOrder = positions.get(right.id);
    if (leftOrder !== undefined && rightOrder !== undefined) {
      return leftOrder - rightOrder;
    }
    if (leftOrder !== undefined) return -1;
    if (rightOrder !== undefined) return 1;
    return left.sort - right.sort;
  });
}

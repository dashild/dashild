import type {
  ChartData,
  ChartType,
  ColumnDefinition,
  StatWidgetItem,
  WidgetWidth,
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
}

export interface DashboardWidgetError extends DashboardWidgetBase {
  type: "error";
  message?: string;
}

export type DashboardWidget =
  | DashboardStatsWidget
  | DashboardChartWidget
  | DashboardTableWidget
  | DashboardWidgetError;

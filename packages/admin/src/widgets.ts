import type {
  ChartData,
  ChartType,
  ColumnDefinition,
  MobileCardLayout,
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

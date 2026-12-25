import type {
  ColumnDefinition,
  CurrentUser,
  Locale,
  LocalizedText,
  MobileCardLayout,
} from "./index.js";

/** How many grid columns a widget occupies on the dashboard. */
export type WidgetWidth = "full" | "half" | "third" | "two-thirds";

/** Accent used by a stat value and its description icon. */
export type WidgetColor =
  | "default"
  | "info"
  | "success"
  | "warning"
  | "danger";

/** Chart rendered by a chart widget. */
export type ChartType = "line" | "area" | "bar" | "pie" | "doughnut";

/**
 * Server-side context passed to a widget's `data()`.
 *
 * `db` is Prisma extended with the current user's policy scope, exactly like an
 * action handler's `context.db`. It is typed as `unknown` because core does not
 * depend on a generated Prisma client; cast it to the delegates the widget uses.
 *
 * `user` is the generic `CurrentUser` so widget definitions do not become
 * invariant over the app's user type. Apps that need custom fields can cast it
 * or query the database.
 */
export interface WidgetContext {
  user: CurrentUser;
  db: unknown;
  locale: Locale;
  /** Regional locale for Intl formatting (numbers, dates, currencies). */
  formatLocale: string;
  /** Normalized dashboard-wide filter values (declared in panel.dashboardFilters). */
  filters: Record<string, string>;
  /** Stable timestamp for ranges such as “the last 30 days”. */
  now: Date;
}

export interface WidgetPreferences {
  /** Stable widget ids in display order. */
  order?: string[];
  /** Per-widget width overrides. */
  widths?: Partial<Record<string, WidgetWidth>>;
  /** Stable widget ids hidden for this user. */
  hidden?: string[];
}

export interface StatWidgetItem {
  label: LocalizedText;
  value: string | number;
  description?: LocalizedText;
  /** Icon name registered by the app, resolved by the admin shell. */
  descriptionIcon?: string;
  color?: WidgetColor;
  /** Small historical line under the value. */
  chart?: number[];
  /** Makes the whole stat card a link. */
  href?: string;
}

export interface ChartDataset {
  label: string;
  data: number[];
  /** Any CSS color. Defaults to the theme's chart palette. */
  color?: string;
}

export interface ChartData {
  labels: string[];
  datasets: ChartDataset[];
}

export interface WidgetBase {
  /** Stable id used by widget preferences; defaults to the panel position. */
  id?: string;
  title?: LocalizedText;
  description?: LocalizedText;
  /** Client-side refresh interval in seconds; omitted means no polling. */
  refreshSeconds?: number;
  /** Defaults to `full` for stats/table and `half` for charts. */
  width?: WidgetWidth;
  /** Lower numbers render first. Defaults to `0`. */
  sort?: number;
  /** Hide the widget for some users. Runs before `data()`. */
  canView?: (context: {
    user: CurrentUser;
    locale: Locale;
  }) => boolean | Promise<boolean>;
}

export interface StatsWidgetDefinition extends WidgetBase {
  type: "stats";
  data: (context: WidgetContext) => StatWidgetItem[] | Promise<StatWidgetItem[]>;
}

export interface ChartWidgetDefinition extends WidgetBase {
  type: "chart";
  chart: ChartType;
  data: (context: WidgetContext) => ChartData | Promise<ChartData>;
}

export interface TableWidgetDefinition extends WidgetBase {
  type: "table";
  /** Same column format as a resource table. `display` flattens a relation. */
  columns: ColumnDefinition[];
  data: (
    context: WidgetContext,
  ) => Record<string, unknown>[] | Promise<Record<string, unknown>[]>;
  /** Shown when the widget returns no rows. */
  empty?: LocalizedText;
  /** Render cards below `md`, reusing the resource mobile card layout. */
  mobileCards?: MobileCardLayout | boolean;
}

/**
 * App-specific dashboard widget.
 *
 * `render` is server-only: it receives the scoped `db`, user, locale and `now`
 * and returns Server Components. `component` + `data` is the client escape
 * hatch: `data` loads serializable props on the server and `component` names a
 * renderer registered with `registerWidget`.
 */
export interface CustomWidgetDefinition extends WidgetBase {
  type: "custom";
  render?: (context: WidgetContext) => unknown | Promise<unknown>;
  component?: string;
  data?: (
    context: WidgetContext,
  ) => Record<string, unknown> | Promise<Record<string, unknown>>;
}

export type WidgetDefinition =
  | StatsWidgetDefinition
  | ChartWidgetDefinition
  | TableWidgetDefinition
  | CustomWidgetDefinition;

/**
 * Declares a dashboard widget. Identity function: only types at runtime.
 *
 * The returned object carries a `data()` function, so it is server-only. The
 * admin page loads it with the scoped Prisma client and sends only the rendered
 * data to the dashboard.
 */
export function defineWidget(definition: WidgetDefinition): WidgetDefinition {
  return definition;
}

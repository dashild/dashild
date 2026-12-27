import type {
  ColumnDefinition,
  CurrentUser,
  Locale,
  LocalizedText,
  MobileCardLayout,
  WidgetPreferencesAdapter,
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

/** Result returned by a widget-preferences save action. */
export interface WidgetPreferencesSaveResult {
  ok: boolean;
  message?: string;
}

const WIDGET_WIDTHS: readonly WidgetWidth[] = [
  "full",
  "half",
  "third",
  "two-thirds",
];

const MAX_WIDGET_PREFERENCES = 200;
const MAX_WIDGET_ID_LENGTH = 200;

function stringIdList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return [
    ...new Set(
      value
        .filter(
          (entry): entry is string =>
            typeof entry === "string" &&
            entry.trim() !== "" &&
            entry.length <= MAX_WIDGET_ID_LENGTH,
        )
        .slice(0, MAX_WIDGET_PREFERENCES),
    ),
  ];
}

/**
 * Sanitizes persisted or submitted widget preferences. Invalid entries are
 * dropped instead of being handed to `applyWidgetPreferences` unchecked.
 */
export function normalizeWidgetPreferences(
  value: unknown,
): WidgetPreferences | null {
  let input = value;
  if (typeof input === "string") {
    try {
      input = JSON.parse(input) as unknown;
    } catch {
      return null;
    }
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const record = input as Record<string, unknown>;
  const result: WidgetPreferences = {};
  const order = stringIdList(record.order);
  const hidden = stringIdList(record.hidden);
  if (order && order.length > 0) result.order = order;
  if (hidden && hidden.length > 0) result.hidden = hidden;
  if (
    record.widths &&
    typeof record.widths === "object" &&
    !Array.isArray(record.widths)
  ) {
    const widths: Partial<Record<string, WidgetWidth>> = {};
    for (const [id, width] of Object.entries(
      record.widths as Record<string, unknown>,
    ).slice(0, MAX_WIDGET_PREFERENCES)) {
      if (
        typeof id === "string" &&
        id.trim() !== "" &&
        id.length <= MAX_WIDGET_ID_LENGTH &&
        typeof width === "string" &&
        (WIDGET_WIDTHS as readonly string[]).includes(width)
      ) {
        widths[id] = width as WidgetWidth;
      }
    }
    if (Object.keys(widths).length > 0) result.widths = widths;
  }
  return Object.keys(result).length > 0 ? result : null;
}

export interface JsonFieldWidgetPreferencesOptions<
  TUser extends CurrentUser = CurrentUser,
> {
  /** Prisma model name (for example `"User"`). */
  model: string;
  /** JSON field storing the `WidgetPreferences` object. */
  field: string;
  /** Field matched to `user.id`; defaults to `"id"`. */
  userField?: string;
}

/**
 * Safe per-user widget preferences descriptor for a JSON field.
 *
 * The Dashild runtime executes the read/write against its base Prisma client
 * with `where: { [userField]: user.id }` forced on every query. Adapters never
 * receive an unconstrained Prisma client, so any panel role can persist its own
 * preferences without broadening resource policies.
 */
export function jsonFieldWidgetPreferences<
  TUser extends CurrentUser = CurrentUser,
>(
  options: JsonFieldWidgetPreferencesOptions<TUser>,
): WidgetPreferencesAdapter<TUser> {
  if (!options.model?.trim() || !options.field?.trim()) {
    throw new Error("jsonFieldWidgetPreferences needs model and field.");
  }
  const userField = options.userField?.trim() || "id";
  const fail = async (): Promise<never> => {
    throw new Error(
      "jsonFieldWidgetPreferences must be executed by the Dashild runtime.",
    );
  };
  return {
    load: fail,
    save: fail,
    jsonField: {
      model: options.model.trim(),
      field: options.field.trim(),
      userField,
    },
  };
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
  label: LocalizedText;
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

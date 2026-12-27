/**
 * @dashild/core — public declarations.
 *
 * Everything in this file is a DATA DOCUMENT: it is imported on the server
 * (validation, whitelist, query building) and its result is passed to the
 * client as a serializable prop. That is why nothing here may contain closures.
 * The one exception is a widget definition's `data()` function, which lives in
 * `widgets.ts` and is imported on the server only.
 *
 * Types are intentionally minimal: the spike (blocks 2 and 3) closes them.
 */

import type { Locale, LocalizedText } from "./messages.js";

import type { FieldFormat, FieldType } from "./mapping.js";

import type {
  WidgetDefinition,
  WidgetPreferences,
} from "./widgets.js";
import type { PageDefinition } from "./pages.js";

export interface NavigationDefinition {
  label: LocalizedText;
  /** Segmento de URL del recurso. `make:resource` lo deriva del modelo. */
  slug: string;
  /**
   * Icon name. The shell resolves a base list (`users`, `building`,
   * `file-text`, `settings`, `database`, `folder`, `chart`, `package`,
   * `shopping-cart`, `tag`, `calendar`, `mail`, `briefcase`, `credit-card`,
   * `truck`, `layers`) and the app can add its own in
   * `src/dashild/icons.ts`. An unknown name falls back to the generic icon
   * en desarrollo.
   */
  icon?: string;
  group?: LocalizedText;
  /** Order inside its sidebar group; lower first, defaults to 0. */
  order?: number;
}

export interface PanelHomeResources {
  /** Section heading; defaults to the translated "Resources". */
  title?: LocalizedText;
  /** Show the Prisma model under each resource card (defaults to true). */
  showModel?: boolean;
}

export interface PanelHomeDefinition {
  /** Dashboard heading; defaults to the translated "Dashboard". */
  title?: LocalizedText;
  /** Custom subtitle, or `false` to hide it. */
  subtitle?: LocalizedText | false;
  /** Resource cards on the dashboard. `false` hides the section. */
  resources?: boolean | PanelHomeResources;
}

export interface PanelDashboardNavigation {
  /** Set false to hide the Dashboard entry from the sidebar. */
  show?: boolean;
  label?: LocalizedText;
  icon?: string;
  /** Sidebar group label; defaults to the translated "Panel". */
  group?: LocalizedText;
  /** Order inside its group; lower first, defaults to 0. */
  order?: number;
}

export interface PanelNavigationDefinition {
  dashboard?: PanelDashboardNavigation;
  /** Preferred sidebar group order; unlisted groups follow in encounter order. */
  groups?: LocalizedText[];
}

export interface PolicyReference {
  /**
   * Intent declaration. The resource must have a matching policy in
   * `policies.ts`; without it, the runtime fails closed.
   */
  scope: string;
}

export interface ValidationRules {
  required?: boolean;
  min?: number;
  max?: number;
  /** Pattern as a string: the resource is data and cannot hold a RegExp. */
  pattern?: string;
}

export interface ColumnDefinition {
  field: string;
  label?: LocalizedText;
  sortable?: boolean;
  format?: FieldFormat;
  /** Nombre registrado con `registerCell`. */
  cell?: string;
  /** When `field` is a relation, the related model field to display. */
  display?: string;
  /** Mapa valor -> tono, para celdas de tipo badge. */
  tone?: Record<string, string>;
  /** Display labels for badge/enum values, optionally localized by panel locale. */
  labels?: Record<string, LocalizedText>;
  /** ISO 4217 code for `format: "currency"` (defaults to USD). */
  currency?: string;
  /** Treat the stored value as minor units (default scale 2, e.g. cents). */
  minorUnits?: boolean;
  /** Explicit decimal scale for minor-unit values; defaults to 2 with minorUnits. */
  scale?: number;
}

export type DateFilterPreset =
  | "today"
  | "yesterday"
  | "tomorrow"
  | "week"
  | "month"
  | "year"
  | "last7"
  | "last30"
  | "last90";

export interface FilterDefinition {
  field: string;
  type:
    | "boolean"
    | "enum"
    | "relation"
    | "text"
    | "number"
    | "date"
    | "dateRange";
  label?: LocalizedText;
  /** Localized labels for enum values in this filter. */
  optionLabels?: Record<string, LocalizedText>;
  /** Campo del modelo relacionado que se usa como etiqueta legible. */
  display?: string;
  /** Relative date presets offered for `date` filters. */
  presets?: DateFilterPreset[];
}

export interface FieldDefinition {
  field: string;
  type: FieldType;
  label?: LocalizedText;
  /** Localized labels for enum/select values (stored value stays raw). */
  optionLabels?: Record<string, LocalizedText>;
  /** Presentation hint and currency metadata for numeric/currency controls. */
  format?: FieldFormat;
  currency?: string;
  /** Treat the stored value as minor units (e.g. cents) in the form control. */
  minorUnits?: boolean;
  /** Explicit decimal scale for minor-unit values; defaults to 2 with minorUnits. */
  scale?: number;
  /** Alias for `rules.required`, useful in action/simple form declarations. */
  required?: boolean;
  /** Render a nullable boolean as three states: null (inherit/unset), true and false. */
  tristate?: boolean;
  /** Optional labels for tristate boolean controls. */
  trueLabel?: LocalizedText;
  falseLabel?: LocalizedText;
  nullLabel?: LocalizedText;
  /** Nombre registrado con `registerField`; sustituye al control por defecto. */
  component?: string;
  /** Relación o2m/m2m: el formulario envía una lista de ids. */
  multiple?: boolean;
  /** Prisma relation name when `type` is "relation". */
  relation?: string;
  display?: string;
  default?: unknown;
  rules?: ValidationRules;
  /** Static options for simple select controls (action/page forms). */
  options?: Array<string | { value: string; label?: LocalizedText }>;
  /** Restrict a common field (locale/timezone/country/phone/currency) to these values. */
  only?: string[];
  /** Exclude values from a common field catalog. */
  exclude?: string[];
  /** Default country (ISO alpha-2) for phone fields without an international prefix. */
  defaultCountry?: string;
  /** Color: accept `#RRGGBBAA` in addition to `#RRGGBB`. */
  allowAlpha?: boolean;
  /** Color: quick-pick swatches (`#RRGGBB` or labeled entries). */
  presets?: Array<string | { value: string; label?: string }>;
  /** URL: accept same-origin paths starting with a single `/`. */
  allowRelative?: boolean;
  /** Time: use `HH:mm:ss` instead of `HH:mm`. */
  withSeconds?: boolean;
  /** Time: accept `24:00` / `24:00:00` as end of day. */
  allowEndOfDay?: boolean;
}

export type ActionPlacement = "header" | "row";

export type ActionVariant =
  | "default"
  | "destructive"
  | "outline"
  | "secondary"
  | "ghost";

export interface ActionDefinition {
  /**
   * Handler name in `src/dashild/actions/<model>.ts`. Built-in names
   * (`create`, `view`, `edit`, `delete`, `save`, `cancel`) are resolved by
   * the shell, not by a handler.
   */
  name: string;
  label?: LocalizedText;
  /** Nombre de icono del mapa compartido. */
  icon?: string;
  /** Table: header or row menu. Defaults to row. */
  placement?: ActionPlacement;
  /** Ask for confirmation; a string is the dialog text. */
  confirm?: boolean | LocalizedText;
  variant?: ActionVariant;
  /** Permiso que exige; se resuelve en policies.ts (Bloque 4). */
  requires?: string;
  /** Link action: it does not need a handler. Supports `{id}`. */
  href?: string;
  /** Datos extra que recibe el handler. */
  data?: Record<string, unknown>;
  /** Render a dialog form and pass the collected values as `values`. */
  form?: FieldDefinition[];
}

export interface MobileCardLayout {
  /** Column rendered as the card heading. */
  primary: string;
  /** Columns rendered as labeled lines under the heading. */
  secondary?: string[];
  /** Set false (or layout "table") to keep the table at every width. */
  enabled?: boolean;
  layout?: "cards" | "table";
}

export interface TableDefinition {
  searchable?: string[];
  columns: ColumnDefinition[];
  filters?: FilterDefinition[];
  actions?: ActionDefinition[];
  pageSize?: number;
  /**
   * Opt into a native card list below the `md` breakpoint. The table stays on
   * desktop with sorting intact. `mobile` and `card` are accepted aliases.
   */
  mobileCards?: MobileCardLayout | boolean;
  mobile?: MobileCardLayout | boolean;
  card?: MobileCardLayout | boolean;
}

export interface FormDefinition {
  fields: FieldDefinition[];
  actions?: ActionDefinition[];
}

export type RelationEditorOperation =
  | "create"
  | "update"
  | "reorder"
  | "delete"
  | "attach"
  | "detach";

/**
 * Native editor for explicit relation entities (or relations with attributes).
 * `relation` is the parent's list relation field; its target model is the
 * pivot entity unless `pivotModel` says otherwise. `childRelation` is the
 * m2o relation on the pivot pointing to the associated child model.
 */
export interface RelationEditorDefinition {
  relation: string;
  /** Explicit intermediate model; defaults to the parent relation target. */
  pivotModel?: string;
  /** Pivot m2o field pointing to the associated child model. */
  childRelation?: string;
  label?: LocalizedText;
  /** Extra editable fields of the pivot entity (nullable/tristate supported). */
  fields?: FieldDefinition[];
  /** Scalar field storing manual order. */
  orderBy?: string;
  /** Scalar fields used by the editor search box. */
  searchable?: string[];
  /** Page size for the editor rows; defaults to 25, max 100. */
  pageSize?: number;
  /** Policy predicate keys per operation; default `relation.<operation>`. */
  permissions?: Partial<Record<RelationEditorOperation, string>>;
  /** Key in runtime `relationMutations`; omit for the default safe handler. */
  handler?: string;
}

export interface ResourceDefinition {
  model: string;
  /** Native relation editors for explicit intermediate entities. */
  relations?: RelationEditorDefinition[];
  navigation: NavigationDefinition;
  policy?: PolicyReference;
  table: TableDefinition;
  form: FormDefinition;
  actions?: ActionDefinition[];
}

/**
 * Declares a resource. Identity function: no runtime behind it, only types.
 * types. The returned object is serializable and is passed to the client as a prop.
 *
 * It returns `ResourceDefinition` on purpose, not the literal: a `const` generic
 * turns `columns` into a union where `sortable` does not exist on every
 * variant, and the runtime would have to cast on every access.
 */
export function defineResource(definition: ResourceDefinition): ResourceDefinition {
  return definition;
}

export interface CurrentUser {
  id: string;
  email?: string;
  name?: string;
  /** Preferred UI language for this user, when the app resolves one. */
  locale?: Locale;
  /** Active organization, when the adapter resolves it directly. */
  organizationId?: string | null;
  /** Roles for `hasRole` and policy predicates. */
  roles?: string[];
}

/** Nombre de una paleta de Tailwind que el panel puede usar como primario. */
export type PanelColor =
  | "amber"
  | "blue"
  | "cyan"
  | "emerald"
  | "fuchsia"
  | "gray"
  | "green"
  | "indigo"
  | "lime"
  | "neutral"
  | "orange"
  | "pink"
  | "red"
  | "rose"
  | "sky"
  | "slate"
  | "stone"
  | "teal"
  | "violet"
  | "yellow"
  | "zinc";

export interface PanelBrand {
  name?: string;
  /** Ruta o URL del logo. Si falta, se usa la inicial del nombre. */
  logo?: string;
}

export interface PanelTheme {
  /** Initial mode. The user can switch it when `toggle` is true. */
  defaultMode?: "light" | "dark" | "system";
  /** Show the theme menu (system, light, dark) in the header. */
  toggle?: boolean;
  /** Paleta primaria de shadcn. */
  primary?: PanelColor;
}

export interface PanelSidebar {
  /** `icon` colapsa a iconos; `offcanvas` se oculta; `none` queda fijo. */
  collapsible?: "icon" | "offcanvas" | "none";
}

export interface PanelAuth<TUser extends CurrentUser = CurrentUser> {
  getCurrentUser: () => Promise<TUser | null>;
  /** Server action to sign out. If missing, the menu is not shown. */
  signOut?: () => Promise<void>;
}

export interface DashboardFilterDefinition {
  field: string;
  type: "dateRange" | "text" | "select" | "boolean";
  label?: LocalizedText;
  /** Static options for select filters. */
  options?: Array<string | { value: string; label?: LocalizedText }>;
  defaultValue?: string;
}

export interface PanelHeaderContext<
  TUser extends CurrentUser = CurrentUser,
> {
  user: TUser;
  locale: Locale;
  formatLocale: string;
  db: unknown;
}

export interface WidgetPreferencesContext<
  TUser extends CurrentUser = CurrentUser,
> {
  user: TUser;
  /** Policy-scoped runtime client. */
  db: unknown;
}

export interface WidgetPreferencesJsonFieldStore {
  model: string;
  field: string;
  /** Field matched to `user.id`; defaults to `"id"`. */
  userField: string;
}

export interface WidgetPreferencesAdapter<
  TUser extends CurrentUser = CurrentUser,
> {
  load: (
    context: WidgetPreferencesContext<TUser>,
  ) => WidgetPreferences | null | Promise<WidgetPreferences | null>;
  save?: (
    context: WidgetPreferencesContext<TUser> & {
      preferences: WidgetPreferences;
    },
  ) => void | Promise<void>;
  /**
   * Internal descriptor set by `jsonFieldWidgetPreferences`. The runtime
   * executes the user-scoped query itself; adapters do not receive a base
   * Prisma client.
   */
  jsonField?: WidgetPreferencesJsonFieldStore;
}

export interface PanelDefinition<TUser extends CurrentUser = CurrentUser> {
  title: LocalizedText;
  /** UI language for built-in labels and validation messages. Defaults to `en`. */
  locale?: Locale;
  /** Regional BCP 47 locale for numbers, dates and currencies; defaults from `locale`. */
  formatLocale?: string;
  /** Prefijo de URL del panel, sin barra final. Ej: "/admin". */
  path: string;
  /** IANA timezone used by date filters (defaults to UTC). */
  timezone?: string;
  /**
   * Domain the panel belongs to. Next routes by host, so Dashild uses it to
   * generate absolute URLs and for documentation.
   */
  domain?: string;
  brand?: PanelBrand;
  theme?: PanelTheme;
  sidebar?: PanelSidebar;
  /** Dashboard home customization (heading, subtitle, resource cards). */
  home?: PanelHomeDefinition;
  /** Sidebar customization (dashboard entry and group order). */
  navigation?: PanelNavigationDefinition;
  /** Dashboard-wide filters shared with widgets through WidgetContext.filters. */
  dashboardFilters?: DashboardFilterDefinition[];
  /** Optional per-user widget order/width/visibility persistence adapter. */
  widgetPreferences?: WidgetPreferencesAdapter<TUser>;
  /** Optional server-rendered header slot (for example a notification bell). */
  headerSlot?: (context: PanelHeaderContext<TUser>) => unknown | Promise<unknown>;
  /** Maximum content width, like Filament. */
  maxContentWidth?: "sm" | "md" | "lg" | "xl" | "full";
  resources: ResourceDefinition[];
  /**
   * Dashboard widgets. Unlike resources, a widget carries a server-only
   * `data()` function, so `panel.ts` is imported on the server only.
   */
  widgets?: WidgetDefinition[];
  /**
   * Custom pages rendered in the panel shell beside resources. Like widgets,
   * a page carries server-only functions (`canView`, `render`).
   */
  pages?: PageDefinition<TUser>[];
  auth: PanelAuth<TUser>;
}

/** Declares the panel. `auth.getCurrentUser` is the only executable part of the config. */
export function definePanel<TUser extends CurrentUser>(
  definition: PanelDefinition<TUser>,
): PanelDefinition<TUser> {
  return definition;
}

export interface PolicyContext<TUser extends CurrentUser = CurrentUser> {
  user: TUser;
  organizationId: string | null;
  roles: string[];
}

/** True when the context carries at least one of the given roles. */
export function hasRole(
  ctx: Pick<PolicyContext, "roles">,
  ...roles: string[]
): boolean {
  return roles.some((role) => ctx.roles.includes(role));
}

export type PolicyPredicate<TUser extends CurrentUser = CurrentUser> = (
  ctx: PolicyContext<TUser>,
  values?: Record<string, unknown>,
  record?: Record<string, unknown>,
) => boolean | Promise<boolean>;

export type PolicyRecordOperation = "view" | "update" | "delete";

export interface PolicyAuthorizationRequest<TUser extends CurrentUser = CurrentUser> {
  user: TUser;
  organizationId: string | null;
  roles: string[];
  /** Prisma model name of the resource. */
  resource: string;
  operation: string;
  values?: Record<string, unknown>;
  record?: Record<string, unknown>;
}

export interface ResourcePolicy<TUser extends CurrentUser = CurrentUser> {
  /**
   * Prisma `where` fragment applied to every read and write. Returning `null`
   * denies the whole resource. May be async for external authorization sources.
   */
  scope?: (
    ctx: PolicyContext<TUser>,
  ) =>
    | Record<string, unknown>
    | null
    | Promise<Record<string, unknown> | null>;
  can?: Record<string, PolicyPredicate<TUser>>;
  /** Optional per-record predicates evaluated after the row is loaded. */
  canRecord?: Partial<
    Record<
      PolicyRecordOperation,
      (
        ctx: PolicyContext<TUser>,
        record: Record<string, unknown>,
      ) => boolean | Promise<boolean>
    >
  >;
}

export interface PoliciesDefinition<TUser extends CurrentUser = CurrentUser> {
  organizationOf?: (user: TUser) => Promise<string | null>;
  rolesOf?: (user: TUser) => Promise<string[]>;
  /** Optional global authorization adapter evaluated for every operation. */
  authorize?: (
    request: PolicyAuthorizationRequest<TUser>,
  ) => boolean | Promise<boolean>;
  resources: Record<string, ResourcePolicy<TUser>>;
}

/** Declares server policies. This module is never imported on the client. */
export function definePolicies<TUser extends CurrentUser = CurrentUser>(
  definition: PoliciesDefinition<TUser>,
): PoliciesDefinition<TUser> {
  return definition;
}

/**
 * TODO(spike bloque 3): tipar contra `React.ComponentType`.
 * core cannot depend on @types/react because the server imports it too.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ComponentRenderer = (props: any) => unknown;

const cells = new Map<string, ComponentRenderer>();
const fields = new Map<string, ComponentRenderer>();
const widgets = new Map<string, ComponentRenderer>();

/** Registra una celda de tabla propia. Usar desde `registry.tsx`. */
export function registerCell(name: string, renderer: ComponentRenderer): void {
  cells.set(name, renderer);
}

/** Registra un campo de formulario propio. Usar desde `registry.tsx`. */
export function registerField(name: string, renderer: ComponentRenderer): void {
  fields.set(name, renderer);
}

/** Registra un widget de dashboard propio para `type: "custom"`. */
export function registerWidget(name: string, renderer: ComponentRenderer): void {
  widgets.set(name, renderer);
}

export function getRegisteredCell(
  name: string,
): ComponentRenderer | undefined {
  return cells.get(name);
}

export function getRegisteredField(
  name: string,
): ComponentRenderer | undefined {
  return fields.get(name);
}

export function getRegisteredWidget(
  name: string,
): ComponentRenderer | undefined {
  return widgets.get(name);
}

export function registeredCells(): Record<string, ComponentRenderer> {
  return Object.fromEntries(cells);
}

export function registeredFields(): Record<string, ComponentRenderer> {
  return Object.fromEntries(fields);
}

export function registeredWidgets(): Record<string, ComponentRenderer> {
  return Object.fromEntries(widgets);
}

// ---------------------------------------------------------------------------
// Metadata contract and mapping table
// ---------------------------------------------------------------------------

/**
 * Metadata types and the mapping table are exported here so generator,
 * runtime and CLI share a single definition. See `metadata.ts` and
 * `mapping.ts`.
 */
export * from "./messages.js";
export * from "./metadata.js";
export * from "./mapping.js";
export * from "./actions.js";

export { stripeDashboardUrl, type StripeObject } from "./stripe-url.js";

export * from "./widgets.js";
export * from "./common-fields.js";
export * from "./field-values.js";
export * from "./pages.js";

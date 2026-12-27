/**
 * @dashild/core/server — runtime de lectura y escritura.
 *
 * Everything here is a pure function over data: it receives the resource (data
 * metadata and input values, and returns a
 * query, a DTO or data ready for Prisma. It imports no Prisma or React, so it
 * so it can be tested without a database or a browser.
 *
 * The rule governing this file: **the client does not build `where` or
 * `orderBy`**. It only sends names and values the resource already declared;
 * everything else is discarded.
 */

import { z } from "zod";

import {
  findAction,
  type ActionHandler,
} from "./actions.js";
import {
  commonFieldOptions,
  isCommonFieldType,
  normalizeCommonField,
  type CommonFieldType,
} from "./common-fields.js";
import {
  isSpecialFieldType,
  normalizeSpecialField,
  type SpecialFieldType,
} from "./field-values.js";
import {
  mappingContext,
  resolveFieldMapping,
  type MappingContext,
} from "./mapping.js";
import type {
  DashildMetadata,
  FieldMetadata,
  ModelMetadata,
} from "./metadata.js";
import {
  resolveFormatLocale,
  resolveLocalized,
  translate,
  type Locale,
} from "./messages.js";
import {
  normalizeWidgetPreferences,
  type WidgetPreferences,
} from "./widgets.js";
import type {
  ActionDefinition,
  ColumnDefinition,
  CurrentUser,
  FieldDefinition,
  FilterDefinition,
  PoliciesDefinition,
  PolicyContext,
  PolicyPredicate,
  RelationEditorDefinition,
  RelationEditorOperation,
  ResourceDefinition,
  WidgetPreferencesAdapter,
} from "./index.js";

const DEFAULT_PER_PAGE = 25;
const MAX_PER_PAGE = 100;

import { parseCsv, toCsv } from "./csv.js";

export type RawListParams = Record<
  string,
  string | string[] | undefined
>;

export interface NormalizedFilter {
  field: string;
  type: FilterDefinition["type"];
  value: string;
  /** Inclusive start/end inputs for `dateRange` filters. */
  from?: string;
  to?: string;
}

export interface DateQueryOptions {
  /** Deterministic clock for relative date presets and day boundaries. */
  now?: Date;
  /** IANA timezone; defaults to UTC. */
  timezone?: string;
}

export interface NormalizedListParams {
  page: number;
  perPage: number;
  sort: string | null;
  direction: "asc" | "desc";
  search: string | null;
  filters: NormalizedFilter[];
}

export interface ListQuery {
  where: Record<string, unknown>;
  orderBy?: Record<string, unknown>;
  skip: number;
  take: number;
  include?: Record<string, unknown>;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function toPositiveInt(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Normalizes URL parameters against what the resource declares.
 *
 * Nothing undeclared survives: not a sort field, not a filter, not a page
 * size above the maximum.
 */
export function normalizeListParams(
  resource: ResourceDefinition,
  raw: RawListParams,
): NormalizedListParams {
  const page = toPositiveInt(first(raw.page)) ?? 1;

  const requestedPerPage = toPositiveInt(first(raw.perPage));
  const perPage = Math.min(
    Math.max(requestedPerPage ?? resource.table.pageSize ?? DEFAULT_PER_PAGE, 1),
    MAX_PER_PAGE,
  );

  const requestedSort = first(raw.sort);
  const sortColumn = requestedSort
    ? resource.table.columns.find(
        (column) => column.field === requestedSort && column.sortable,
      )
    : undefined;

  const direction: "asc" | "desc" =
    first(raw.dir) === "asc" ? "asc" : "desc";

  const search = first(raw.q)?.trim() || null;

  const filters: NormalizedFilter[] = [];
  for (const filter of resource.table.filters ?? []) {
    if (filter.type === "dateRange") {
      let from = first(raw[`${filter.field}From`] ?? raw[`${filter.field}_from`] ?? raw[`${filter.field}.from`])?.trim() ?? "";
      let to = first(raw[`${filter.field}To`] ?? raw[`${filter.field}_to`] ?? raw[`${filter.field}.to`])?.trim() ?? "";
      const packed = first(raw[filter.field])?.trim();
      if (!from && !to && packed) {
        const [left = "", right = ""] = packed.split(/\.\.|,/, 2);
        from = left.trim();
        to = right.trim();
      }
      if (from || to) {
        filters.push({
          field: filter.field,
          type: filter.type,
          value: `${from}..${to}`,
          from,
          to,
        });
      }
      continue;
    }
    const value = first(raw[filter.field])?.trim();
    if (value) {
      filters.push({ field: filter.field, type: filter.type, value });
    }
  }

  return {
    page,
    perPage,
    sort: sortColumn?.field ?? null,
    direction,
    search,
    filters,
  };
}

/**
 * Builds the list query.
 *
 * `include` comes from relation columns, not from the client. `orderBy` can
 * only target a `sortable` column. `where` only contains search on
 * campos `searchable` y filtros declarados.
 */
export function buildListQuery(
  resource: ResourceDefinition,
  model: ModelMetadata,
  params: NormalizedListParams,
  options: DateQueryOptions = {},
): ListQuery {
  const fields = new Map(model.fields.map((field) => [field.name, field]));
  const where: Record<string, unknown> = {};

  if (params.search) {
    const searchable = (resource.table.searchable ?? []).filter((name) => {
      const field = fields.get(name);
      return field?.kind === "scalar" && field.type === "String";
    });

    if (searchable.length > 0) {
      where.OR = searchable.map((name) => ({
        [name]: { contains: params.search, mode: "insensitive" },
      }));
    }
  }

  for (const filter of params.filters) {
    const field = fields.get(filter.field);
    if (!field) continue;

    if (filter.type === "dateRange") {
      const range = dateRangeCondition(
        filter.from,
        filter.to,
        options.timezone,
      );
      if (range) where[filter.field] = range;
      continue;
    }

    if (filter.type === "date" && field.type === "DateTime") {
      const condition = dateFilterCondition(
        filter.value,
        resource.table.filters?.find(
          (entry) => entry.field === filter.field,
        ),
        options,
      );
      if (condition) where[filter.field] = condition;
      continue;
    }

    const value = coerceFilterValue(filter);
    if (value === undefined) continue;

    if (field.kind === "object") {
      // Relation filters receive related ids. To-one matches the relation;
      // to-many requires at least one related row with that id.
      where[filter.field] = field.isList
        ? { some: { id: value } }
        : { id: value };
      continue;
    }

    where[filter.field] = value;
  }

  let orderBy: Record<string, unknown> | undefined;
  if (params.sort) {
    const field = fields.get(params.sort);
    if (field?.kind === "object") {
      const column = resource.table.columns.find(
        (entry) => entry.field === params.sort,
      );
      orderBy = {
        [params.sort]: { [column?.display ?? "id"]: params.direction },
      };
    } else {
      orderBy = { [params.sort]: params.direction };
    }
  }

  const include = buildInclude(resource, fields);

  return {
    where,
    ...(orderBy ? { orderBy } : {}),
    skip: (params.page - 1) * params.perPage,
    take: params.perPage,
    ...(include ? { include } : {}),
  };
}

function coerceFilterValue(filter: NormalizedFilter): unknown {
  switch (filter.type) {
    case "boolean":
      if (filter.value === "true") return true;
      if (filter.value === "false") return false;
      return undefined;
    case "number": {
      const parsed = Number(filter.value);
      return Number.isFinite(parsed) ? parsed : undefined;
    }
    case "date": {
      const parsed = new Date(filter.value);
      return Number.isNaN(parsed.getTime()) ? undefined : parsed;
    }
    default:
      return filter.value;
  }
}

function localParts(date: Date, timezone: string | undefined) {
  if (!timezone) {
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
      hour: date.getHours(),
      minute: date.getMinutes(),
      second: date.getSeconds(),
    };
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

function zonedMidnight(
  year: number,
  month: number,
  day: number,
  timezone: string | undefined,
): Date {
  if (!timezone) return new Date(year, month - 1, day, 0, 0, 0, 0);
  const wallTarget = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  let instant = wallTarget;
  for (let iteration = 0; iteration < 3; iteration += 1) {
    const parts = localParts(new Date(instant), timezone);
    const localWall = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
      0,
    );
    const offset = localWall - Math.floor(instant / 1000) * 1000;
    const next = wallTarget - offset;
    if (next === instant) break;
    instant = next;
  }
  return new Date(instant);
}

function addCalendarDays(
  parts: { year: number; month: number; day: number },
  days: number,
): { year: number; month: number; day: number } {
  const shifted = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day + days),
  );
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

function startOfLocalDay(
  date: Date,
  timezone: string | undefined,
): Date {
  const parts = localParts(date, timezone);
  return zonedMidnight(parts.year, parts.month, parts.day, timezone);
}

function parseDateOnly(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

const PRESET_ALIASES: Record<string, string> = {
  thisweek: "week",
  thismonth: "month",
  thisyear: "year",
};

function resolvePresetRange(
  preset: string,
  options: DateQueryOptions,
): { start: Date; end: Date } | null {
  const key = PRESET_ALIASES[preset.trim().toLowerCase()] ?? preset.trim().toLowerCase();
  const now = options.now ?? new Date();
  const timezone = options.timezone;
  const today = localParts(now, timezone);
  const startToday = zonedMidnight(today.year, today.month, today.day, timezone);
  const dayStart = (offset: number) => {
    const shifted = addCalendarDays(today, offset);
    return zonedMidnight(shifted.year, shifted.month, shifted.day, timezone);
  };
  switch (key) {
    case "today":
      return { start: startToday, end: dayStart(1) };
    case "yesterday":
      return { start: dayStart(-1), end: startToday };
    case "tomorrow":
      return { start: dayStart(1), end: dayStart(2) };
    case "week": {
      const weekday = new Date(
        Date.UTC(today.year, today.month - 1, today.day),
      ).getUTCDay();
      const mondayOffset = -((weekday + 6) % 7);
      const monday = addCalendarDays(today, mondayOffset);
      const nextMonday = addCalendarDays(monday, 7);
      return {
        start: zonedMidnight(monday.year, monday.month, monday.day, timezone),
        end: zonedMidnight(nextMonday.year, nextMonday.month, nextMonday.day, timezone),
      };
    }
    case "month": {
      const start = zonedMidnight(today.year, today.month, 1, timezone);
      const nextMonth = new Date(Date.UTC(today.year, today.month, 1));
      const end = zonedMidnight(
        nextMonth.getUTCFullYear(),
        nextMonth.getUTCMonth() + 1,
        1,
        timezone,
      );
      return { start, end };
    }
    case "year":
      return {
        start: zonedMidnight(today.year, 1, 1, timezone),
        end: zonedMidnight(today.year + 1, 1, 1, timezone),
      };
    case "last7":
    case "last30":
    case "last90": {
      const days = key === "last7" ? 7 : key === "last30" ? 30 : 90;
      return {
        start: dayStart(-(days - 1)),
        end: dayStart(1),
      };
    }
    default:
      return null;
  }
}

function dateFilterCondition(
  value: string,
  filter: FilterDefinition | undefined,
  options: DateQueryOptions,
): Record<string, unknown> | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (
    filter?.presets?.includes(trimmed as NonNullable<FilterDefinition["presets"]>[number]) ||
    resolvePresetRange(trimmed, options)
  ) {
    const range = resolvePresetRange(trimmed, options);
    if (range) return { gte: range.start, lt: range.end };
  }
  const dateOnly = parseDateOnly(trimmed);
  if (dateOnly) {
    const start = zonedMidnight(
      dateOnly.year,
      dateOnly.month,
      dateOnly.day,
      options.timezone,
    );
    const next = addCalendarDays(dateOnly, 1);
    const end = zonedMidnight(
      next.year,
      next.month,
      next.day,
      options.timezone,
    );
    return { gte: start, lt: end };
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return { equals: parsed };
}

function dateRangeCondition(
  from: string | undefined,
  to: string | undefined,
  timezone: string | undefined,
): Record<string, unknown> | undefined {
  const condition: Record<string, unknown> = {};
  if (from?.trim()) {
    const value = from.trim();
    const dateOnly = parseDateOnly(value);
    const start = dateOnly
      ? zonedMidnight(dateOnly.year, dateOnly.month, dateOnly.day, timezone)
      : new Date(value);
    if (!Number.isNaN(start.getTime())) condition.gte = start;
  }
  if (to?.trim()) {
    const value = to.trim();
    const dateOnly = parseDateOnly(value);
    if (dateOnly) {
      const next = addCalendarDays(dateOnly, 1);
      const end = zonedMidnight(next.year, next.month, next.day, timezone);
      condition.lte = new Date(end.getTime() - 1);
    } else {
      const end = new Date(value);
      if (!Number.isNaN(end.getTime())) condition.lte = end;
    }
  }
  return Object.keys(condition).length > 0 ? condition : undefined;
}

function buildInclude(
  resource: ResourceDefinition,
  fields: ReadonlyMap<string, FieldMetadata>,
): Record<string, unknown> | undefined {
  const include: Record<string, unknown> = {};

  for (const column of resource.table.columns) {
    const field = fields.get(column.field);
    if (field?.kind !== "object" || field.isList) continue;

    const display = column.display;
    include[column.field] = {
      select:
        display && display !== "id"
          ? { id: true, [display]: true }
          : { id: true },
    };
  }

  return Object.keys(include).length > 0 ? include : undefined;
}

/**
 * Converts a Prisma row into a JSON-safe object.
 *
 * Applies the mapping table's `dto` to each scalar and flattens relations to
 * `{ id, display }`, the only thing the table needs.
 */
export function toDTO(
  row: Record<string, unknown>,
  model: ModelMetadata,
  resource: ResourceDefinition,
  context: MappingContext,
): Record<string, unknown> {
  const fields = new Map(model.fields.map((field) => [field.name, field]));
  const displays = new Map(
    resource.table.columns
      .filter((column) => column.display)
      .map((column) => [column.field, column.display as string]),
  );

  const dto: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(row)) {
    const field = fields.get(key);

    if (!field) {
      dto[key] = toJSONScalar(value);
      continue;
    }

    if (field.kind === "object") {
      dto[key] = toRelationDTO(value, displays.get(key));
      continue;
    }

    dto[key] = resolveFieldMapping(field, context).dto(value);
  }

  return dto;
}

function toRelationDTO(
  value: unknown,
  display: string | undefined,
): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value !== "object" || Array.isArray(value)) return value;

  const record = value as Record<string, unknown>;
  return {
    id: toJSONScalar(record.id),
    display: display ? toJSONScalar(record[display]) : null,
  };
}

function toJSONScalar(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && "toJSON" in value) {
    const json = (value as { toJSON: () => unknown }).toJSON();
    return typeof json === "string" ? json : json;
  }
  return value;
}

/** Builds the enum context once per request. */
export function listContext(
  metadata: DashildMetadata,
  locale: Locale = "en",
): MappingContext {
  return mappingContext(metadata, locale);
}

// ---------------------------------------------------------------------------
// Escritura
// ---------------------------------------------------------------------------

export type WriteOperation = "create" | "update";

export interface WriteFieldErrors {
  [field: string]: string[];
}

export type WriteParseResult =
  | {
      ok: true;
      /** Prisma payload ready to persist. */
      data: Record<string, unknown>;
      /**
       * Final normalized field values used for authorization. Relational
       * values keep the form shape (id(s) or null), not Prisma connect/set.
       */
      values: Record<string, unknown>;
    }
  | { ok: false; fieldErrors: WriteFieldErrors };

export interface WriteError {
  fieldErrors: WriteFieldErrors;
  message?: string;
}

function formDefinition(
  resource: ResourceDefinition,
  field: string,
): FieldDefinition | undefined {
  return resource.form.fields.find((entry) => entry.field === field);
}

function isRequired(
  field: FieldMetadata,
  definition: FieldDefinition,
): boolean {
  // A relation list can be empty; it is never a required scalar.
  if (field.isList || definition.multiple) return false;
  if (definition.rules?.required !== undefined) {
    return definition.rules.required;
  }
  return field.isRequired && !field.hasDefaultValue;
}

/**
 * Applies the resource rules to the type schema.
 *
 * The resource is the only source of business rules; metadata provides the
 * type and structural required-ness.
 */
function numericValue(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

/** Decimal scale declared by a form/column/action field. */
function fieldScale(definition: Pick<FieldDefinition, "minorUnits" | "scale">): number {
  if (typeof definition.scale === "number" && Number.isFinite(definition.scale)) {
    return Math.max(0, Math.trunc(definition.scale));
  }
  return definition.minorUnits ? 2 : 0;
}

function applyRules(
  schema: z.ZodTypeAny,
  definition: FieldDefinition,
  locale: Locale,
  numeric = definition.type === "number",
): z.ZodTypeAny {
  let result = schema;
  const { rules } = definition;

  if (definition.type === "email" && result instanceof z.ZodString) {
    result = result.email(translate(locale, "validation.email"));
  }

  if (rules?.min !== undefined || rules?.max !== undefined) {
    if (numeric) {
      // `rules.min`/`rules.max` are expressed in major units on both client
      // and server; stored numeric values are in minor units when minorUnits/
      // scale is declared, so scale the bounds before comparing.
      const factor = 10 ** fieldScale(definition);
      const minimum = rules.min !== undefined ? rules.min * factor : undefined;
      const maximum = rules.max !== undefined ? rules.max * factor : undefined;
      let numericSchema = result;
      if (minimum !== undefined) {
        numericSchema = numericSchema.refine(
          (value) => numericValue(value) >= minimum,
          translate(locale, "validation.min", { min: rules.min! }),
        );
      }
      if (maximum !== undefined) {
        numericSchema = numericSchema.refine(
          (value) => numericValue(value) <= maximum,
          translate(locale, "validation.max", { max: rules.max! }),
        );
      }
      result = numericSchema;
    } else if (result instanceof z.ZodString) {
      let stringSchema = result;
      if (rules.min !== undefined) {
        stringSchema = stringSchema.min(
          rules.min,
          translate(locale, "validation.minLength", { min: rules.min }),
        );
      }
      if (rules.max !== undefined) {
        stringSchema = stringSchema.max(
          rules.max,
          translate(locale, "validation.maxLength", { max: rules.max }),
        );
      }
      result = stringSchema;
    }
  }

  if (!numeric && rules?.pattern && result instanceof z.ZodString) {
    result = result.regex(
      new RegExp(rules.pattern),
      translate(locale, "validation.pattern"),
    );
  }

  // The form sends JSON as text; the server parses it before validating.
  if (definition.type === "json") {
    result = z.preprocess((value) => {
      if (typeof value !== "string" || value.trim() === "") return value;
      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    }, result);
  }

  return result;
}

/**
 * Numeric HTML controls submit strings. Int/Float mappings accept both a
 * number (direct API calls) and a numeric string (the form); blank is left
 * untouched so presence can turn it into null or reject it — never zero.
 */
function coerceNumericInput(
  field: FieldMetadata,
  locale: Locale,
): z.ZodTypeAny {
  const message = translate(
    locale,
    field.type === "Int" ? "validation.integer" : "validation.finite",
  );
  const number = z.number({ error: message });
  const base =
    field.type === "Int"
      ? number.int({ message })
      : number.finite({ message });

  return z.preprocess((value) => {
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed === "") return value;
      return Number(trimmed);
    }
    return value;
  }, base);
}

function isBlankValue(value: unknown, numeric: boolean): boolean {
  return (
    value === "" ||
    (numeric && typeof value === "string" && value.trim() === "")
  );
}

function applyPresence(
  schema: z.ZodTypeAny,
  field: FieldMetadata,
  definition: FieldDefinition,
  operation: WriteOperation,
  locale: Locale,
  numeric = definition.type === "number",
): z.ZodTypeAny {
  if (operation === "update") {
    const required = isRequired(field, definition);
    const preprocess = (value: unknown) =>
      isBlankValue(value, numeric) ? null : value;

    if (!required) {
      // An omitted field stays undefined (unchanged); a blank form control or
      // an explicit null clears a nullable column.
      return z.preprocess(preprocess, schema.nullish());
    }

    if (field.kind === "object") {
      // Existing relation semantics: "" disconnects an optional relation in a
      // required-looking form field; explicit null is still rejected.
      return schema.optional();
    }

    if (field.type === "String" && schema instanceof z.ZodString) {
      // Required text stays required on update; blank/null are not accepted.
      return z.preprocess(
        preprocess,
        schema.min(1, translate(locale, "validation.required")).optional(),
      );
    }

    return z.preprocess(preprocess, schema.optional());
  }

  if (isRequired(field, definition)) {
    if (field.type === "String" && schema instanceof z.ZodString) {
      return schema.min(1, translate(locale, "validation.required"));
    }
    if (field.kind === "object") {
      return schema.refine(
        (value) => value !== "" && value !== null && value !== undefined,
        translate(locale, "validation.select"),
      );
    }
    return schema;
  }

  // An empty optional field arrives as "" from a form; the database decides
  // whether it is stored as null.
  return z.preprocess(
    (value) => (isBlankValue(value, numeric) ? null : value),
    schema.nullish(),
  );
}

function normalizedWriteSchema(
  definition: FieldDefinition,
  field: FieldMetadata,
  operation: WriteOperation,
  locale: Locale,
): z.ZodTypeAny {
  const required = isRequired(field, definition);

  return z.any().optional().transform((value, ctx) => {
    if (value === undefined) {
      if (operation === "create" && required) {
        ctx.addIssue({
          code: "custom",
          message: translate(locale, "validation.required"),
        });
        return z.NEVER;
      }
      return undefined;
    }

    if (
      value === null ||
      (typeof value === "string" && value.trim() === "")
    ) {
      if (required) {
        ctx.addIssue({
          code: "custom",
          message: translate(locale, "validation.required"),
        });
        return z.NEVER;
      }
      return null;
    }

    const result = isCommonFieldType(definition.type)
      ? normalizeCommonField(
          definition.type as CommonFieldType,
          value,
          definition,
          locale,
        )
      : normalizeSpecialField(
          definition.type as SpecialFieldType,
          value,
          definition,
          locale,
        );
    if (!result.ok) {
      ctx.addIssue({
        code: "custom",
        message: result.message ?? translate(locale, "validation.common"),
      });
      return z.NEVER;
    }
    return result.value ?? "";
  });
}

/**
 * Esquema autoritativo de escritura.
 *
 * It only includes fields declared in `form.fields` and editable per the
 * mapping table. A field not in the resource cannot be written, even if it
 * in the model.
 */
export function buildWriteSchema(
  resource: ResourceDefinition,
  model: ModelMetadata,
  context: MappingContext,
  operation: WriteOperation,
): z.ZodObject<z.ZodRawShape> {
  const shape: Record<string, z.ZodTypeAny> = {};

  for (const field of model.fields) {
    const definition = formDefinition(resource, field.name);
    if (!definition) continue;

    const mapping = resolveFieldMapping(field, context);
    if (!mapping.editable) continue;

    if (
      (isCommonFieldType(definition.type) ||
        isSpecialFieldType(definition.type)) &&
      field.kind === "scalar" &&
      field.type === "String"
    ) {
      shape[field.name] = normalizedWriteSchema(
        definition,
        field,
        operation,
        context.locale,
      );
      continue;
    }

    const numeric = mapping.field === "number";
    const baseSchema =
      numeric && (field.type === "Int" || field.type === "Float")
        ? coerceNumericInput(field, context.locale)
        : mapping.zod;
    shape[field.name] = applyPresence(
      applyRules(baseSchema, definition, context.locale, numeric),
      field,
      definition,
      operation,
      context.locale,
      numeric,
    );
  }

  return z.object(shape);
}

/**
 * Validates input and converts it to Prisma data.
 *
 * It never throws on validation: it returns field errors, which the server
 * server action translates into the form response.
 */
export function parseWriteInput(
  resource: ResourceDefinition,
  model: ModelMetadata,
  context: MappingContext,
  input: Record<string, unknown>,
  operation: WriteOperation,
): WriteParseResult {
  const parsed = buildWriteSchema(
    resource,
    model,
    context,
    operation,
  ).safeParse(input);

  if (!parsed.success) {
    return { ok: false, fieldErrors: flattenZodError(parsed.error) };
  }

  const values = normalizedFinalValues(model, parsed.data);
  return {
    ok: true,
    data: toPrismaData(resource, model, context, parsed.data, operation),
    values,
  };
}

/**
 * Input-shaped values after validation and normalization, used to authorize
 * the exact values that will be persisted. Undefined fields are omitted so an
 * update patch only carries what it actually changes.
 */
function normalizedFinalValues(
  model: ModelMetadata,
  parsed: Record<string, unknown>,
): Record<string, unknown> {
  const fields = new Map(model.fields.map((field) => [field.name, field]));
  const values: Record<string, unknown> = {};

  for (const [name, value] of Object.entries(parsed)) {
    if (value === undefined) continue;
    const field = fields.get(name);
    if (!field) continue;

    if (field.kind === "object") {
      if (field.isList) {
        values[name] = Array.isArray(value)
          ? value.map((entry) => String(entry)).filter(Boolean)
          : [];
      } else {
        values[name] = value === "" || value === null ? null : value;
      }
      continue;
    }

    values[name] = value;
  }

  return values;
}

/**
 * Converts validated values into the shape Prisma expects.
 *
 * - Scalars: `toDb` from the mapping table (`BigInt`, `Decimal`, `DateTime`).
 * - Relaciones m2o: `{ connect: { id } }`; en update, `null` desconecta.
 */
export function toPrismaData(
  resource: ResourceDefinition,
  model: ModelMetadata,
  context: MappingContext,
  values: Record<string, unknown>,
  operation: WriteOperation,
): Record<string, unknown> {
  void resource;
  const data: Record<string, unknown> = {};

  for (const [name, value] of Object.entries(values)) {
    const field = model.fields.find((entry) => entry.name === name);
    if (!field || value === undefined) continue;

    if (field.kind === "object") {
      if (field.isList) {
        const ids = Array.isArray(value)
          ? value.map((entry) => String(entry)).filter(Boolean)
          : [];
        if (operation === "create") {
          if (ids.length > 0) {
            data[name] = { connect: ids.map((id) => ({ id })) };
          }
        } else {
          data[name] = { set: ids.map((id) => ({ id })) };
        }
        continue;
      }

      if (value === null || value === "") {
        if (operation === "update") data[name] = { disconnect: true };
        continue;
      }
      data[name] = { connect: { id: value } };
      continue;
    }

    if (value === null) {
      // A required field with a default is omitted: the database fills it. A
      // nullable one is stored as null; on update, that clears the value.
      if (field.isRequired) continue;
      if (operation === "create" && field.hasDefaultValue) continue;
      data[name] = null;
      continue;
    }

    data[name] = resolveFieldMapping(field, context).toDb(value);
  }

  return data;
}

export function flattenZodError(error: z.ZodError): WriteFieldErrors {
  const fieldErrors: WriteFieldErrors = {};

  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : "_form";
    (fieldErrors[key] ??= []).push(issue.message);
  }

  return fieldErrors;
}

/** Convierte el id de la URL al tipo del campo `@id` (`Int`, `BigInt`, string). */
export function coerceRecordId(field: FieldMetadata, value: string): unknown {
  if (field.type === "Int") return Number(value);
  if (field.type === "BigInt") return BigInt(value);
  return value;
}

function readPrismaError(error: unknown): {
  code?: string;
  meta?: Record<string, unknown>;
} {
  if (typeof error !== "object" || error === null) return {};

  const candidate = error as { code?: unknown; meta?: unknown };
  return {
    code: typeof candidate.code === "string" ? candidate.code : undefined,
    meta:
      typeof candidate.meta === "object" && candidate.meta !== null
        ? (candidate.meta as Record<string, unknown>)
        : undefined,
  };
}

/**
 * Translates a Prisma error into form errors.
 *
 * It imports no Prisma: it checks `code` and `meta` by shape, so it works
 * with any client version.
 */
export function formatPrismaError(
  error: unknown,
  locale: Locale = "en",
): WriteError {
  const { code, meta } = readPrismaError(error);

  if (code === "P2002") {
    const target = meta?.target;
    const fields = Array.isArray(target)
      ? target.map(String)
      : typeof target === "string"
        ? target.split(",").map((entry) => entry.trim())
        : [];

    const fieldErrors: WriteFieldErrors = {};
    for (const field of fields) {
      fieldErrors[field] = [translate(locale, "error.unique")];
    }

    return Object.keys(fieldErrors).length > 0
      ? { fieldErrors }
      : {
          fieldErrors: {},
          message: translate(locale, "error.uniqueGeneric"),
        };
  }

  if (code === "P2003") {
    return {
      fieldErrors: {},
      message: translate(locale, "error.relation"),
    };
  }

  if (code === "P2025") {
    return {
      fieldErrors: {},
      message: translate(locale, "error.notFound"),
    };
  }

  return {
    fieldErrors: {},
    message: translate(locale, "error.write"),
  };
}


// ---------------------------------------------------------------------------
// Policies
// ---------------------------------------------------------------------------

export interface ResolvedPolicy<TUser extends CurrentUser = CurrentUser> {
  model: string;
  context: PolicyContext<TUser>;
  where: Record<string, unknown>;
  can: Record<string, PolicyPredicate<TUser>>;
  canRecord: Partial<
    Record<
      "view" | "update" | "delete",
      (
        ctx: PolicyContext<TUser>,
        record: Record<string, unknown>,
      ) => boolean | Promise<boolean>
    >
  >;
  authorize?: PoliciesDefinition<TUser>["authorize"];
}

export type PolicyResolution<TUser extends CurrentUser = CurrentUser> =
  | { ok: true; policy: ResolvedPolicy<TUser> }
  | {
      ok: false;
      reason:
        | "no-policy"
        | "no-policies"
        | "no-resource-policy"
        | "scope-denied";
    };

/**
 * Resolves the policy for a resource.
 *
 * Fail closed: a resource without a policy declaration, a missing policy entry,
 * or a scope function returning `null` all deny the resource.
 */
export async function resolvePolicy<TUser extends CurrentUser>(
  resource: ResourceDefinition,
  policies: PoliciesDefinition<TUser> | undefined,
  user: TUser,
): Promise<PolicyResolution<TUser>> {
  if (!resource.policy) return { ok: false, reason: "no-policy" };
  if (!policies) return { ok: false, reason: "no-policies" };

  const resourcePolicy = policies.resources[resource.model];
  if (!resourcePolicy) return { ok: false, reason: "no-resource-policy" };

  const organizationId = policies.organizationOf
    ? await policies.organizationOf(user)
    : (user.organizationId ?? null);
  const roles = policies.rolesOf
    ? await policies.rolesOf(user)
    : (user.roles ?? []);

  const context: PolicyContext<TUser> = { user, organizationId, roles };
  const scope = resourcePolicy.scope
    ? await resourcePolicy.scope(context)
    : {};

  if (scope === null) return { ok: false, reason: "scope-denied" };

  return {
    ok: true,
    policy: {
      model: resource.model,
      context,
      where: scope,
      can: resourcePolicy.can ?? {},
      canRecord: resourcePolicy.canRecord ?? {},
      ...(policies.authorize ? { authorize: policies.authorize } : {}),
    },
  };
}

/**
 * Checks an operation against the policy.
 *
 * Creating a scoped row without an explicit `can.create` is denied: a read
 * scope cannot constrain an insert, so silence would be a hole.
 */
export async function canPerform<TUser extends CurrentUser>(
  policy: ResolvedPolicy<TUser>,
  operation: string,
  values?: Record<string, unknown>,
  record?: Record<string, unknown>,
): Promise<boolean> {
  if (policy.authorize) {
    const allowed = await policy.authorize({
      user: policy.context.user,
      organizationId: policy.context.organizationId,
      roles: policy.context.roles,
      resource: policy.model,
      operation,
      ...(values !== undefined ? { values } : {}),
      ...(record !== undefined ? { record } : {}),
    });
    if (!allowed) return false;
  }
  const predicate = policy.can[operation];
  if (predicate) {
    return Boolean(await predicate(policy.context, values, record));
  }

  if (operation === "create" && Object.keys(policy.where).length > 0) {
    return false;
  }

  return true;
}

/**
 * Checks a declared action's `requires` against the policy.
 *
 * Custom actions are deny-by-default: a missing predicate denies. Built-in
 * actions are handled by `canPerform`.
 */
export async function canRunAction<TUser extends CurrentUser>(
  policy: ResolvedPolicy<TUser>,
  action: ActionDefinition,
  values?: Record<string, unknown>,
): Promise<boolean> {
  if (!action.requires) return true;

  const predicate = policy.can[action.requires];
  if (!predicate) return false;

  return Boolean(await predicate(policy.context, values));
}

/** Checks an optional per-record predicate plus the operation predicate. */
export async function canPerformRecord<TUser extends CurrentUser>(
  policy: ResolvedPolicy<TUser>,
  operation: "view" | "update" | "delete",
  record: Record<string, unknown>,
  values?: Record<string, unknown>,
): Promise<boolean> {
  const recordPredicate = policy.canRecord[operation];
  if (recordPredicate && !(await recordPredicate(policy.context, record))) {
    return false;
  }
  return canPerform(policy, operation, values, record);
}

/** Merges a policy scope into a query `where`. */
export function withScope(
  where: Record<string, unknown>,
  scope: Record<string, unknown>,
): Record<string, unknown> {
  if (Object.keys(scope).length === 0) return where;
  if (Object.keys(where).length === 0) return { ...scope };
  return { AND: [scope, where] };
}

// ---------------------------------------------------------------------------
// Scoped Prisma extension
// ---------------------------------------------------------------------------

export interface DashildScopeOptions<TUser extends CurrentUser> {
  resources: ResourceDefinition[];
  policies: PoliciesDefinition<TUser>;
  user: TUser;
  /**
   * Explicit opt-in to accessing models that have no Dashild resource through
   * the scoped client. Off by default: a scoped client must not silently let
   * unmanaged models bypass policies.
   */
  allowUnmanagedModels?: boolean;
}

interface ScopeOperationParams {
  model: string;
  operation: string;
  args: Record<string, unknown>;
  query: (args: Record<string, unknown>) => Promise<unknown>;
}

export interface DashildScopeExtension {
  name: string;
  query: {
    $allModels: {
      $allOperations: (params: ScopeOperationParams) => Promise<unknown>;
    };
  };
}

const UNIQUE_SCOPE_OPERATIONS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "update",
  "delete",
  "upsert",
]);

const CREATE_OPERATIONS = new Set([
  "create",
  "createMany",
  "createManyAndReturn",
]);

const SCOPED_OPERATIONS = new Set([
  "findMany",
  "findFirst",
  "findUnique",
  "findFirstOrThrow",
  "findUniqueOrThrow",
  "count",
  "aggregate",
  "groupBy",
  "create",
  "createMany",
  "createManyAndReturn",
  "update",
  "updateMany",
  "delete",
  "deleteMany",
  "upsert",
]);

function permissionForOperation(operation: string): string | null {
  if (operation === "findMany" || operation === "count" || operation === "aggregate" || operation === "groupBy") {
    return "list";
  }
  if (
    operation === "findUnique" ||
    operation === "findUniqueOrThrow" ||
    operation === "findFirst" ||
    operation === "findFirstOrThrow"
  ) {
    return "view";
  }
  if (CREATE_OPERATIONS.has(operation)) return "create";
  if (operation === "update" || operation === "updateMany") return "update";
  if (operation === "delete" || operation === "deleteMany") return "delete";
  return null;
}

/**
 * Evaluates the operation-level predicates before a scoped client call.
 * `can.create` always receives the final Prisma `data` for creates and the
 * `create` branch of upserts.
 */
async function authorizeScopedOperation<TUser extends CurrentUser>(
  policy: ResolvedPolicy<TUser>,
  operation: string,
  args: Record<string, unknown>,
): Promise<boolean> {
  if (CREATE_OPERATIONS.has(operation)) {
    const data = args.data;
    if (operation === "create") {
      return canPerform(policy, "create", data as Record<string, unknown>);
    }
    const items = Array.isArray(data) ? data : [];
    for (const item of items) {
      if (!(await canPerform(policy, "create", item as Record<string, unknown>))) {
        return false;
      }
    }
    return true;
  }

  if (operation === "upsert") {
    const updateAllowed = await canPerform(
      policy,
      "update",
      args.update as Record<string, unknown> | undefined,
    );
    if (!updateAllowed) return false;
    return canPerform(policy, "create", args.create as Record<string, unknown>);
  }

  const permission = permissionForOperation(operation);
  if (!permission) return false;
  const values =
    operation === "update" || operation === "updateMany"
      ? (args.data as Record<string, unknown> | undefined)
      : operation === "delete" || operation === "deleteMany"
        ? undefined
        : undefined;
  return canPerform(policy, permission, values);
}

/**
 * Prisma client extension that applies the resource policy's `where` to every
 * top-level read, update and delete.
 *
 * The runtime still resolves the policy and checks `can.*`; this extension is
 * the second line of defence for app code that queries Prisma directly. Use it
 * per request:
 *
 * ```ts
 * const db = prisma.$extends(withDashildScope({ resources, policies, user }));
 * ```
 *
 * Models without a Dashild resource fail closed unless the caller explicitly
 * opts in with `allowUnmanagedModels: true`. A resource with a missing policy
 * fails closed. Relation includes are not separate queries, so top-level
 * scoping plus runtime include sanitization are the guarantee; custom relation
 * loaders must use `db`.
 */
export function withDashildScope<TUser extends CurrentUser>(
  options: DashildScopeOptions<TUser>,
): DashildScopeExtension {
  const resources = new Map(
    options.resources.map((resource) => [resource.model, resource]),
  );
  const cache = new Map<string, Promise<ResolvedPolicy<TUser>>>();

  function policyFor(model: string) {
    const resource = resources.get(model);
    if (!resource) {
      if (options.allowUnmanagedModels) return Promise.resolve(null);
      return Promise.reject(new PolicyDeniedError(model));
    }

    const cached = cache.get(model);
    if (cached) return cached;

    const pending = resolvePolicy(
      resource,
      options.policies,
      options.user,
    ).then((result) => {
      if (!result.ok) throw new PolicyDeniedError(model);
      return result.policy;
    });

    cache.set(model, pending);
    return pending;
  }

  return {
    name: "dashild-scope",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const policy = await policyFor(model);
          if (!policy) return query(args);
          if (!SCOPED_OPERATIONS.has(operation)) {
            throw new PolicyDeniedError(model);
          }

          const current = (args ?? {}) as Record<string, unknown>;
          if (!(await authorizeScopedOperation(policy, operation, current))) {
            throw new PolicyDeniedError(model);
          }

          if (CREATE_OPERATIONS.has(operation)) {
            return query(current);
          }

          const where =
            (current.where as Record<string, unknown> | undefined) ?? {};
          const scoped = UNIQUE_SCOPE_OPERATIONS.has(operation)
            ? { ...where, ...policy.where }
            : withScope(where, policy.where);

          return query({
            ...current,
            where: scoped,
          });
        },
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Runtime factory
// ---------------------------------------------------------------------------

export interface ResourceListResult {
  rows: Record<string, unknown>[];
  total: number;
  params: NormalizedListParams;
}

export interface RuntimeExportResult {
  ok: boolean;
  csv?: string;
  filename?: string;
  rows?: number;
  truncated?: boolean;
  message?: string;
}

export interface RuntimeImportResult {
  ok: boolean;
  imported?: number;
  failed?: number;
  errors?: { row: number; message: string }[];
  message?: string;
}

export interface FormOption {
  value: string;
  label: string;
  /** Optional group label (for example a timezone region). */
  group?: string;
}

export interface RelationManagerData {
  field: string;
  label: string;
  kind: "o2m" | "m2m";
  childSlug: string;
  columns: ColumnDefinition[];
  rows: Record<string, unknown>[];
  canAssociate: boolean;
  canDissociate: boolean;
  canDelete: boolean;
  candidates: FormOption[];
}

export interface RelationActionInput {
  parentSlug: string;
  parentId: string;
  relation: string;
  operation: "associate" | "dissociate" | "attach" | "detach" | "delete";
  childId: string;
}

export class PolicyDeniedError extends Error {
  constructor(public readonly resource: string) {
    super(`Access denied by policy for ${resource}.`);
    this.name = "PolicyDeniedError";
  }
}

export interface RuntimeSaveResult {
  ok: boolean;
  fieldErrors?: WriteFieldErrors;
  message?: string;
}

export interface RuntimeActionInput {
  slug: string;
  name: string;
  id?: string;
  values?: Record<string, unknown>;
  data?: Record<string, unknown>;
}
export interface RelationPlanChange {
  op: RelationEditorOperation;
  /** Pivot row id for update/delete/detach. */
  id?: string;
  /** Target child id for create/attach. */
  childId?: string;
  /** Editable pivot field values for create/update. */
  values?: Record<string, unknown>;
  /** Ordered pivot row ids for reorder. */
  ids?: string[];
}

export interface RuntimeRelationMutationInput {
  parentSlug: string;
  parentId: string;
  relation: string;
  changes: RelationPlanChange[];
}

export interface RelationEditorParams {
  page?: string | number;
  perPage?: string | number;
  search?: string;
  childSearch?: string;
}

export interface RelationEditorRow {
  id: string;
  childId: string | null;
  child: { id: string; display: unknown } | null;
  order?: unknown;
  values: Record<string, unknown>;
}

export interface RelationEditorCapabilities {
  create: boolean;
  attach: boolean;
  update: boolean;
  reorder: boolean;
  delete: boolean;
  detach: boolean;
}

export interface RelationEditorData {
  relation: string;
  label: string;
  pivotModel: string;
  childModel: string;
  childRelation: string;
  fields: FieldDefinition[];
  fieldOptions: Record<string, FormOption[]>;
  orderBy?: string;
  searchable: string[];
  search: string;
  childSearch: string;
  page: number;
  perPage: number;
  total: number;
  rows: RelationEditorRow[];
  candidates: FormOption[];
  capabilities: RelationEditorCapabilities;
  pageSize: number;
}

export interface RuntimeRelationMutationResult extends RuntimeSaveResult {
  rowErrors?: Array<{ id?: string; index?: number; fieldErrors?: WriteFieldErrors }>;
}

export interface RelationMutationContext<TUser extends CurrentUser = CurrentUser> {
  user: TUser;
  organizationId: string | null;
  roles: string[];
  locale: Locale;
  formatLocale: string;
  /** Shared Prisma interactive transaction client. */
  tx: unknown;
}

export interface RelationMutationWriter {
  /** Adds a pivot row linked to the parent and target child. */
  create(input: {
    childId: string;
    values?: Record<string, unknown>;
  }): Promise<Record<string, unknown>>;
  /** Updates editable pivot fields after final-value authorization. */
  update(input: {
    id: string;
    values?: Record<string, unknown>;
  }): Promise<Record<string, unknown>>;
  /** Deletes a visible pivot row. */
  delete(input: { id: string }): Promise<void>;
  /** Reorders visible pivot rows using the declared order field. */
  reorder(input: { ids: string[] }): Promise<void>;
}

export interface RelationMutationInput<TUser extends CurrentUser = CurrentUser> {
  parent: { resource: ResourceDefinition; model: string; id: string };
  editor: RelationEditorDefinition;
  existing: Record<string, unknown>[];
  plan: RelationPlanChange[];
  context: RelationMutationContext<TUser>;
  writer: RelationMutationWriter;
}

export type RelationMutationHandler<TUser extends CurrentUser = CurrentUser> = (
  input: RelationMutationInput<TUser>,
) => Promise<RuntimeRelationMutationResult> | RuntimeRelationMutationResult;


export interface RuntimeActionResult extends RuntimeSaveResult {
  href?: string;
}

export type WriteHookMode = "create" | "update" | "import";

export interface SaveHookContext<TUser extends CurrentUser = CurrentUser> {
  resource: ResourceDefinition;
  user: TUser;
  /** Prisma client extended with the current user's policy scope. */
  db: unknown;
  values: Record<string, unknown>;
  mode: WriteHookMode;
  id?: string;
}

export interface DeleteHookContext<TUser extends CurrentUser = CurrentUser> {
  resource: ResourceDefinition;
  user: TUser;
  db: unknown;
  id: string;
  mode: "delete";
}

export interface HookDecision {
  ok?: boolean;
  values?: Record<string, unknown>;
  fieldErrors?: WriteFieldErrors;
  message?: string;
}

export type SaveHookResult =
  | void
  | null
  | Record<string, unknown>
  | HookDecision;

export type DeleteHookResult =
  | void
  | null
  | { ok?: boolean; fieldErrors?: WriteFieldErrors; message?: string };

export interface ResourceWriteHooks<TUser extends CurrentUser = CurrentUser> {
  /** Normalize/reject values before validation; applies to forms and import. */
  beforeSave?: (
    context: SaveHookContext<TUser>,
  ) => SaveHookResult | Promise<SaveHookResult>;
  /** Reject a delete with a friendly message or field errors. */
  beforeDelete?: (
    context: DeleteHookContext<TUser>,
  ) => DeleteHookResult | Promise<DeleteHookResult>;
}

export type WriteHooks<TUser extends CurrentUser = CurrentUser> = Record<
  string,
  ResourceWriteHooks<TUser>
>;

export interface DashboardRuntimeOptions<TUser extends CurrentUser> {
  /**
   * Prisma client. Typed as `unknown` so core does not depend on a concrete
   * generator output; the runtime only uses delegates by model name.
   */
  prisma: unknown;
  metadata: DashildMetadata;
  resources: ResourceDefinition[];
  policies: PoliciesDefinition<TUser>;
  locale?: Locale;
  /** Regional BCP 47 locale for Intl formatting; defaults from locale. */
  formatLocale?: string;
  /** IANA timezone for date filters; defaults to UTC. */
  timezone?: string;
  actions?: Record<string, Record<string, ActionHandler<TUser>>>;
  /** Domain mutation handlers for native relation editors, by handler key. */
  relationMutations?: Record<string, RelationMutationHandler<TUser>>;
  /**
   * Explicit opt-in to accessing models without a Dashild resource through
   * `runtime.client(user)` / hooks / actions. Defaults to false (fail closed).
   */
  allowUnmanagedModels?: boolean;
  /** Server-only write hooks keyed by Prisma model name. */
  hooks?: WriteHooks<TUser>;
}

export interface DashboardRuntime<TUser extends CurrentUser> {
  list(
    resource: ResourceDefinition,
    raw: RawListParams,
    user: TUser,
  ): Promise<ResourceListResult>;
  record(
    resource: ResourceDefinition,
    id: string,
    user: TUser,
  ): Promise<Record<string, unknown> | null>;
  formOptions(
    resource: ResourceDefinition,
    user: TUser,
    recordId?: string,
  ): Promise<Record<string, FormOption[]>>;
  /** Options for the resource's declared filters (enums and m2o relations). */
  filterOptions(
    resource: ResourceDefinition,
    user: TUser,
  ): Promise<Record<string, FormOption[]>>;
  /** Exports the current view (filters and sorting) as CSV. */
  exportCsv(
    resource: ResourceDefinition,
    raw: RawListParams,
    user: TUser,
  ): Promise<RuntimeExportResult>;
  /** Creates rows from a CSV. Create-only and capped. */
  importCsv(
    resource: ResourceDefinition,
    csv: string,
    user: TUser,
  ): Promise<RuntimeImportResult>;
  save(
    input: { slug: string; id?: string; values: Record<string, unknown> },
    user: TUser,
  ): Promise<RuntimeSaveResult>;
  remove(
    input: { slug: string; id: string },
    user: TUser,
  ): Promise<RuntimeSaveResult>;
  runAction(
    input: RuntimeActionInput,
    user: TUser,
  ): Promise<RuntimeActionResult>;
  relationManagers(
    parent: ResourceDefinition,
    id: string,
    user: TUser,
  ): Promise<RelationManagerData[]>;
  relationAction(
    input: RelationActionInput,
    user: TUser,
  ): Promise<RuntimeSaveResult>;
  /** Loads rows, options and capabilities for a native relation editor. */
  relationEditor(
    parent: ResourceDefinition,
    id: string,
    relation: string,
    user: TUser,
    params?: RelationEditorParams,
  ): Promise<RelationEditorData>;
  /** Runs a relation editor mutation plan through one shared transaction. */
  relationMutation(
    input: RuntimeRelationMutationInput,
    user: TUser,
  ): Promise<RuntimeRelationMutationResult>;
  /** Creates pivot rows from CSV through the relation mutation contract. */
  relationImportCsv(
    parent: ResourceDefinition,
    id: string,
    relation: string,
    csv: string,
    user: TUser,
  ): Promise<RuntimeImportResult>;
  /** Prisma client extended with this user's policy scope. */
  client(user: TUser): unknown;
  /** Loads per-user widget preferences through the adapter or safe JSON store. */
  loadWidgetPreferences(
    user: TUser,
    adapter: WidgetPreferencesAdapter<TUser>,
  ): Promise<WidgetPreferences | null>;
  /** Saves per-user widget preferences through the adapter or safe JSON store. */
  saveWidgetPreferences(
    user: TUser,
    adapter: WidgetPreferencesAdapter<TUser>,
    preferences: WidgetPreferences,
  ): Promise<void>;
  /**
   * Returns a lightweight runtime view bound to one request's locale and
   * regional format locale. Shares prisma, metadata, resources, policies,
   * actions and hooks; never mutates the current runtime.
   */
  withLocale(
    locale?: Locale,
    formatLocale?: string,
  ): DashboardRuntime<TUser>;
}

interface RuntimeDelegate {
  findMany(args: object): Promise<Record<string, unknown>[]>;
  findFirst(args: object): Promise<Record<string, unknown> | null>;
  count(args: { where?: Record<string, unknown> }): Promise<number>;
  create(args: { data: Record<string, unknown> }): Promise<unknown>;
  update(args: {
    where: Record<string, unknown>;
    data: Record<string, unknown>;
  }): Promise<unknown>;
  delete(args: { where: Record<string, unknown> }): Promise<unknown>;
}

function delegateName(model: string): string {
  return model.charAt(0).toLowerCase() + model.slice(1);
}

function modelFor(
  metadata: DashildMetadata,
  name: string,
): ModelMetadata | undefined {
  return metadata.models.find((model) => model.name === name);
}

function runtimeDelegate(
  prisma: unknown,
  model: string,
): RuntimeDelegate | undefined {
  return (prisma as Record<string, RuntimeDelegate | undefined>)[
    delegateName(model)
  ];
}

function recordInclude(
  resource: ResourceDefinition,
  model: ModelMetadata,
): Record<string, unknown> | undefined {
  const fields = new Map(model.fields.map((field) => [field.name, field]));
  const include: Record<string, unknown> = {};

  const add = (
    name: string,
    display: string | undefined,
    allowList = false,
  ) => {
    const field = fields.get(name);
    if (field?.kind !== "object" || (field.isList && !allowList)) return;

    include[name] = {
      select:
        display && display !== "id"
          ? { id: true, [display]: true }
          : { id: true },
    };
  };

  for (const column of resource.table.columns) {
    if (column.display) add(column.field, column.display);
  }
  for (const field of resource.form.fields) {
    if (field.type === "relation") {
      add(field.field, field.display ?? "name", field.multiple === true);
    }
  }

  return Object.keys(include).length > 0 ? include : undefined;
}

/**
 * Creates the data runtime for one app.
 *
 * The package owns the query and write logic; the app owns the Prisma client,
 * the metadata, the policies and the action handlers. Every operation resolves
 * the policy first and fails closed.
 */
function actionFieldError(
  field: FieldDefinition,
  value: unknown,
  locale: Locale,
): string | undefined {
  const required = field.rules?.required ?? field.required;
  const blank =
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "");
  if (blank) {
    return required ? translate(locale, "validation.required") : undefined;
  }

  const isStringField =
    field.type === "text" ||
    field.type === "textarea" ||
    field.type === "email" ||
    field.type === "password" ||
    field.type === "date" ||
    field.type === "datetime" ||
    field.type === "select" ||
    field.type === "relation" ||
    field.type === "bytes" ||
    field.type === "json" ||
    field.type === "list";

  if (isCommonFieldType(field.type)) {
    const result = normalizeCommonField(field.type, value, field, locale);
    return result.ok
      ? undefined
      : (result.message ?? translate(locale, "validation.common"));
  }

  if (isSpecialFieldType(field.type)) {
    const result = normalizeSpecialField(field.type, value, field, locale);
    return result.ok
      ? undefined
      : (result.message ?? translate(locale, "validation.common"));
  }

  if (field.type === "boolean") {
    if (typeof value !== "boolean" && value !== "true" && value !== "false") {
      return translate(locale, "validation.boolean");
    }
    return undefined;
  }

  if (field.type === "number") {
    if (
      typeof value !== "number" &&
      typeof value !== "string"
    ) {
      return translate(locale, "validation.number");
    }
    const numeric =
      typeof value === "number" ? value : Number(String(value).trim());
    if (!Number.isFinite(numeric)) return translate(locale, "validation.number");
    const factor = 10 ** fieldScale(field);
    if (
      field.rules?.min !== undefined &&
      numeric < field.rules.min * factor
    ) {
      return translate(locale, "validation.min", { min: field.rules.min });
    }
    if (
      field.rules?.max !== undefined &&
      numeric > field.rules.max * factor
    ) {
      return translate(locale, "validation.max", { max: field.rules.max });
    }
    return undefined;
  }

  if (field.type === "list" || (field.type === "relation" && field.multiple)) {
    if (!Array.isArray(value)) {
      if (typeof value === "string") {
        try {
          const parsed = JSON.parse(value);
          if (!Array.isArray(parsed)) return translate(locale, "validation.pattern");
        } catch {
          return translate(locale, "validation.json");
        }
      } else {
        return translate(locale, "validation.pattern");
      }
    }
    return undefined;
  }

  if (field.type === "json") {
    if (typeof value === "string") {
      try {
        JSON.parse(value);
      } catch {
        return translate(locale, "validation.json");
      }
    }
    return undefined;
  }

  if (isStringField) {
    if (typeof value !== "string") {
      // relations may submit numeric ids.
      if (
        field.type === "relation" &&
        (typeof value === "number" || typeof value === "boolean")
      ) {
        return undefined;
      }
      return translate(locale, "validation.pattern");
    }
    if (
      field.type === "email" &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
    ) {
      return translate(locale, "validation.email");
    }
    if (
      field.type === "select" &&
      field.options?.length &&
      !field.options.some((option) =>
        (typeof option === "string" ? option : option.value) === value,
      )
    ) {
      return translate(locale, "validation.select");
    }
    if (field.rules?.min !== undefined && value.length < field.rules.min) {
      return translate(locale, "validation.minLength", { min: field.rules.min });
    }
    if (field.rules?.max !== undefined && value.length > field.rules.max) {
      return translate(locale, "validation.maxLength", { max: field.rules.max });
    }
    if (field.rules?.pattern) {
      try {
        if (!new RegExp(field.rules.pattern).test(value)) {
          return translate(locale, "validation.pattern");
        }
      } catch {
        return translate(locale, "validation.pattern");
      }
    }
  }
  return undefined;
}

export type ParsedActionInput =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; fieldErrors: WriteFieldErrors };

/**
 * Validates values submitted to an action against its declared `form`.
 *
 * Exported so custom server actions can reuse the exact validation `runAction`
 * applies. Unknown fields and invalid values are rejected as field errors.
 */
export function parseActionInput(
  action: ActionDefinition,
  input: Record<string, unknown> | undefined,
  locale: Locale = "en",
): ParsedActionInput {
  const fields = action.form ?? [];
  if (fields.length === 0) {
    return { ok: true, data: input ?? {} };
  }
  const values = input ?? {};
  const byName = new Map(fields.map((field) => [field.field, field]));
  const fieldErrors: WriteFieldErrors = {};
  const data: Record<string, unknown> = {};

  for (const key of Object.keys(values)) {
    if (!byName.has(key)) {
      fieldErrors[key] = [translate(locale, "validation.unknownField")];
    }
  }

  for (const field of fields) {
    const value = values[field.field];
    if (value === undefined) {
      if (field.rules?.required ?? field.required) {
        fieldErrors[field.field] = [translate(locale, "validation.required")];
      }
      continue;
    }
    const error = actionFieldError(field, value, locale);
    if (error) {
      fieldErrors[field.field] = [error];
      continue;
    }
    if (isCommonFieldType(field.type) || isSpecialFieldType(field.type)) {
      const normalized = isCommonFieldType(field.type)
        ? normalizeCommonField(field.type, value, field, locale)
        : normalizeSpecialField(field.type, value, field, locale);
      if (!normalized.ok) {
        fieldErrors[field.field] = [
          normalized.message ?? translate(locale, "validation.common"),
        ];
        continue;
      }
      data[field.field] = normalized.value ?? "";
      continue;
    }
    data[field.field] = value;
  }

  return Object.keys(fieldErrors).length > 0
    ? { ok: false, fieldErrors }
    : { ok: true, data };
}

export function createDashildRuntime<TUser extends CurrentUser>(
  options: DashboardRuntimeOptions<TUser>,
): DashboardRuntime<TUser> {
  const locale = options.locale ?? "en";
  const formatLocale = resolveFormatLocale(locale, options.formatLocale);

  function denied(): RuntimeSaveResult {
    return { ok: false, message: translate(locale, "error.denied") };
  }

  const resourceMap = new Map(
    options.resources.map((resource) => [resource.model, resource]),
  );
  const allowUnmanagedModels = options.allowUnmanagedModels === true;

  function createFallbackScopedClient(user: TUser): unknown {
    const base = options.prisma as Record<string, unknown>;
    const policyCache = new Map<string, Promise<ResolvedPolicy<TUser>>>();
    const delegateCache = new Map<string, unknown>();
    const modelByDelegate = new Map(
      options.metadata.models.map((model) => [
        model.name.charAt(0).toLowerCase() + model.name.slice(1),
        model.name,
      ]),
    );

    const policyFor = (model: string) => {
      const resource = resourceMap.get(model);
      if (!resource) {
        if (allowUnmanagedModels) return Promise.resolve(null);
        return Promise.reject(new PolicyDeniedError(model));
      }
      const cached = policyCache.get(model);
      if (cached) return cached;
      const pending = resolvePolicy(resource, options.policies, user).then(
        (result) => {
          if (!result.ok) throw new PolicyDeniedError(model);
          return result.policy;
        },
      );
      policyCache.set(model, pending);
      return pending;
    };

    const wrapDelegate = (model: string, delegate: Record<string, unknown>) =>
      new Proxy(delegate, {
        get(target, property, receiver) {
          if (typeof property !== "string") {
            return Reflect.get(target, property, receiver);
          }
          if (!SCOPED_OPERATIONS.has(property)) {
            return (..._args: unknown[]) => {
              throw new PolicyDeniedError(model);
            };
          }
          const original = Reflect.get(target, property, receiver) as (
            args?: Record<string, unknown>,
          ) => Promise<unknown>;
          return async (args?: Record<string, unknown>) => {
            const policy = await policyFor(model);
            if (!policy) return original.call(target, args);
            const current = args ?? {};
            if (!(await authorizeScopedOperation(policy, property, current))) {
              throw new PolicyDeniedError(model);
            }
            if (CREATE_OPERATIONS.has(property)) {
              return original.call(target, current);
            }
            const where =
              (current.where as Record<string, unknown> | undefined) ?? {};
            const scoped = UNIQUE_SCOPE_OPERATIONS.has(property)
              ? { ...where, ...policy.where }
              : withScope(where, policy.where);
            return original.call(target, { ...current, where: scoped });
          };
        },
      });

    return new Proxy(
      {},
      {
        get(_target, property) {
          if (property === "then") return undefined;
          if (typeof property !== "string") return undefined;
          if (property === "$transaction") {
            return async () => {
              throw new PolicyDeniedError(
                "transaction requires a Prisma client with $extends support",
              );
            };
          }
          if (property.startsWith("$")) {
            return undefined;
          }
          const model = modelByDelegate.get(property);
          if (!model) {
            if (allowUnmanagedModels) return base[property];
            throw new PolicyDeniedError(property);
          }
          const originalDelegate = base[property];
          if (!originalDelegate) return undefined;
          if (!resourceMap.has(model)) {
            if (allowUnmanagedModels) return originalDelegate;
            throw new PolicyDeniedError(model);
          }
          if (!delegateCache.has(property)) {
            delegateCache.set(
              property,
              wrapDelegate(model, originalDelegate as Record<string, unknown>),
            );
          }
          return delegateCache.get(property);
        },
      },
    );
  }

  function scopedClient(user: TUser): unknown {
    const client = options.prisma as {
      $extends?: (extension: unknown) => unknown;
    };
    if (typeof client.$extends !== "function") {
      return createFallbackScopedClient(user);
    }

    return client.$extends(
      withDashildScope({
        resources: options.resources,
        policies: options.policies,
        user,
        allowUnmanagedModels,
      }),
    );
  }

  function scopedWhere(
    client: unknown,
    where: Record<string, unknown>,
    policy: ResolvedPolicy<TUser>,
  ): Record<string, unknown> {
    return client === options.prisma
      ? withScope(where, policy.where)
      : where;
  }

  /**
   * Rejects relation ids the user cannot see under the related resource's
   * policy. Without this, `save()` would connect a row to another tenant by
   * submitting an id that never appeared in the form options.
   */
  async function validateRelationTargets(
    resource: ResourceDefinition,
    model: ModelMetadata,
    values: Record<string, unknown>,
    client: unknown,
    user: TUser,
  ): Promise<WriteFieldErrors | null> {
    const errors: WriteFieldErrors = {};

    for (const definition of resource.form.fields) {
      if (definition.type !== "relation") continue;

      const field = model.fields.find(
        (entry) =>
          entry.name === definition.field && entry.kind === "object",
      );
      if (!field) continue;

      const value =
        values[definition.field] ??
        (definition.relation ? values[definition.relation] : undefined);
      if (value === undefined || value === null || value === "") continue;

      const related = options.resources.find(
        (entry) => entry.model === field.type,
      );
      if (!related) {
        // A relation whose target has no Dashild resource cannot be verified
        // against a policy. Fail closed instead of silently allowing it.
        errors[definition.field] = [
          translate(locale, "error.relationDenied"),
        ];
        continue;
      }

      const relatedModel = modelFor(options.metadata, field.type);
      if (!relatedModel) {
        errors[definition.field] = [
          translate(locale, "error.relationDenied"),
        ];
        continue;
      }

      const policy = await resolvePolicy(related, options.policies, user);
      if (!policy.ok) {
        errors[definition.field] = [
          translate(locale, "error.relationDenied"),
        ];
        continue;
      }

      const delegate = runtimeDelegate(client, field.type);
      if (!delegate) {
        errors[definition.field] = [
          translate(locale, "error.relationDenied"),
        ];
        continue;
      }

      const idFieldMetadata = relatedModel.fields.find(
        (entry) => entry.isId,
      );
      if (!idFieldMetadata) {
        errors[definition.field] = [
          translate(locale, "error.relationDenied"),
        ];
        continue;
      }
      const idField = idFieldMetadata.name;
      const ids = field.isList
        ? (Array.isArray(value) ? value : [])
            .map((entry) => String(entry))
            .filter(Boolean)
        : [String(value)];
      if (ids.length === 0) continue;

      const rows = await delegate.findMany({
        where: withScope(
          {
            [idField]: {
              in: ids.map((id) => coerceRecordId(idFieldMetadata, id)),
            },
          },
          policy.policy.where,
        ),
        select: { [idField]: true },
      });
      const found = new Set(rows.map((row) => String(row[idField])));
      if (ids.some((id) => !found.has(id))) {
        errors[definition.field] = [
          translate(locale, "error.relationDenied"),
        ];
      }
    }

    return Object.keys(errors).length > 0 ? errors : null;
  }

  function resolve(slug: string, client: unknown = options.prisma) {
    const resource = options.resources.find(
      (entry) => entry.navigation.slug === slug,
    );
    if (!resource) return null;

    const model = modelFor(options.metadata, resource.model);
    if (!model) return null;

    const delegate = runtimeDelegate(client, resource.model);
    if (!delegate) return null;

    const idField = model.fields.find((field) => field.isId);
    if (!idField) return null;

    return { resource, model, delegate, idField };
  }

  function idFilter(
    field: FieldMetadata,
    id: string,
  ): Record<string, unknown> {
    return { [field.name]: coerceRecordId(field, id) };
  }

  /**
   * Filters relation objects returned by Prisma includes against the related
   * resource's policy. Prisma resolves includes inside the parent query, so
   * the scoped client cannot filter them; this closes that boundary.
   */
  async function sanitizeIncludedRelations(
    rows: Record<string, unknown>[],
    model: ModelMetadata,
    user: TUser,
  ): Promise<Record<string, unknown>[]> {
    if (rows.length === 0) return rows;

    const fields = new Map(model.fields.map((field) => [field.name, field]));
    const relationKeys = new Set<string>();
    for (const row of rows) {
      for (const key of Object.keys(row)) {
        if (fields.get(key)?.kind === "object") relationKeys.add(key);
      }
    }
    if (relationKeys.size === 0) return rows;

    const result = rows.map((row) => ({ ...row }));
    for (const key of relationKeys) {
      const field = fields.get(key)!;
      const relatedResource = options.resources.find(
        (entry) => entry.model === field.type,
      );
      const relatedModel = modelFor(options.metadata, field.type);
      let allowed = new Set<string>();

      if (relatedResource && relatedModel) {
        const policy = await resolvePolicy(relatedResource, options.policies, user);
        const idMeta = relatedModel.fields.find((entry) => entry.isId);
        const delegate = runtimeDelegate(options.prisma, field.type);
        if (
          policy.ok &&
          (await canPerform(policy.policy, "view")) &&
          idMeta &&
          delegate
        ) {
          const ids = new Set<string>();
          for (const row of result) {
            const value = row[key];
            const entries = Array.isArray(value)
              ? value
              : value && typeof value === "object"
                ? [value]
                : [];
            for (const entry of entries) {
              if (entry && typeof entry === "object" && "id" in entry) {
                const id = (entry as { id: unknown }).id;
                if (id !== null && id !== undefined) ids.add(String(id));
              }
            }
          }
          if (ids.size > 0) {
            try {
              const visible = await delegate.findMany({
                where: withScope(
                  {
                    [idMeta.name]: {
                      in: [...ids].map((id) => coerceRecordId(idMeta, id)),
                    },
                  },
                  policy.policy.where,
                ),
                select: { [idMeta.name]: true },
              });
              allowed = new Set(
                visible.map((row) => String(row[idMeta.name])),
              );
            } catch {
              allowed = new Set();
            }
          }
        }
      }

      for (const row of result) {
        if (!(key in row)) continue;
        const value = row[key];
        if (field.isList) {
          row[key] = Array.isArray(value)
            ? value.filter(
                (entry) =>
                  entry &&
                  typeof entry === "object" &&
                  "id" in entry &&
                  allowed.has(String((entry as { id: unknown }).id)),
              )
            : [];
        } else {
          row[key] =
            value &&
            typeof value === "object" &&
            "id" in value &&
            allowed.has(String((value as { id: unknown }).id))
              ? value
              : null;
        }
      }
    }

    return result;
  }

  async function list(
    resource: ResourceDefinition,
    raw: RawListParams,
    user: TUser,
  ): Promise<ResourceListResult> {
    const client = options.prisma;
    const model = modelFor(options.metadata, resource.model);
    const delegate = runtimeDelegate(client, resource.model);

    if (!model || !delegate) {
      throw new Error(
        `Dashild: model "${resource.model}" is not in dashild-metadata.json. Run prisma generate.`,
      );
    }

    const policy = await resolvePolicy(resource, options.policies, user);
    if (!policy.ok || !(await canPerform(policy.policy, "list"))) {
      throw new PolicyDeniedError(resource.model);
    }

    const params = normalizeListParams(resource, raw);
    const query = buildListQuery(resource, model, params, {
      timezone: options.timezone,
    });
    const where = scopedWhere(client, query.where, policy.policy);

    const [foundRows, total] = await Promise.all([
      delegate.findMany({ ...query, where }),
      delegate.count({ where }),
    ]);
    const rows = await sanitizeIncludedRelations(foundRows, model, user);

    const context = listContext(options.metadata, locale);

    return {
      rows: rows.map((row) => toDTO(row, model, resource, context)),
      total,
      params,
    };
  }

  async function record(
    resource: ResourceDefinition,
    id: string,
    user: TUser,
  ): Promise<Record<string, unknown> | null> {
    const client = options.prisma;
    const model = modelFor(options.metadata, resource.model);
    const delegate = runtimeDelegate(client, resource.model);
    const idField = model?.fields.find((field) => field.isId);

    if (!model || !delegate || !idField) {
      throw new Error(
        `Dashild: model "${resource.model}" has no delegate or primary key.`,
      );
    }

    const policy = await resolvePolicy(resource, options.policies, user);
    if (!policy.ok || !(await canPerform(policy.policy, "view"))) {
      throw new PolicyDeniedError(resource.model);
    }

    const include = recordInclude(resource, model);
    const where = scopedWhere(
      client,
      idFilter(idField, id),
      policy.policy,
    );

    let found: Record<string, unknown> | null;
    try {
      found = await delegate.findFirst({
        where,
        ...(include ? { include } : {}),
      });
    } catch (error) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code: unknown }).code)
          : undefined;
      if (code === "P2007" || code === "P2023" || code === "P2025") {
        return null;
      }
      throw error;
    }

    if (!found) return null;
    if (!(await canPerformRecord(policy.policy, "view", found))) {
      return null;
    }

    const [row] = await sanitizeIncludedRelations([found], model, user);
    if (!row) return null;

    return toDTO(
      row,
      model,
      resource,
      listContext(options.metadata, locale),
    );
  }

  async function formOptions(
    resource: ResourceDefinition,
    user: TUser,
    recordId?: string,
  ): Promise<Record<string, FormOption[]>> {
    const client = options.prisma;
    const model = modelFor(options.metadata, resource.model);
    if (!model) return {};

    const policy = await resolvePolicy(resource, options.policies, user);
    if (!policy.ok) throw new PolicyDeniedError(resource.model);

    const organizationId = policy.policy.context.organizationId;
    const result: Record<string, FormOption[]> = {};

    for (const definition of resource.form.fields) {
      const field = model.fields.find(
        (entry) => entry.name === definition.field,
      );
      if (!field) continue;

      if (isCommonFieldType(definition.type)) {
        result[definition.field] = commonFieldOptions(
          definition.type,
          definition,
          locale,
          options.timezone,
          formatLocale,
        );
        continue;
      }

      if (definition.type === "relation" && field.kind === "object") {
        const relatedModel = modelFor(options.metadata, field.type);
        const relatedResource = options.resources.find(
          (entry) => entry.model === field.type,
        );
        const delegate = runtimeDelegate(client, field.type);
        if (!relatedModel || !relatedResource || !delegate) {
          result[definition.field] = [];
          continue;
        }

        const relatedPolicy = await resolvePolicy(
          relatedResource,
          options.policies,
          user,
        );
        if (!relatedPolicy.ok || !(await canPerform(relatedPolicy.policy, "list"))) {
          result[definition.field] = [];
          continue;
        }

        const relatedHasOrganization = relatedModel.fields.some(
          (entry) => entry.name === "organizationId",
        );

        // A tenant-scoped relation needs an active organization; without one it
        // is empty. Relations in a single-tenant app list all (scoped) rows.
        if (!organizationId && (field.type === "Organization" || relatedHasOrganization)) {
          result[definition.field] = [];
          continue;
        }

        const idField = relatedModel.fields.find((entry) => entry.isId)?.name ?? "id";
        const requested = definition.display;
        const display =
          requested && relatedModel.fields.some((entry) => entry.name === requested)
            ? requested
            : relatedModel.fields.some((entry) => entry.name === "name")
              ? "name"
              : idField;

        let baseWhere: Record<string, unknown> =
          field.type === "Organization"
            ? { id: organizationId }
            : relatedHasOrganization && organizationId
              ? { organizationId }
              : {};

        if (field.isList) {
          const inverse = relatedModel.fields.find(
            (entry) =>
              entry.kind === "object" &&
              !entry.isList &&
              entry.relationName === field.relationName,
          );
          const foreignKey = inverse?.relationFromFields?.[0];
          if (foreignKey) {
            if (!recordId) {
              result[definition.field] = [];
              continue;
            }
            baseWhere = { ...baseWhere, [foreignKey]: recordId };
          }
        }

        const where = withScope(baseWhere, relatedPolicy.policy.where);
        const rows = await delegate.findMany({
          where,
          select: { [idField]: true, [display]: true },
          orderBy: { [display]: "asc" },
          take: 200,
        });

        result[definition.field] = rows.map((row) => ({
          value: String(row[idField] ?? ""),
          label: String(row[display] ?? row[idField] ?? ""),
        }));
        continue;
      }

      if (definition.type === "select" && field.kind === "enum") {
        const values =
          options.metadata.enums.find((entry) => entry.name === field.type)
            ?.values ?? [];
        result[definition.field] = values.map((value) => ({
          value,
          label: resolveLocalized(definition.optionLabels?.[value], locale, value),
        }));
      }
    }

    return result;
  }

  async function filterOptions(
    resource: ResourceDefinition,
    user: TUser,
  ): Promise<Record<string, FormOption[]>> {
    const client = options.prisma;
    const model = modelFor(options.metadata, resource.model);
    if (!model) return {};

    const policy = await resolvePolicy(resource, options.policies, user);
    if (!policy.ok) throw new PolicyDeniedError(resource.model);

    const organizationId = policy.policy.context.organizationId;
    const result: Record<string, FormOption[]> = {};

    for (const definition of resource.table.filters ?? []) {
      const field = model.fields.find(
        (entry) => entry.name === definition.field,
      );
      if (!field) continue;

      if (definition.type === "enum") {
        const values =
          options.metadata.enums.find((entry) => entry.name === field.type)
            ?.values ?? [];
        result[definition.field] = values.map((value) => ({
          value,
          label: resolveLocalized(definition.optionLabels?.[value], locale, value),
        }));
        continue;
      }

      if (definition.type !== "relation" || field.kind !== "object") continue;

      const relatedModel = modelFor(options.metadata, field.type);
      const relatedResource = options.resources.find(
        (entry) => entry.model === field.type,
      );
      const delegate = runtimeDelegate(client, field.type);
      if (!relatedModel || !relatedResource || !delegate) {
        result[definition.field] = [];
        continue;
      }

      const relatedPolicy = await resolvePolicy(
        relatedResource,
        options.policies,
        user,
      );
      if (!relatedPolicy.ok || !(await canPerform(relatedPolicy.policy, "list"))) {
        result[definition.field] = [];
        continue;
      }

      const idField =
        relatedModel.fields.find((entry) => entry.isId)?.name ?? "id";
      const requested = definition.display;
      const display =
        requested && relatedModel.fields.some((entry) => entry.name === requested)
          ? requested
          : relatedModel.fields.some((entry) => entry.name === "name")
            ? "name"
            : idField;

      const baseWhere =
        organizationId &&
        relatedModel.fields.some((entry) => entry.name === "organizationId")
          ? { organizationId }
          : {};
      const where = withScope(baseWhere, relatedPolicy.policy.where);

      try {
        const rows = (await delegate.findMany({
          where,
          select: { [idField]: true, [display]: true },
          orderBy: { [display]: "asc" },
          take: 200,
        })) as Record<string, unknown>[];

        result[definition.field] = rows.map((row) => ({
          value: String(row[idField] ?? ""),
          label: String(row[display] ?? row[idField] ?? ""),
        }));
      } catch {
        result[definition.field] = [];
      }
    }

    return result;
  }

  async function exportCsv(
    resource: ResourceDefinition,
    raw: RawListParams,
    user: TUser,
  ): Promise<RuntimeExportResult> {
    const model = modelFor(options.metadata, resource.model);
    if (!model) {
      return { ok: false, message: translate(locale, "error.resourceNotFound") };
    }

    try {
      const fields = new Map(model.fields.map((field) => [field.name, field]));
      const columns = resource.table.columns.filter(
        (column) => fields.get(column.field)?.type !== "Bytes",
      );
      const headers = columns.map((column) => column.field);
      const maxRows = 5_000;
      const pageSize = 100;
      const values: unknown[][] = [];
      let total = 0;
      let page = 1;

      while (values.length < maxRows) {
        const result = await list(
          resource,
          { ...raw, page: String(page), perPage: String(pageSize) },
          user,
        );
        total = result.total;
        for (const row of result.rows) {
          values.push(
            columns.map((column) => {
              const value = row[column.field];
              if (
                value &&
                typeof value === "object" &&
                !Array.isArray(value) &&
                "id" in value
              ) {
                return (value as { id: unknown }).id;
              }
              return value;
            }),
          );
          if (values.length >= maxRows) break;
        }
        if (values.length >= total || result.rows.length === 0) break;
        page += 1;
      }

      return {
        ok: true,
        csv: toCsv(headers, values),
        filename: `${resource.navigation.slug}-${new Date()
          .toISOString()
          .slice(0, 10)}.csv`,
        rows: values.length,
        truncated: total > values.length,
      };
    } catch (error) {
      if (error instanceof PolicyDeniedError) {
        return { ok: false, message: translate(locale, "error.denied") };
      }
      throw error;
    }
  }

  async function importCsv(
    resource: ResourceDefinition,
    csv: string,
    user: TUser,
  ): Promise<RuntimeImportResult> {
    if (csv.length > 2_000_000) {
      return { ok: false, message: "CSV is larger than 2 MB." };
    }

    const rows = parseCsv(csv);
    if (rows.length < 2) {
      return { ok: false, message: "CSV needs a header and at least one row." };
    }

    const headers = (rows[0] ?? []).map((header) => header.trim());
    const model = modelFor(options.metadata, resource.model);
    const scalarTypes = new Map(
      (model?.fields ?? []).map((field) => [field.name, field.type]),
    );
    const definitions = new Map(
      resource.form.fields.map((field) => [field.field, field]),
    );
    const columns = headers.filter((header) => definitions.has(header));

    if (columns.length === 0) {
      return {
        ok: false,
        message: "No CSV column matches a form field of this resource.",
      };
    }

    const maxRows = 1_000;
    if (rows.length - 1 > maxRows) {
      return { ok: false, message: `CSV has more than ${maxRows} rows.` };
    }

    let imported = 0;
    let failed = 0;
    const errors: { row: number; message: string }[] = [];

    for (let index = 1; index < rows.length; index += 1) {
      const row = rows[index];
      if (!row) continue;
      const values: Record<string, unknown> = {};

      for (const [columnIndex, header] of headers.entries()) {
        const definition = definitions.get(header);
        if (!definition) continue;
        const value = row[columnIndex] ?? "";
        if (value === "") continue;
        const scalar = scalarTypes.get(header);

        if (definition.type === "boolean" || scalar === "Boolean") {
          values[header] = value === "true" || value === "1";
        } else if (scalar === "Int" || scalar === "Float") {
          const number = Number(value);
          values[header] = Number.isFinite(number) ? number : value;
        } else {
          values[header] = value;
        }
      }

      const result = await save(
        { slug: resource.navigation.slug, values },
        user,
        "import",
      );

      if (result.ok) {
        imported += 1;
      } else {
        failed += 1;
        const message = result.fieldErrors
          ? Object.values(result.fieldErrors).flat().join(" ")
          : result.message ?? "Could not import the row.";
        errors.push({ row: index + 1, message });
      }
    }

    return { ok: failed === 0, imported, failed, errors };
  }

  function relationDisplay(resource: ResourceDefinition): string {
    const preferred = ["name", "title", "label", "email"];
    const column = resource.table.columns.find((entry) =>
      preferred.includes(entry.field),
    );
    return column?.field ?? resource.table.columns[0]?.field ?? "id";
  }

  function relationContext(
    parent: ResourceDefinition,
    relation: string,
  ) {
    const parentModel = modelFor(options.metadata, parent.model);
    const field = parentModel?.fields.find(
      (entry) =>
        entry.name === relation && entry.kind === "object" && entry.isList,
    );
    if (!parentModel || !field) return null;

    const child = options.resources.find(
      (entry) => entry.model === field.type,
    );
    const childModel = modelFor(options.metadata, field.type);
    if (!child || !childModel) return null;

    const inverse = childModel.fields.find(
      (entry) =>
        entry.kind === "object" &&
        !entry.isList &&
        entry.relationName === field.relationName,
    );
    const childInverse = childModel.fields.find(
      (entry) =>
        entry.kind === "object" &&
        entry.isList &&
        entry.relationName === field.relationName,
    );
    const kind = inverse ? "o2m" : "m2m";
    const parentIdField = parentModel.fields.find((entry) => entry.isId)?.name;
    const childIdField = childModel.fields.find((entry) => entry.isId);
    const foreignKey = inverse?.relationFromFields?.[0];

    if (!parentIdField || !childIdField) return null;
    if (kind === "o2m" && !foreignKey) return null;
    if (kind === "m2m" && !childInverse) return null;

    return {
      parentModel,
      field,
      child,
      childModel,
      inverse,
      childInverse,
      kind: kind as "o2m" | "m2m",
      parentIdField,
      childIdField,
      foreignKey,
    };
  }

  async function relationManagers(
    parent: ResourceDefinition,
    id: string,
    user: TUser,
  ): Promise<RelationManagerData[]> {
    const parentPolicy = await resolvePolicy(
      parent,
      options.policies,
      user,
    );
    if (!parentPolicy.ok) throw new PolicyDeniedError(parent.model);

    const result: RelationManagerData[] = [];
    const parentModel = modelFor(options.metadata, parent.model);
    const listFields =
      parentModel?.fields.filter(
        (entry) => entry.kind === "object" && entry.isList,
      ) ?? [];

    for (const field of listFields) {
      const context = relationContext(parent, field.name);
      if (!context) continue;

      const childPolicy = await resolvePolicy(
        context.child,
        options.policies,
        user,
      );
      if (!childPolicy.ok) continue;
      if (!(await canPerform(childPolicy.policy, "list"))) continue;

      const client = options.prisma;
      const delegate = runtimeDelegate(client, context.child.model);
      if (!delegate) continue;

      const relationWhere =
        context.kind === "o2m"
          ? { [context.foreignKey!]: id }
          : {
              [context.childInverse!.name]: {
                some: { [context.parentIdField]: id },
              },
            };
      const where = scopedWhere(
        client,
        relationWhere,
        childPolicy.policy,
      );
      const include = recordInclude(context.child, context.childModel);

      const foundRows = await delegate.findMany({
        where,
        take: 100,
        ...(include ? { include } : {}),
      });
      const rows = await sanitizeIncludedRelations(
        foundRows,
        context.childModel,
        user,
      );

      const childSlug = context.child.navigation.slug;
      const display = relationDisplay(context.child);
      const candidates: FormOption[] = [];

      const canAssociate =
        (await canPerform(parentPolicy.policy, "update")) &&
        (context.kind === "m2m" ||
          (Boolean(context.inverse && !context.inverse.isRequired) &&
            (await canPerform(childPolicy.policy, "update"))));
      const canDissociate =
        (await canPerform(parentPolicy.policy, "update")) &&
        (context.kind === "m2m" ||
          (context.inverse ? !context.inverse.isRequired : false));
      const canDelete = await canPerform(childPolicy.policy, "delete");

      if (canAssociate) {
        const candidateWhere =
          context.kind === "o2m"
            ? { [context.foreignKey!]: null }
            : {
                [context.childInverse!.name]: {
                  none: { [context.parentIdField]: id },
                },
              };
        const candidateRows = await delegate.findMany({
          where: scopedWhere(client, candidateWhere, childPolicy.policy),
          select: {
            [context.childIdField.name]: true,
            [display]: true,
          },
          orderBy: { [display]: "asc" },
          take: 200,
        });
        candidates.push(
          ...candidateRows.map((row) => ({
            value: String(row[context.childIdField.name] ?? ""),
            label: String(row[display] ?? row[context.childIdField.name] ?? ""),
          })),
        );
      }

      result.push({
        field: field.name,
        label: resolveLocalized(context.child.navigation.label, locale),
        kind: context.kind,
        childSlug,
        columns: context.child.table.columns,
        rows: rows.map((row) =>
          toDTO(
            row,
            context.childModel,
            context.child,
            listContext(options.metadata, locale),
          ),
        ),
        canAssociate,
        canDissociate,
        canDelete,
        candidates,
      });
    }

    return result;
  }

  async function relationAction(
    input: RelationActionInput,
    user: TUser,
  ): Promise<RuntimeSaveResult> {
    const parent = options.resources.find(
      (entry) => entry.navigation.slug === input.parentSlug,
    );
    if (!parent) {
      return { ok: false, message: translate(locale, "error.resourceNotFound") };
    }

    const context = relationContext(parent, input.relation);
    if (!context) {
      return { ok: false, message: translate(locale, "error.resourceNotFound") };
    }

    if (input.operation === "delete") {
      return remove(
        { slug: context.child.navigation.slug, id: input.childId },
        user,
      );
    }

    const parentPolicy = await resolvePolicy(parent, options.policies, user);
    if (!parentPolicy.ok) return denied();

    const childPolicy = await resolvePolicy(
      context.child,
      options.policies,
      user,
    );
    if (!childPolicy.ok) return denied();

    const parentUpdate = await canPerform(parentPolicy.policy, "update");
    const childUpdate = await canPerform(childPolicy.policy, "update");
    if (!parentUpdate) return denied();

    const parentClient = options.prisma;
    const childClient = options.prisma;
    const childDelegate = runtimeDelegate(childClient, context.child.model);
    const parentDelegate = runtimeDelegate(parentClient, parent.model);
    if (!childDelegate || !parentDelegate) return denied();

    const childWhere = scopedWhere(
      childClient,
      idFilter(context.childIdField, input.childId),
      childPolicy.policy,
    );
    const parentWhere = scopedWhere(
      parentClient,
      idFilter(
        context.parentModel.fields.find((entry) => entry.isId)!,
        input.parentId,
      ),
      parentPolicy.policy,
    );

    const parentIdField = context.parentModel.fields.find(
      (entry) => entry.isId,
    )!;
    const parentId = coerceRecordId(parentIdField, input.parentId);

    try {
      if (context.kind === "m2m") {
        if (!childUpdate) return denied();

        // The parent update is scoped; validate the child before connecting it.
        const child = await childDelegate.findFirst({
          where: childWhere,
          select: { [context.childIdField.name]: true },
        });
        if (!child) return denied();

        const relation =
          input.operation === "attach" ||
          input.operation === "associate"
            ? { connect: { id: coerceRecordId(context.childIdField, input.childId) } }
            : { disconnect: { id: coerceRecordId(context.childIdField, input.childId) } };
        await parentDelegate.update({
          where: parentWhere,
          data: { [context.field.name]: relation },
        });
      } else {
        if (!childUpdate) return denied();

        // The parent must be visible too: `parentId` is user-controlled.
        const parent = await parentDelegate.findFirst({
          where: parentWhere,
          select: { [parentIdField.name]: true },
        });
        if (!parent) return denied();

        if (
          (input.operation === "dissociate" || input.operation === "detach") &&
          context.inverse?.isRequired
        ) {
          return {
            ok: false,
            message: translate(locale, "error.write"),
          };
        }

        const childWhereForWrite =
          input.operation === "associate" || input.operation === "attach"
            ? childWhere
            : {
                ...childWhere,
                [context.foreignKey!]: parentId,
              };

        if (input.operation === "dissociate" || input.operation === "detach") {
          const child = await childDelegate.findFirst({
            where: childWhereForWrite,
            select: { [context.childIdField.name]: true },
          });
          if (!child) return denied();
        }

        await childDelegate.update({
          where: childWhereForWrite,
          data: {
            [context.foreignKey!]:
              input.operation === "associate" || input.operation === "attach"
                ? parentId
                : null,
          },
        });
      }
    } catch (error) {
      return { ok: false, ...formatPrismaError(error, locale) };
    }

    return { ok: true };
  }

  class RelationRollback extends Error {
    constructor(public readonly result: RuntimeRelationMutationResult) {
      super("relation mutation rollback");
      this.name = "RelationRollback";
    }
  }

  function resolveRelationEditor(
    parent: ResourceDefinition,
    editor: RelationEditorDefinition,
  ) {
    const parentModel = modelFor(options.metadata, parent.model);
    if (!parentModel) return null;
    const relationField = parentModel.fields.find(
      (field) =>
        field.name === editor.relation &&
        field.kind === "object" &&
        field.isList,
    );
    if (!relationField) return null;

    const pivotModelName = editor.pivotModel ?? relationField.type;
    const pivotModel = modelFor(options.metadata, pivotModelName);
    const pivotResource = options.resources.find(
      (resource) => resource.model === pivotModelName,
    );
    if (!pivotModel || !pivotResource) return null;

    const pivotParentInverse =
      pivotModel.fields.find(
        (field) =>
          field.kind === "object" &&
          !field.isList &&
          field.type === parent.model &&
          (!relationField.relationName ||
            field.relationName === relationField.relationName),
      ) ??
      pivotModel.fields.find(
        (field) =>
          field.kind === "object" &&
          !field.isList &&
          field.type === parent.model,
      );
    if (!pivotParentInverse) return null;

    const pivotChildRelation = editor.childRelation
      ? pivotModel.fields.find(
          (field) =>
            field.name === editor.childRelation &&
            field.kind === "object" &&
            !field.isList,
        )
      : pivotModel.fields.find(
          (field) =>
            field.kind === "object" &&
            !field.isList &&
            field.name !== pivotParentInverse.name &&
            field.type !== parent.model,
        ) ??
        pivotModel.fields.find(
          (field) =>
            field.kind === "object" &&
            !field.isList &&
            field.name !== pivotParentInverse.name,
        );
    if (!pivotChildRelation) return null;

    const childModel = modelFor(options.metadata, pivotChildRelation.type);
    const childResource = options.resources.find(
      (resource) => resource.model === pivotChildRelation.type,
    );
    const parentFk = pivotParentInverse.relationFromFields?.[0];
    const childFk = pivotChildRelation.relationFromFields?.[0];
    const parentIdField = parentModel.fields.find((field) => field.isId);
    const pivotIdField = pivotModel.fields.find((field) => field.isId);
    const childIdField = childModel?.fields.find((field) => field.isId);
    if (
      !childModel ||
      !childResource ||
      !parentFk ||
      !childFk ||
      !parentIdField ||
      !pivotIdField ||
      !childIdField
    ) {
      return null;
    }

    const editorFields = (editor.fields ?? []).filter((definition) => {
      const field = pivotModel.fields.find(
        (entry) => entry.name === definition.field,
      );
      return Boolean(field && field.kind !== "object");
    });
    const orderField = editor.orderBy
      ? pivotModel.fields.find((field) => field.name === editor.orderBy)
      : undefined;
    if (editor.orderBy && !orderField) return null;

    const syntheticResource: ResourceDefinition = {
      ...pivotResource,
      form: { fields: editorFields },
    };

    return {
      parent,
      parentModel,
      parentIdField,
      editor,
      pivotModel,
      pivotResource,
      pivotIdField,
      parentFk,
      pivotParentInverse,
      pivotChildRelation,
      childModel,
      childResource,
      childIdField,
      childFk,
      editorFields,
      orderField,
      syntheticResource,
    };
  }

  async function relationOperationAllowed(
    parentPolicy: ResolvedPolicy<TUser>,
    editor: RelationEditorDefinition,
    operation: RelationEditorOperation,
  ): Promise<boolean> {
    const canonical =
      operation === "attach"
        ? "create"
        : operation === "detach"
          ? "delete"
          : operation;
    const configured =
      editor.permissions?.[operation] ?? editor.permissions?.[canonical];
    if (configured) {
      const predicate = parentPolicy.can[configured];
      let allowed = predicate
        ? Boolean(await predicate(parentPolicy.context))
        : false;
      if (allowed && parentPolicy.authorize) {
        allowed = Boolean(
          await parentPolicy.authorize({
            user: parentPolicy.context.user,
            organizationId: parentPolicy.context.organizationId,
            roles: parentPolicy.context.roles,
            resource: parentPolicy.model,
            operation: configured,
          }),
        );
      }
      return allowed;
    }
    const defaultKey = `relation.${canonical}`;
    const predicate = parentPolicy.can[defaultKey];
    if (predicate) {
      let allowed = Boolean(await predicate(parentPolicy.context));
      if (allowed && parentPolicy.authorize) {
        allowed = Boolean(
          await parentPolicy.authorize({
            user: parentPolicy.context.user,
            organizationId: parentPolicy.context.organizationId,
            roles: parentPolicy.context.roles,
            resource: parentPolicy.model,
            operation: canonical,
          }),
        );
      }
      return allowed;
    }
    return canPerform(parentPolicy, "update");
  }

  async function editorCapabilities(
    parentPolicy: ResolvedPolicy<TUser>,
    editor: RelationEditorDefinition,
  ): Promise<RelationEditorCapabilities> {
    return {
      create: await relationOperationAllowed(parentPolicy, editor, "create"),
      attach: await relationOperationAllowed(parentPolicy, editor, "attach"),
      update: await relationOperationAllowed(parentPolicy, editor, "update"),
      reorder: await relationOperationAllowed(parentPolicy, editor, "reorder"),
      delete: await relationOperationAllowed(parentPolicy, editor, "delete"),
      detach: await relationOperationAllowed(parentPolicy, editor, "detach"),
    };
  }

  function relationPageNumber(value: string | number | undefined): number {
    const parsed =
      typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
    return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : 1;
  }

  function relationRowDTO(
    row: Record<string, unknown>,
    context: NonNullable<ReturnType<typeof resolveRelationEditor>>,
  ): RelationEditorRow {
    const mapping = listContext(options.metadata, locale);
    const values: Record<string, unknown> = {};
    for (const definition of context.editorFields) {
      const field = context.pivotModel.fields.find(
        (entry) => entry.name === definition.field,
      );
      if (!field) continue;
      values[definition.field] = resolveFieldMapping(field, mapping).dto(
        row[definition.field],
      );
    }
    const childEntry = row[context.pivotChildRelation.name];
    const childRecord =
      childEntry && typeof childEntry === "object"
        ? (childEntry as Record<string, unknown>)
        : null;
    const displayField = relationDisplay(context.childResource);
    const child = childRecord
      ? {
          id: (() => {
            const value = childRecord[context.childIdField.name];
            return value !== null && value !== undefined ? String(value) : "";
          })(),
          display: childRecord[displayField] ?? null,
        }
      : null;
    return {
      id: String(row[context.pivotIdField.name] ?? ""),
      childId:
        row[context.childFk] !== null && row[context.childFk] !== undefined
          ? String(row[context.childFk])
          : null,
      child: child && child.id ? child : null,
      ...(context.orderField
        ? {
            order: resolveFieldMapping(
              context.orderField,
              mapping,
            ).dto(row[context.orderField.name]),
          }
        : {}),
      values,
    };
  }

  async function relationEditor(
    parent: ResourceDefinition,
    id: string,
    relation: string,
    user: TUser,
    params: RelationEditorParams = {},
  ): Promise<RelationEditorData> {
    const editor = (parent.relations ?? []).find(
      (entry) => entry.relation === relation,
    );
    if (!editor) throw new PolicyDeniedError(parent.model);
    const context = resolveRelationEditor(parent, editor);
    if (!context) throw new PolicyDeniedError(parent.model);

    const parentPolicy = await resolvePolicy(parent, options.policies, user);
    if (!parentPolicy.ok) throw new PolicyDeniedError(parent.model);
    const pivotPolicy = await resolvePolicy(
      context.pivotResource,
      options.policies,
      user,
    );
    if (!pivotPolicy.ok) throw new PolicyDeniedError(context.pivotModel.name);
    const childPolicy = await resolvePolicy(
      context.childResource,
      options.policies,
      user,
    );

    const client = options.prisma;
    const parentDelegate = runtimeDelegate(client, parent.model);
    const pivotDelegate = runtimeDelegate(client, context.pivotModel.name);
    const childDelegate = runtimeDelegate(client, context.childModel.name);
    if (!parentDelegate || !pivotDelegate || !childDelegate) {
      throw new PolicyDeniedError(parent.model);
    }

    const parentWhere = withScope(
      {
        [context.parentIdField.name]: coerceRecordId(
          context.parentIdField,
          id,
        ),
      },
      parentPolicy.policy.where,
    );
    const parentRow = await parentDelegate.findFirst({
      where: parentWhere,
      select: { [context.parentIdField.name]: true },
    });
    if (!parentRow) throw new PolicyDeniedError(parent.model);

    const perPageDefault = Math.min(
      Math.max(editor.pageSize ?? DEFAULT_PER_PAGE, 1),
      MAX_PER_PAGE,
    );
    const perPage = Math.min(
      Math.max(
        relationPageNumber(params.perPage ?? perPageDefault),
        1,
      ),
      MAX_PER_PAGE,
    );
    const page = relationPageNumber(params.page);
    const search = params.search?.trim();

    const parentValue = coerceRecordId(context.parentIdField, id);
    const where: Record<string, unknown> = {
      [context.parentFk]: parentValue,
    };
    if (search) {
      const searchable = (editor.searchable ?? []).filter((name) => {
        const field = context.pivotModel.fields.find(
          (entry) => entry.name === name,
        );
        return field?.kind === "scalar" && field.type === "String";
      });
      if (searchable.length > 0) {
        where.OR = searchable.map((name) => ({
          [name]: { contains: search, mode: "insensitive" },
        }));
      }
    }
    const scoped = withScope(where, pivotPolicy.policy.where);
    const orderBy = context.orderField
      ? { [context.orderField.name]: "asc" as const }
      : { [context.pivotIdField.name]: "asc" as const };
    const displayField = relationDisplay(context.childResource);
    const include = {
      [context.pivotChildRelation.name]: {
        select: {
          [context.childIdField.name]: true,
          ...(displayField !== context.childIdField.name
            ? { [displayField]: true }
            : {}),
        },
      },
    };
    const [foundRows, total] = await Promise.all([
      pivotDelegate.findMany({
        where: scoped,
        include,
        orderBy,
        skip: (page - 1) * perPage,
        take: perPage,
      }),
      pivotDelegate.count({ where: scoped }),
    ]);
    const rows = await sanitizeIncludedRelations(
      foundRows,
      context.pivotModel,
      user,
    );

    const candidates: FormOption[] = [];
    if (
      childPolicy.ok &&
      (await canPerform(childPolicy.policy, "list"))
    ) {
      const childSearch = params.childSearch?.trim();
      const childWhere: Record<string, unknown> = {};
      if (childSearch) {
        childWhere[displayField] = {
          contains: childSearch,
          mode: "insensitive",
        };
      }
      const linked = await pivotDelegate.findMany({
        where: {
          [context.parentFk]: parentValue,
          [context.childFk]: { not: null },
        },
        select: { [context.childFk]: true },
      });
      const linkedIds = new Set(
        linked
          .map((row) => row[context.childFk])
          .filter((value) => value !== null && value !== undefined)
          .map((value) => String(value)),
      );
      const childRows = await childDelegate.findMany({
        where: withScope(childWhere, childPolicy.policy.where),
        select: {
          [context.childIdField.name]: true,
          [displayField]: true,
        },
        orderBy: { [displayField]: "asc" },
        take: 100,
      });
      for (const row of childRows) {
        const value = String(row[context.childIdField.name] ?? "");
        if (!value || linkedIds.has(value)) continue;
        candidates.push({
          value,
          label: String(row[displayField] ?? value),
        });
      }
    }

    let fieldOptions: Record<string, FormOption[]> = {};
    try {
      fieldOptions = await formOptions(context.syntheticResource, user);
    } catch {
      fieldOptions = {};
    }
    for (const definition of context.editorFields) {
      if (
        definition.type === "select" &&
        definition.options?.length &&
        !fieldOptions[definition.field]?.length
      ) {
        fieldOptions[definition.field] = definition.options.map((option) =>
          typeof option === "string"
            ? { value: option, label: option }
            : {
                value: option.value,
                label: resolveLocalized(
                  option.label,
                  locale,
                  option.value,
                ),
              },
        );
      }
    }

    const capabilities = await editorCapabilities(parentPolicy.policy, editor);
    const mapping = listContext(options.metadata, locale);
    return {
      relation: editor.relation,
      label: resolveLocalized(
        editor.label,
        locale,
        resolveLocalized(context.childResource.navigation.label, locale),
      ),
      pivotModel: context.pivotModel.name,
      childModel: context.childModel.name,
      childRelation: context.pivotChildRelation.name,
      fields: context.editorFields,
      fieldOptions,
      ...(context.orderField ? { orderBy: context.orderField.name } : {}),
      searchable: editor.searchable ?? [],
      search: search ?? "",
      childSearch: params.childSearch?.trim() ?? "",
      page,
      perPage,
      total,
      rows: rows.map((row) => relationRowDTO(row, context)),
      candidates,
      capabilities,
      pageSize: perPageDefault,
    };
  }

  async function relationMutation(
    input: RuntimeRelationMutationInput,
    user: TUser,
  ): Promise<RuntimeRelationMutationResult> {
    const parent = options.resources.find(
      (entry) => entry.navigation.slug === input.parentSlug,
    );
    if (!parent) {
      return { ok: false, message: translate(locale, "error.resourceNotFound") };
    }
    const editor = (parent.relations ?? []).find(
      (entry) => entry.relation === input.relation,
    );
    if (!editor) {
      return { ok: false, message: translate(locale, "error.resourceNotFound") };
    }
    const context = resolveRelationEditor(parent, editor);
    if (!context) {
      return { ok: false, message: translate(locale, "error.denied") };
    }
    if (!Array.isArray(input.changes)) {
      return { ok: false, message: translate(locale, "error.write") };
    }

    const validOperations = new Set<RelationEditorOperation>([
      "create",
      "update",
      "reorder",
      "delete",
      "attach",
      "detach",
    ]);
    for (const change of input.changes) {
      if (
        !change ||
        typeof change !== "object" ||
        !validOperations.has(change.op)
      ) {
        return { ok: false, message: translate(locale, "error.write") };
      }
    }

    const handlerKey = editor.handler ?? `${parent.model}.${editor.relation}`;
    const explicitHandler = editor.handler
      ? options.relationMutations?.[editor.handler]
      : options.relationMutations?.[handlerKey];
    if (editor.handler && !explicitHandler) {
      return { ok: false, message: translate(locale, "error.actionNoHandler", { name: editor.handler }) };
    }

    const prisma = options.prisma as {
      $transaction?: (
        callback: (tx: unknown) => Promise<unknown>,
      ) => Promise<unknown>;
    };
    if (typeof prisma.$transaction !== "function") {
      return { ok: false, message: translate(locale, "error.write") };
    }

    try {
      const result = await prisma.$transaction(async (tx) => {
        const parentPolicy = await resolvePolicy(parent, options.policies, user);
        if (!parentPolicy.ok) throw new PolicyDeniedError(parent.model);
        const pivotPolicy = await resolvePolicy(
          context.pivotResource,
          options.policies,
          user,
        );
        if (!pivotPolicy.ok) throw new PolicyDeniedError(context.pivotModel.name);
        const childPolicy = await resolvePolicy(
          context.childResource,
          options.policies,
          user,
        );
        if (!childPolicy.ok) throw new PolicyDeniedError(context.childModel.name);

        const parentDelegate = runtimeDelegate(tx, parent.model);
        const pivotDelegate = runtimeDelegate(tx, context.pivotModel.name);
        const childDelegate = runtimeDelegate(tx, context.childModel.name);
        if (!parentDelegate || !pivotDelegate || !childDelegate) {
          throw new PolicyDeniedError(parent.model);
        }

        const parentRow = await parentDelegate.findFirst({
          where: withScope(
            {
              [context.parentIdField.name]: coerceRecordId(
                context.parentIdField,
                input.parentId,
              ),
            },
            parentPolicy.policy.where,
          ),
          select: { [context.parentIdField.name]: true },
        });
        if (!parentRow) throw new PolicyDeniedError(parent.model);
        const parentValue = coerceRecordId(
          context.parentIdField,
          input.parentId,
        );

        for (const change of input.changes) {
          if (
            !(await relationOperationAllowed(
              parentPolicy.policy,
              editor,
              change.op,
            ))
          ) {
            throw new PolicyDeniedError(parent.model);
          }
          if (
            (change.op === "create" || change.op === "attach") &&
            !change.childId
          ) {
            throw new RelationRollback({
              ok: false,
              message: translate(locale, "validation.required"),
            });
          }
          if (
            change.op === "create" ||
            change.op === "attach"
          ) {
            if (!(await canPerform(childPolicy.policy, "update"))) {
              throw new PolicyDeniedError(context.childModel.name);
            }
            const child = await childDelegate.findFirst({
              where: withScope(
                {
                  [context.childIdField.name]: coerceRecordId(
                    context.childIdField,
                    String(change.childId),
                  ),
                },
                childPolicy.policy.where,
              ),
              select: { [context.childIdField.name]: true },
            });
            if (!child) throw new PolicyDeniedError(context.childModel.name);
          }
        }

        const existing = await pivotDelegate.findMany({
          where: withScope(
            {
              [context.parentFk]: parentValue,
            },
            pivotPolicy.policy.where,
          ),
          ...(context.orderField
            ? { orderBy: { [context.orderField.name]: "asc" as const } }
            : {}),
        });

        const touched = new Set<string>();
        const normalizeEditorValues = (
          values: Record<string, unknown> | undefined,
          operation: "create" | "update",
        ): { data: Record<string, unknown>; values: Record<string, unknown> } => {
          const parsed = parseWriteInput(
            context.syntheticResource,
            context.pivotModel,
            mappingContext(options.metadata, locale),
            values ?? {},
            operation,
          );
          if (!parsed.ok) {
            throw new RelationRollback({
              ok: false,
              fieldErrors: parsed.fieldErrors,
            });
          }
          return { data: parsed.data, values: parsed.values };
        };

        const loadVisiblePivot = async (id: string) => {
          const row = await pivotDelegate.findFirst({
            where: withScope(
              {
                [context.pivotIdField.name]: coerceRecordId(
                  context.pivotIdField,
                  id,
                ),
              },
              pivotPolicy.policy.where,
            ),
          });
          if (!row) throw new PolicyDeniedError(context.pivotModel.name);
          return row;
        };

        const writer: RelationMutationWriter = {
          async create({ childId, values }) {
            const childValue = coerceRecordId(context.childIdField, childId);
            const normalized = normalizeEditorValues(values, "create");
            const authValues = {
              ...normalized.values,
              [context.parentFk]: parentValue,
              [context.childFk]: childValue,
              [context.pivotChildRelation.name]: childId,
            };
            if (!(await canPerform(pivotPolicy.policy, "create", authValues))) {
              throw new PolicyDeniedError(context.pivotModel.name);
            }
            const created = (await pivotDelegate.create({
              data: {
                ...normalized.data,
                [context.parentFk]: parentValue,
                [context.childFk]: childValue,
              },
            })) as Record<string, unknown>;
            const createdId = created?.[context.pivotIdField.name];
            if (createdId !== undefined && createdId !== null) {
              touched.add(String(createdId));
            }
            return created ?? {};
          },
          async update({ id, values }) {
            const existingRow = await loadVisiblePivot(id);
            const normalized = normalizeEditorValues(values, "update");
            const finalValues = { ...existingRow, ...normalized.values };
            if (
              !(await canPerform(
                pivotPolicy.policy,
                "update",
                finalValues,
                existingRow,
              )) ||
              (pivotPolicy.policy.canRecord.update &&
                !(await pivotPolicy.policy.canRecord.update(
                  pivotPolicy.policy.context,
                  existingRow,
                )))
            ) {
              throw new PolicyDeniedError(context.pivotModel.name);
            }
            const updated = (await pivotDelegate.update({
              where: withScope(
                {
                  [context.pivotIdField.name]: coerceRecordId(
                    context.pivotIdField,
                    id,
                  ),
                },
                pivotPolicy.policy.where,
              ),
              data: normalized.data,
            })) as Record<string, unknown>;
            touched.add(String(id));
            return updated ?? {};
          },
          async delete({ id }) {
            const existingRow = await loadVisiblePivot(id);
            if (
              !(await canPerform(pivotPolicy.policy, "delete", undefined, existingRow)) ||
              (pivotPolicy.policy.canRecord.delete &&
                !(await pivotPolicy.policy.canRecord.delete(
                  pivotPolicy.policy.context,
                  existingRow,
                )))
            ) {
              throw new PolicyDeniedError(context.pivotModel.name);
            }
            await pivotDelegate.delete({
              where: withScope(
                {
                  [context.pivotIdField.name]: coerceRecordId(
                    context.pivotIdField,
                    id,
                  ),
                },
                pivotPolicy.policy.where,
              ),
            });
          },
          async reorder({ ids }) {
            if (!context.orderField) {
              throw new RelationRollback({
                ok: false,
                message: translate(locale, "error.write"),
              });
            }
            const unique = [...new Set(ids)];
            if (unique.length !== ids.length) {
              throw new RelationRollback({
                ok: false,
                message: translate(locale, "error.write"),
              });
            }
            const rows = await pivotDelegate.findMany({
              where: withScope(
                {
                  [context.parentFk]: parentValue,
                  [context.pivotIdField.name]: {
                    in: unique.map((entry) =>
                      coerceRecordId(context.pivotIdField, entry),
                    ),
                  },
                },
                pivotPolicy.policy.where,
              ),
            });
            if (rows.length !== unique.length) {
              throw new PolicyDeniedError(context.pivotModel.name);
            }
            const byId = new Map(
              rows.map((row) => [String(row[context.pivotIdField.name]), row]),
            );
            for (const [index, id] of unique.entries()) {
              const row = byId.get(id);
              if (!row) throw new PolicyDeniedError(context.pivotModel.name);
              const finalValues = {
                ...row,
                [context.orderField.name]: index,
              };
              if (
                !(await canPerform(pivotPolicy.policy, "update", finalValues))
              ) {
                throw new PolicyDeniedError(context.pivotModel.name);
              }
              await pivotDelegate.update({
                where: withScope(
                  {
                    [context.pivotIdField.name]: coerceRecordId(
                      context.pivotIdField,
                      id,
                    ),
                  },
                  pivotPolicy.policy.where,
                ),
                data: { [context.orderField.name]: index },
              });
              touched.add(id);
            }
          },
        };

        const defaultHandler: RelationMutationHandler<TUser> = async (
          handlerInput,
        ) => {
          for (const change of handlerInput.plan) {
            if (change.op === "create" || change.op === "attach") {
              await handlerInput.writer.create({
                childId: String(change.childId ?? ""),
                values: change.values ?? {},
              });
            } else if (change.op === "update") {
              if (!change.id) {
                throw new RelationRollback({
                  ok: false,
                  message: translate(locale, "validation.required"),
                });
              }
              await handlerInput.writer.update({
                id: change.id,
                values: change.values ?? {},
              });
            } else if (change.op === "delete" || change.op === "detach") {
              if (!change.id) {
                throw new RelationRollback({
                  ok: false,
                  message: translate(locale, "validation.required"),
                });
              }
              await handlerInput.writer.delete({ id: change.id });
            } else if (change.op === "reorder") {
              if (!Array.isArray(change.ids)) {
                throw new RelationRollback({
                  ok: false,
                  message: translate(locale, "error.write"),
                });
              }
              await handlerInput.writer.reorder({ ids: change.ids });
            }
          }
          return { ok: true };
        };

        const handler = explicitHandler ?? defaultHandler;
        const mutationContext: RelationMutationContext<TUser> = {
          user,
          organizationId: parentPolicy.policy.context.organizationId,
          roles: parentPolicy.policy.context.roles,
          locale,
          formatLocale,
          tx,
        };
        const outcome = await handler({
          parent: {
            resource: parent,
            model: parent.model,
            id: input.parentId,
          },
          editor,
          existing,
          plan: input.changes,
          context: mutationContext,
          writer,
        });
        if (!outcome || outcome.ok !== true) {
          throw new RelationRollback(
            outcome && typeof outcome === "object"
              ? { ...outcome, ok: false }
              : {
                  ok: false,
                  message: translate(locale, "error.write"),
                },
          );
        }

        if (touched.size > 0) {
          const visible = await pivotDelegate.findMany({
            where: withScope(
              {
                [context.parentFk]: parentValue,
                [context.pivotIdField.name]: {
                  in: [...touched].map((entry) =>
                    coerceRecordId(context.pivotIdField, entry),
                  ),
                },
              },
              pivotPolicy.policy.where,
            ),
            select: { [context.pivotIdField.name]: true },
          });
          if (visible.length !== touched.size) {
            throw new PolicyDeniedError(context.pivotModel.name);
          }
        }

        return {
          ok: true,
          ...(outcome.fieldErrors ? { fieldErrors: outcome.fieldErrors } : {}),
          ...(outcome.rowErrors ? { rowErrors: outcome.rowErrors } : {}),
          ...(outcome.message ? { message: outcome.message } : {}),
        } satisfies RuntimeRelationMutationResult;
      });

      return result as RuntimeRelationMutationResult;
    } catch (error) {
      if (error instanceof RelationRollback) return error.result;
      if (error instanceof PolicyDeniedError) {
        return { ok: false, message: translate(locale, "error.denied") };
      }
      return {
        ok: false,
        message:
          error instanceof Error && error.message
            ? error.message
            : translate(locale, "error.write"),
      };
    }
  }

  async function relationImportCsv(
    parent: ResourceDefinition,
    id: string,
    relation: string,
    csv: string,
    user: TUser,
  ): Promise<RuntimeImportResult> {
    if (csv.length > 2_000_000) {
      return { ok: false, message: "CSV is larger than 2 MB." };
    }
    const editor = (parent.relations ?? []).find(
      (entry) => entry.relation === relation,
    );
    if (!editor) {
      return { ok: false, message: translate(locale, "error.resourceNotFound") };
    }
    const context = resolveRelationEditor(parent, editor);
    if (!context) {
      return { ok: false, message: translate(locale, "error.denied") };
    }
    const rows = parseCsv(csv);
    if (rows.length < 2) {
      return { ok: false, message: "CSV needs a header and at least one row." };
    }
    const headers = (rows[0] ?? []).map((header) => header.trim());
    const childHeader = headers.includes("childId")
      ? "childId"
      : headers.includes(context.pivotChildRelation.name)
        ? context.pivotChildRelation.name
        : undefined;
    if (!childHeader) {
      return {
        ok: false,
        message: "CSV needs a childId column (or the child relation field name).",
      };
    }
    const fieldNames = new Set(context.editorFields.map((field) => field.field));
    if (rows.length - 1 > 1000) {
      return { ok: false, message: "CSV has more than 1000 rows." };
    }
    const changes: RelationPlanChange[] = [];
    const errors: { row: number; message: string }[] = [];
    for (let index = 1; index < rows.length; index += 1) {
      const row = rows[index];
      if (!row || row.every((cell) => cell.trim() === "")) continue;
      const values: Record<string, unknown> = {};
      let childId = "";
      for (const [columnIndex, header] of headers.entries()) {
        const cell = row[columnIndex] ?? "";
        if (header === childHeader) {
          childId = cell.trim();
          continue;
        }
        if (!fieldNames.has(header)) continue;
        if (cell === "") continue;
        values[header] = cell;
      }
      if (!childId) {
        errors.push({ row: index + 1, message: "Missing childId." });
        continue;
      }
      changes.push({ op: "create", childId, values });
    }
    if (errors.length > 0) {
      return {
        ok: false,
        imported: 0,
        failed: errors.length,
        errors,
      };
    }
    if (changes.length === 0) {
      return { ok: true, imported: 0, failed: 0, errors: [] };
    }
    const result = await relationMutation(
      {
        parentSlug: parent.navigation.slug,
        parentId: id,
        relation,
        changes,
      },
      user,
    );
    if (!result.ok) {
      return {
        ok: false,
        imported: 0,
        failed: changes.length,
        errors: [
          {
            row: 0,
            message:
              result.message ??
              Object.values(result.fieldErrors ?? {}).flat().join(" "),
          },
        ],
      };
    }
    return { ok: true, imported: changes.length, failed: 0, errors: [] };
  }

  async function save(
    input: { slug: string; id?: string; values: Record<string, unknown> },
    user: TUser,
    modeOverride?: WriteHookMode,
  ): Promise<RuntimeSaveResult> {
    const client = options.prisma;
    const writeClient = scopedClient(user);
    const context = resolve(input.slug, client);
    if (!context) {
      return { ok: false, message: translate(locale, "error.resourceNotFound") };
    }

    const { resource, model, delegate, idField } = context;
    const operation = input.id ? "update" : "create";
    const mode: WriteHookMode = modeOverride ?? operation;

    const resolved = await resolvePolicy(resource, options.policies, user);
    if (!resolved.ok) return denied();

    let values: Record<string, unknown> = { ...input.values };
    const beforeSave = options.hooks?.[resource.model]?.beforeSave;
    if (beforeSave) {
      const hookValues = { ...values };
      let outcome: SaveHookResult;
      try {
        outcome = await beforeSave({
          resource,
          user,
          db: writeClient,
          values: hookValues,
          mode,
          ...(input.id ? { id: input.id } : {}),
        });
      } catch (error) {
        return {
          ok: false,
          fieldErrors: {},
          message:
            error instanceof Error ? error.message : translate(locale, "error.write"),
        };
      }

      if (outcome && typeof outcome === "object") {
        const candidate = outcome as Record<string, unknown>;
        const isDecision =
          "ok" in candidate ||
          "values" in candidate ||
          "fieldErrors" in candidate ||
          "message" in candidate;
        if (isDecision) {
          if (
            candidate.ok === false ||
            candidate.fieldErrors !== undefined ||
            (candidate.message !== undefined && candidate.ok !== true)
          ) {
            return {
              ok: false,
              fieldErrors: (candidate.fieldErrors as WriteFieldErrors) ?? {},
              ...(typeof candidate.message === "string"
                ? { message: candidate.message }
                : {}),
            };
          }
          if (candidate.values && typeof candidate.values === "object") {
            values = candidate.values as Record<string, unknown>;
          }
        } else {
          values = outcome as Record<string, unknown>;
        }
      } else if (outcome === undefined || outcome === null) {
        values = hookValues;
      }
    }

    const parsed = parseWriteInput(
      resource,
      model,
      mappingContext(options.metadata, locale),
      values,
      operation,
    );

    if (!parsed.ok) return { ok: false, fieldErrors: parsed.fieldErrors };

    let existingRecord: Record<string, unknown> | undefined;
    if (operation === "update") {
      const existing = await delegate.findFirst({
        where: scopedWhere(
          client,
          idFilter(idField, input.id as string),
          resolved.policy,
        ),
      });
      if (!existing) {
        return { ok: false, message: translate(locale, "error.notFound") };
      }
      existingRecord = existing;
    }

    // Authorize the final normalized values that will be persisted, after
    // hooks and structural normalization, not the raw payload.
    if (operation === "update" && existingRecord) {
      if (
        !(await canPerformRecord(
          resolved.policy,
          "update",
          existingRecord,
          parsed.values,
        ))
      ) {
        return denied();
      }
    } else if (!(await canPerform(resolved.policy, operation, parsed.values))) {
      return denied();
    }

    const relationErrors = await validateRelationTargets(
      resource,
      model,
      parsed.values,
      client,
      user,
    );
    if (relationErrors) return { ok: false, fieldErrors: relationErrors };

    try {
      if (operation === "create") {
        await delegate.create({ data: parsed.data });
      } else {
        await delegate.update({
          where: scopedWhere(
            client,
            idFilter(idField, input.id as string),
            resolved.policy,
          ),
          data: parsed.data,
        });
      }
    } catch (error) {
      return { ok: false, ...formatPrismaError(error, locale) };
    }

    return { ok: true };
  }

  async function remove(
    input: { slug: string; id: string },
    user: TUser,
  ): Promise<RuntimeSaveResult> {
    const client = options.prisma;
    const writeClient = scopedClient(user);
    const context = resolve(input.slug, client);
    if (!context) {
      return { ok: false, message: translate(locale, "error.resourceNotFound") };
    }

    const { resource, delegate, idField } = context;

    const resolved = await resolvePolicy(resource, options.policies, user);
    if (!resolved.ok) return denied();
    const existing = await delegate.findFirst({
      where: scopedWhere(
        client,
        idFilter(idField, input.id),
        resolved.policy,
      ),
    });
    if (!existing) {
      return { ok: false, message: translate(locale, "error.notFound") };
    }
    if (!(await canPerformRecord(resolved.policy, "delete", existing))) {
      return denied();
    }

    const beforeDelete = options.hooks?.[resource.model]?.beforeDelete;
    if (beforeDelete) {
      try {
        const outcome = await beforeDelete({
          resource,
          user,
          db: writeClient,
          id: input.id,
          mode: "delete",
        });
        if (outcome && typeof outcome === "object") {
          if (
            outcome.ok === false ||
            outcome.fieldErrors !== undefined ||
            (outcome.message !== undefined && outcome.ok !== true)
          ) {
            return {
              ok: false,
              fieldErrors: (outcome.fieldErrors as WriteFieldErrors) ?? {},
              ...(typeof outcome.message === "string"
                ? { message: outcome.message }
                : {}),
            };
          }
        }
      } catch (error) {
        return {
          ok: false,
          fieldErrors: {},
          message:
            error instanceof Error ? error.message : translate(locale, "error.write"),
        };
      }
    }

    try {
      await delegate.delete({
        where: scopedWhere(
          client,
          idFilter(idField, input.id),
          resolved.policy,
        ),
      });
    } catch (error) {
      return { ok: false, ...formatPrismaError(error, locale) };
    }

    return { ok: true };
  }

  async function runAction(
    input: RuntimeActionInput,
    user: TUser,
  ): Promise<RuntimeActionResult> {
    const client = options.prisma;
    const actionClient = scopedClient(user);
    const context = resolve(input.slug, client);
    if (!context) {
      return { ok: false, message: translate(locale, "error.resourceNotFound") };
    }

    const { resource } = context;

    const resolved = await resolvePolicy(resource, options.policies, user);
    if (!resolved.ok) return denied();

    const action = findAction(resource, input.name, locale);
    if (!action) {
      return {
        ok: false,
        message: translate(locale, "error.actionNotDeclared", {
          name: input.name,
        }),
      };
    }

    let actionValues = input.values;
    if (action.form?.length) {
      const parsedValues = parseActionInput(action, input.values, locale);
      if (!parsedValues.ok) {
        return { ok: false, fieldErrors: parsedValues.fieldErrors };
      }
      actionValues = parsedValues.data;
    }

    if (!(await canRunAction(resolved.policy, action, actionValues))) {
      return denied();
    }

    const handler = options.actions?.[resource.model]?.[input.name];
    if (!handler) {
      return {
        ok: false,
        message: translate(locale, "error.actionNoHandler", {
          name: input.name,
        }),
      };
    }

    try {
      return await handler({
        resource,
        user,
        id: input.id,
        values: actionValues,
        data: input.data ?? action.data,
        organizationId: resolved.policy.context.organizationId,
        roles: resolved.policy.context.roles,
        db: actionClient,
      });
    } catch {
      return { ok: false, message: translate(locale, "error.actionFailed") };
    }
  }

  async function loadWidgetPreferences(
    user: TUser,
    adapter: WidgetPreferencesAdapter<TUser>,
  ): Promise<WidgetPreferences | null> {
    if (adapter.jsonField) {
      const store = adapter.jsonField;
      const delegate = runtimeDelegate(options.prisma, store.model);
      if (!delegate) {
        throw new Error(
          `Widget preferences model "${store.model}" is not available.`,
        );
      }
      if (!user.id) {
        throw new Error("Widget preferences need an authenticated user id.");
      }
      const row = await delegate.findFirst({
        where: { [store.userField]: user.id },
        select: { [store.field]: true },
      });
      if (!row || typeof row !== "object") return null;
      return normalizeWidgetPreferences(
        (row as Record<string, unknown>)[store.field],
      );
    }
    const loaded = await adapter.load({ user, db: scopedClient(user) });
    return normalizeWidgetPreferences(loaded);
  }

  async function saveWidgetPreferences(
    user: TUser,
    adapter: WidgetPreferencesAdapter<TUser>,
    preferences: WidgetPreferences,
  ): Promise<void> {
    if (adapter.jsonField) {
      const store = adapter.jsonField;
      const delegate = runtimeDelegate(options.prisma, store.model);
      if (!delegate) {
        throw new Error(
          `Widget preferences model "${store.model}" is not available.`,
        );
      }
      if (!user.id) {
        throw new Error("Widget preferences need an authenticated user id.");
      }
      const normalized = normalizeWidgetPreferences(preferences) ?? {};
      await delegate.update({
        where: { [store.userField]: user.id },
        data: { [store.field]: normalized },
      });
      return;
    }
    if (!adapter.save) {
      throw new Error("Widget preferences adapter has no save handler.");
    }
    const normalized = normalizeWidgetPreferences(preferences) ?? {};
    await adapter.save({
      user,
      db: scopedClient(user),
      preferences: normalized,
    });
  }

  return {
    list,
    record,
    formOptions,
    filterOptions,
    exportCsv,
    importCsv,
    save,
    remove,
    runAction,
    relationManagers,
    relationAction,
    relationEditor,
    relationMutation,
    relationImportCsv,
    client: scopedClient,
    loadWidgetPreferences,
    saveWidgetPreferences,
    withLocale(nextLocale?: Locale, nextFormatLocale?: string) {
      const viewLocale = nextLocale ?? locale;
      return createDashildRuntime({
        ...options,
        locale: viewLocale,
        formatLocale: resolveFormatLocale(
          viewLocale,
          nextFormatLocale ?? options.formatLocale,
        ),
      });
    },
  };
}

export {
  stripeActionHandler,
  type StripeActionOptions,
} from "./stripe-action.js";

import type { FieldDefinition } from "@dashild/core";

import { toMajorUnits, unitScale } from "../units.js";

export type FormMode = "create" | "edit";

export function valuesEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((entry, index) => valuesEqual(entry, right[index]))
    );
  }
  if (
    left &&
    right &&
    typeof left === "object" &&
    typeof right === "object" &&
    !Array.isArray(left) &&
    !Array.isArray(right)
  ) {
    const leftEntries = Object.entries(left as Record<string, unknown>);
    const rightEntries = Object.entries(right as Record<string, unknown>);
    if (leftEntries.length !== rightEntries.length) return false;
    return leftEntries.every(
      ([key, value]) =>
        key in (right as Record<string, unknown>) &&
        valuesEqual(value, (right as Record<string, unknown>)[key]),
    );
  }
  return false;
}

function dateParts(
  date: Date,
  timezone: string | undefined,
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  if (timezone) {
    try {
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
    } catch {
      // Invalid timezone falls back to the local date parts.
    }
  }
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
    second: date.getSeconds(),
  };
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0");
}

/** Formats a stored datetime as a `datetime-local` value with seconds. */
export function formatDateTimeLocal(
  value: unknown,
  timezone?: string,
): string {
  if (value === null || value === undefined || value === "") return "";
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) {
    return typeof value === "string" ? value : "";
  }
  const parts = dateParts(date, timezone);
  return `${pad(parts.year, 4)}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}:${pad(parts.second)}`;
}

/**
 * Converts a `datetime-local` wall time in the panel timezone back to ISO UTC.
 * Invalid or empty input is returned unchanged for the server schema to flag.
 */
export function parseDateTimeLocal(
  value: unknown,
  timezone?: string,
): unknown {
  if (typeof value !== "string" || value.trim() === "") return value;
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(
      value.trim(),
    );
  if (!match) return value;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? 0);
  const wall = Date.UTC(year, month - 1, day, hour, minute, second, 0);

  if (!timezone) {
    return new Date(year, month - 1, day, hour, minute, second, 0).toISOString();
  }

  let instant = wall;
  for (let iteration = 0; iteration < 4; iteration += 1) {
    const parts = dateParts(new Date(instant), timezone);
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
    const next = wall - offset;
    if (next === instant) break;
    instant = next;
  }
  return new Date(instant).toISOString();
}

function relationId(entry: unknown): string {
  if (entry && typeof entry === "object" && "id" in entry) {
    return String((entry as { id: unknown }).id ?? "");
  }
  return entry === null || entry === undefined ? "" : String(entry);
}

/**
 * Initial form value. `field.default` is applied only on create; editing a
 * stored null/undefined never materializes a default over the record.
 */
export function initialFormValue(
  field: FieldDefinition,
  value: unknown,
  mode: FormMode = "create",
  timezone?: string,
): unknown {
  let current = value;
  if (mode === "create" && current === undefined) {
    current = field.default;
  }

  if (field.type === "boolean") {
    if (current === undefined || current === null) {
      if (mode === "create" && !field.tristate) return false;
      return null;
    }
    return Boolean(current);
  }

  if (field.type === "relation" && field.multiple) {
    if (!Array.isArray(current)) return [];
    return current.map(relationId).filter(Boolean);
  }

  if (field.type === "relation") {
    if (Array.isArray(current)) return relationId(current[0]);
    if (current === null || current === undefined) return "";
    return current && typeof current === "object"
      ? relationId(current)
      : String(current);
  }

  const numericScale = field.type === "number" ? unitScale(field) : 0;
  if (numericScale > 0) {
    if (current === null || current === undefined || current === "") return "";
    return toMajorUnits(current, numericScale);
  }

  if (field.type === "json") {
    if (current === null || current === undefined || current === "") return "";
    if (typeof current === "string") return current;
    return JSON.stringify(current, null, 2);
  }

  if (field.type === "datetime") {
    return formatDateTimeLocal(current, timezone);
  }

  if (field.type === "date") {
    if (current === null || current === undefined || current === "") return "";
    if (current instanceof Date) return current.toISOString().slice(0, 10);
    return String(current).slice(0, 10);
  }

  if (current === null || current === undefined) return "";
  return String(current);
}

/**
 * Produces the payload for save: all declared values on create, or only the
 * fields whose form value changed on edit. Datetime values are converted from
 * wall time to ISO UTC using the panel timezone.
 */
export function prepareSubmitValues(
  fields: readonly FieldDefinition[],
  parsed: Record<string, unknown>,
  rawCurrent: Record<string, unknown>,
  initial: Record<string, unknown>,
  mode: FormMode,
  timezone?: string,
  submitMode: "patch" | "full" = mode === "edit" ? "patch" : "full",
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const field of fields) {
    if (submitMode === "patch" && mode === "edit") {
      if (valuesEqual(rawCurrent[field.field], initial[field.field])) {
        continue;
      }
    }
    let value = parsed[field.field];
    if (value === undefined) continue;
    if (field.type === "datetime" && typeof value === "string") {
      value = parseDateTimeLocal(value, timezone);
    }
    result[field.field] = value;
  }
  return result;
}

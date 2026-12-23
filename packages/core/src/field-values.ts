import { translate, type Locale } from "./messages.js";
import type { FieldDefinition } from "./index.js";

/** Dedicated scalar field types with their own normalization rules. */
export type SpecialFieldType = "color" | "time" | "url";

export interface FieldValueResult {
  ok: boolean;
  value?: string;
  message?: string;
}

export function isSpecialFieldType(type: string): type is SpecialFieldType {
  return type === "color" || type === "time" || type === "url";
}

/**
 * Normalizes a color to uppercase hex.
 *
 * Accepts an optional `#`, expands `#RGB`/`#RGBA` and stores `#RRGGBB`
 * (or `#RRGGBBAA` when alpha is present and allowed).
 */
export function normalizeColor(
  value: unknown,
  options: Pick<FieldDefinition, "allowAlpha"> = {},
  locale: Locale = "en",
): FieldValueResult {
  const allowAlpha = options.allowAlpha === true;
  const message = translate(
    locale,
    allowAlpha ? "validation.colorAlpha" : "validation.color",
  );

  if (value === null || value === undefined) return { ok: true, value: "" };
  if (typeof value !== "string" && typeof value !== "number") {
    return { ok: false, message };
  }
  const raw = String(value).trim();
  if (!raw) return { ok: true, value: "" };

  let hex = raw.startsWith("#") ? raw.slice(1) : raw;
  if (!/^[0-9a-fA-F]+$/.test(hex)) return { ok: false, message };

  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((digit) => digit + digit)
      .join("");
  } else if (hex.length === 4) {
    if (!allowAlpha) return { ok: false, message };
    hex = hex
      .split("")
      .map((digit) => digit + digit)
      .join("");
  } else if (hex.length === 6) {
    // Already RRGGBB.
  } else if (hex.length === 8) {
    if (!allowAlpha) return { ok: false, message };
  } else {
    return { ok: false, message };
  }

  return { ok: true, value: `#${hex.toUpperCase()}` };
}

/**
 * Normalizes a civil time string (`HH:mm`, or `HH:mm:ss` with `withSeconds`).
 *
 * `allowEndOfDay` accepts `24:00` (or `24:00:00`) as the end of the day.
 */
export function normalizeTime(
  value: unknown,
  options: Pick<FieldDefinition, "withSeconds" | "allowEndOfDay"> = {},
  locale: Locale = "en",
): FieldValueResult {
  const withSeconds = options.withSeconds === true;
  const message = translate(
    locale,
    withSeconds ? "validation.timeSeconds" : "validation.time",
  );

  if (value === null || value === undefined) return { ok: true, value: "" };
  if (typeof value !== "string") return { ok: false, message };
  const raw = value.trim();
  if (!raw) return { ok: true, value: "" };

  if (!withSeconds) {
    if (raw === "24:00" && options.allowEndOfDay === true) {
      return { ok: true, value: raw };
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(raw)) {
      return { ok: false, message };
    }
    return { ok: true, value: raw };
  }

  if (raw === "24:00:00" && options.allowEndOfDay === true) {
    return { ok: true, value: raw };
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(raw)) {
    return { ok: false, message };
  }
  return { ok: true, value: raw };
}

/**
 * Normalizes an http(s) URL, optionally allowing same-origin relative paths
 * that start with a single `/`. The original casing/path is preserved.
 */
export function normalizeUrl(
  value: unknown,
  options: Pick<FieldDefinition, "allowRelative"> = {},
  locale: Locale = "en",
): FieldValueResult {
  const message = translate(
    locale,
    options.allowRelative ? "validation.urlRelative" : "validation.url",
  );

  if (value === null || value === undefined) return { ok: true, value: "" };
  if (typeof value !== "string") return { ok: false, message };
  const raw = value.trim();
  if (!raw) return { ok: true, value: "" };

  if (/[\u0000-\u001f\u007f\s]/.test(raw)) {
    return { ok: false, message };
  }

  if (raw.startsWith("/")) {
    if (
      options.allowRelative !== true ||
      raw.startsWith("//") ||
      raw.includes("\\")
    ) {
      return { ok: false, message };
    }
    try {
      const parsed = new URL(raw, "http://dashild.local");
      if (parsed.origin !== "http://dashild.local") {
        return { ok: false, message };
      }
    } catch {
      return { ok: false, message };
    }
    return { ok: true, value: raw };
  }

  try {
    const parsed = new URL(raw);
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      !parsed.hostname
    ) {
      return { ok: false, message };
    }
  } catch {
    return { ok: false, message };
  }
  return { ok: true, value: raw };
}

export function normalizeSpecialField(
  type: SpecialFieldType,
  value: unknown,
  field: Pick<FieldDefinition, "allowAlpha" | "withSeconds" | "allowEndOfDay" | "allowRelative">,
  locale: Locale = "en",
): FieldValueResult {
  switch (type) {
    case "color":
      return normalizeColor(value, field, locale);
    case "time":
      return normalizeTime(value, field, locale);
    case "url":
      return normalizeUrl(value, field, locale);
  }
}

/** True when a non-empty value is safe to render as an anchor href. */
export function isLinkableUrl(value: unknown): boolean {
  const result = normalizeUrl(value, { allowRelative: true }, "en");
  return result.ok && Boolean(result.value);
}

/**
 * Converts `HH:mm` / `HH:mm:ss` (and `24:00` / `24:00:00`) to minutes.
 * Seconds contribute a fractional minute. Returns `null` when invalid.
 */
export function timeToMinutes(value: string): number | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(raw);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] === undefined ? 0 : Number(match[3]);
  if (hours === 24) {
    return minutes === 0 && seconds === 0 ? 1440 : null;
  }
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  return hours * 60 + minutes + seconds / 60;
}

/**
 * Converts minutes since midnight to `HH:mm`, or `HH:mm:ss` when requested.
 * Returns `null` outside 0..1440, or when seconds are requested off and the
 * value has a seconds remainder.
 */
export function minutesToTime(
  totalMinutes: number,
  options: { withSeconds?: boolean } = {},
): string | null {
  if (!Number.isFinite(totalMinutes)) return null;
  const totalSeconds = Math.round(totalMinutes * 60);
  if (totalSeconds < 0 || totalSeconds > 24 * 60 * 60) return null;
  if (options.withSeconds !== true && totalSeconds % 60 !== 0) return null;
  if (totalSeconds === 24 * 60 * 60) {
    return options.withSeconds === true ? "24:00:00" : "24:00";
  }
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const base = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  return options.withSeconds === true
    ? `${base}:${String(seconds).padStart(2, "0")}`
    : base;
}

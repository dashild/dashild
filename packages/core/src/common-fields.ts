import { parsePhoneNumberFromString, getCountries, getCountryCallingCode, isSupportedCountry } from "libphonenumber-js/min";

import { translate, type Locale } from "./messages.js";
import type { ActionDefinition, FieldDefinition } from "./index.js";

export type CommonFieldType = "locale" | "timezone" | "country" | "phone";

export interface CommonFieldOption {
  value: string;
  label: string;
  group?: string;
}

export interface CommonFieldResult {
  ok: boolean;
  value?: string;
  message?: string;
}

export const COMMON_LOCALES: readonly string[] = [
  "en-US",
  "en-GB",
  "en-AU",
  "en-CA",
  "en-IE",
  "en-NZ",
  "en-IN",
  "en-SG",
  "en-ZA",
  "es-ES",
  "es-MX",
  "es-AR",
  "es-CO",
  "es-CL",
  "es-PE",
  "es-US",
  "es-UY",
  "es-PY",
  "es-BO",
  "es-EC",
  "es-VE",
  "es-CR",
  "es-GT",
  "es-HN",
  "es-NI",
  "es-PA",
  "es-SV",
  "es-DO",
  "es-PR",
  "es-CU",
  "fr-FR",
  "fr-CA",
  "fr-BE",
  "fr-CH",
  "fr-LU",
  "de-DE",
  "de-AT",
  "de-CH",
  "it-IT",
  "it-CH",
  "pt-BR",
  "pt-PT",
  "nl-NL",
  "nl-BE",
  "ca-ES",
  "eu-ES",
  "gl-ES",
  "sv-SE",
  "da-DK",
  "nb-NO",
  "fi-FI",
  "is-IS",
  "pl-PL",
  "cs-CZ",
  "sk-SK",
  "hu-HU",
  "ro-RO",
  "bg-BG",
  "el-GR",
  "hr-HR",
  "sr-RS",
  "sl-SI",
  "uk-UA",
  "ru-RU",
  "tr-TR",
  "ar-SA",
  "ar-EG",
  "ar-AE",
  "ar-MA",
  "he-IL",
  "fa-IR",
  "hi-IN",
  "ur-PK",
  "bn-BD",
  "id-ID",
  "ms-MY",
  "th-TH",
  "vi-VN",
  "fil-PH",
  "zh-CN",
  "zh-TW",
  "zh-HK",
  "ja-JP",
  "ko-KR",
];

export const COMMON_COUNTRIES: readonly string[] = [
  "AD",
  "AE",
  "AF",
  "AG",
  "AI",
  "AL",
  "AM",
  "AO",
  "AQ",
  "AR",
  "AS",
  "AT",
  "AU",
  "AW",
  "AX",
  "AZ",
  "BA",
  "BB",
  "BD",
  "BE",
  "BF",
  "BG",
  "BH",
  "BI",
  "BJ",
  "BL",
  "BM",
  "BN",
  "BO",
  "BQ",
  "BR",
  "BS",
  "BT",
  "BV",
  "BW",
  "BY",
  "BZ",
  "CA",
  "CC",
  "CD",
  "CF",
  "CG",
  "CH",
  "CI",
  "CK",
  "CL",
  "CM",
  "CN",
  "CO",
  "CR",
  "CU",
  "CV",
  "CW",
  "CX",
  "CY",
  "CZ",
  "DE",
  "DJ",
  "DK",
  "DM",
  "DO",
  "DZ",
  "EC",
  "EE",
  "EG",
  "EH",
  "ER",
  "ES",
  "ET",
  "FI",
  "FJ",
  "FK",
  "FM",
  "FO",
  "FR",
  "GA",
  "GB",
  "GD",
  "GE",
  "GF",
  "GG",
  "GH",
  "GI",
  "GL",
  "GM",
  "GN",
  "GP",
  "GQ",
  "GR",
  "GS",
  "GT",
  "GU",
  "GW",
  "GY",
  "HK",
  "HM",
  "HN",
  "HR",
  "HT",
  "HU",
  "ID",
  "IE",
  "IL",
  "IM",
  "IN",
  "IO",
  "IQ",
  "IR",
  "IS",
  "IT",
  "JE",
  "JM",
  "JO",
  "JP",
  "KE",
  "KG",
  "KH",
  "KI",
  "KM",
  "KN",
  "KP",
  "KR",
  "KW",
  "KY",
  "KZ",
  "LA",
  "LB",
  "LC",
  "LI",
  "LK",
  "LR",
  "LS",
  "LT",
  "LU",
  "LV",
  "LY",
  "MA",
  "MC",
  "MD",
  "ME",
  "MF",
  "MG",
  "MH",
  "MK",
  "ML",
  "MM",
  "MN",
  "MO",
  "MP",
  "MQ",
  "MR",
  "MS",
  "MT",
  "MU",
  "MV",
  "MW",
  "MX",
  "MY",
  "MZ",
  "NA",
  "NC",
  "NE",
  "NF",
  "NG",
  "NI",
  "NL",
  "NO",
  "NP",
  "NR",
  "NU",
  "NZ",
  "OM",
  "PA",
  "PE",
  "PF",
  "PG",
  "PH",
  "PK",
  "PL",
  "PM",
  "PN",
  "PR",
  "PS",
  "PT",
  "PW",
  "PY",
  "QA",
  "RE",
  "RO",
  "RS",
  "RU",
  "RW",
  "SA",
  "SB",
  "SC",
  "SD",
  "SE",
  "SG",
  "SH",
  "SI",
  "SJ",
  "SK",
  "SL",
  "SM",
  "SN",
  "SO",
  "SR",
  "SS",
  "ST",
  "SV",
  "SX",
  "SY",
  "SZ",
  "TC",
  "TD",
  "TF",
  "TG",
  "TH",
  "TJ",
  "TK",
  "TL",
  "TM",
  "TN",
  "TO",
  "TR",
  "TT",
  "TV",
  "TW",
  "TZ",
  "UA",
  "UG",
  "UM",
  "US",
  "UY",
  "UZ",
  "VA",
  "VC",
  "VE",
  "VG",
  "VI",
  "VN",
  "VU",
  "WF",
  "WS",
  "YE",
  "YT",
  "ZA",
  "ZM",
  "ZW",
];

const TIMEZONE_FALLBACKS = ["UTC"];

export function supportedTimezones(): string[] {
  let values: string[] = [];
  try {
    const intl = Intl as typeof Intl & {
      supportedValuesOf?: (key: string) => string[];
    };
    values = intl.supportedValuesOf?.("timeZone") ?? [];
  } catch {
    values = [];
  }
  const set = new Set([...values, ...TIMEZONE_FALLBACKS]);
  return [...set].sort((a, b) => a.localeCompare(b));
}

export function isCommonFieldType(type: string): type is CommonFieldType {
  return (
    type === "locale" ||
    type === "timezone" ||
    type === "country" ||
    type === "phone"
  );
}

/** Map field declarations to their generated options. */
export function commonFieldOptionsFor(
  fields: readonly FieldDefinition[],
  locale: Locale = "en",
  timezone?: string,
): Record<string, CommonFieldOption[]> {
  const result: Record<string, CommonFieldOption[]> = {};
  for (const field of fields) {
    if (!isCommonFieldType(field.type)) continue;
    result[field.field] = commonFieldOptions(
      field.type,
      field,
      locale,
      timezone,
    );
  }
  return result;
}

/** Options for action forms, keyed by action name and then field name. */
export function actionFormOptions(
  actions: readonly ActionDefinition[],
  locale: Locale = "en",
  timezone?: string,
): Record<string, Record<string, CommonFieldOption[]>> {
  const result: Record<string, Record<string, CommonFieldOption[]>> = {};
  for (const action of actions) {
    if (!action.form?.length) continue;
    result[action.name] = commonFieldOptionsFor(action.form, locale, timezone);
  }
  return result;
}

/** Explicit options win; common fields not overridden get generated options. */
export function resolveFormFieldOptions(
  fields: readonly FieldDefinition[],
  locale: Locale = "en",
  timezone?: string,
  provided: Record<string, CommonFieldOption[]> = {},
): Record<string, CommonFieldOption[]> {
  const result: Record<string, CommonFieldOption[]> = { ...provided };
  for (const field of fields) {
    if (!isCommonFieldType(field.type)) continue;
    if (Object.prototype.hasOwnProperty.call(provided, field.field)) continue;
    result[field.field] = commonFieldOptions(
      field.type,
      field,
      locale,
      timezone,
    );
  }
  return result;
}

function displayName(
  locale: Locale,
  type: "language" | "region",
  value: string,
): string {
  try {
    return (
      new Intl.DisplayNames([locale === "es" ? "es" : "en"], { type }).of(
        value,
      ) ?? value
    );
  } catch {
    return value;
  }
}

export function canonicalLocale(input: string): string | undefined {
  const cleaned = input.trim().replace(/_/g, "-");
  if (!cleaned) return undefined;
  let canonical: string;
  try {
    canonical = Intl.getCanonicalLocales(cleaned)[0] ?? cleaned;
  } catch {
    return undefined;
  }
  const exact = COMMON_LOCALES.find(
    (entry) => entry.toLowerCase() === canonical.toLowerCase(),
  );
  if (exact) return exact;
  if (!canonical.includes("-")) {
    const language = canonical.toLowerCase();
    const matches = COMMON_LOCALES.filter(
      (entry) => entry.split("-")[0]?.toLowerCase() === language,
    );
    if (matches.length > 0) return matches[0];
  }
  return undefined;
}

export function canonicalTimezone(input: string): string | undefined {
  const cleaned = input.trim();
  if (!cleaned) return undefined;
  const zones = supportedTimezones();
  const exact = zones.find((entry) => entry === cleaned);
  if (exact) return exact;
  const lower = cleaned.toLowerCase();
  return zones.find((entry) => entry.toLowerCase() === lower);
}

export function canonicalCountry(input: string): string | undefined {
  const upper = input.trim().toUpperCase();
  if (!upper) return undefined;
  return COMMON_COUNTRIES.includes(upper) ? upper : undefined;
}

function phoneCountries(): string[] {
  return [...getCountries()].filter((code) => isSupportedCountry(code)).sort();
}

function canonicalPhoneCountry(input: string): string | undefined {
  const upper = input.trim().toUpperCase();
  if (!upper) return undefined;
  return isSupportedCountry(upper) ? upper : undefined;
}

export function canonicalCommonFieldValue(
  type: CommonFieldType,
  value: string,
): string | undefined {
  switch (type) {
    case "locale":
      return canonicalLocale(value);
    case "timezone":
      return canonicalTimezone(value);
    case "country":
      return canonicalCountry(value);
    case "phone":
      return canonicalPhoneCountry(value);
  }
}

function fullCatalog(type: CommonFieldType): string[] {
  switch (type) {
    case "locale":
      return [...COMMON_LOCALES];
    case "timezone":
      return supportedTimezones();
    case "country":
      return [...COMMON_COUNTRIES];
    case "phone":
      return phoneCountries();
  }
}

function allowedCatalog(
  type: CommonFieldType,
  field: Pick<FieldDefinition, "only" | "exclude">,
): string[] {
  const catalog = fullCatalog(type);
  const only = field.only
    ?.map((value) => canonicalCommonFieldValue(type, value))
    .filter((value): value is string => Boolean(value));
  const exclude = new Set(
    field.exclude
      ?.map((value) => canonicalCommonFieldValue(type, value))
      .filter((value): value is string => Boolean(value)),
  );
  const selected = only ? catalog.filter((value) => only.includes(value)) : catalog;
  return selected.filter((value) => !exclude.has(value));
}

/** True when a value belongs to the built-in catalog for a common field. */
export function isCommonCatalogValue(type: CommonFieldType, value: string): boolean {
  return canonicalCommonFieldValue(type, value) !== undefined;
}

/** True when a value belongs to the catalog after `only`/`exclude` filters. */
export function isCommonFieldAllowed(
  type: CommonFieldType,
  value: string,
  field: Pick<FieldDefinition, "only" | "exclude">,
): boolean {
  const canonical = canonicalCommonFieldValue(type, value);
  return canonical !== undefined && allowedCatalog(type, field).includes(canonical);
}

function timezoneOffsetLabel(timezone: string, locale: Locale): string {
  try {
    const parts = new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-US", {
      timeZone: timezone,
      timeZoneName: "shortOffset",
    }).formatToParts(new Date());
    const offset = parts.find((part) => part.type === "timeZoneName")?.value ?? "";
    return offset ? `${timezone} (${offset})` : timezone;
  } catch {
    return timezone;
  }
}

export function commonFieldOptions(
  type: CommonFieldType,
  field: Pick<FieldDefinition, "only" | "exclude">,
  locale: Locale,
  currentTimezone?: string,
): CommonFieldOption[] {
  const catalog = allowedCatalog(type, field);
  switch (type) {
    case "locale":
      return catalog
        .map((value) => ({ value, label: displayName(locale, "language", value) }))
        .sort((a, b) => a.label.localeCompare(b.label, locale));
    case "country":
      return catalog
        .map((value) => ({ value, label: displayName(locale, "region", value) }))
        .sort((a, b) => a.label.localeCompare(b.label, locale));
    case "phone":
      return catalog
        .map((value) => ({
          value,
          label: `${displayName(locale, "region", value)} (+${getCountryCallingCode(value as Parameters<typeof getCountryCallingCode>[0])})`,
        }))
        .sort((a, b) => a.label.localeCompare(b.label, locale));
    case "timezone": {
      const current = currentTimezone
        ? canonicalTimezone(currentTimezone)
        : undefined;
      return catalog
        .map((value) => ({
          value,
          label: timezoneOffsetLabel(value, locale),
          group: value.includes("/") ? value.split("/")[0]! : "UTC",
        }))
        .sort((a, b) => {
          const groupOrder = (a.group ?? "").localeCompare(b.group ?? "");
          if (groupOrder !== 0) return groupOrder;
          if (a.value === current) return -1;
          if (b.value === current) return 1;
          return a.label.localeCompare(b.label, locale);
        });
    }
  }
}

export function normalizeCommonField(
  type: CommonFieldType,
  value: unknown,
  field: Pick<FieldDefinition, "only" | "exclude" | "defaultCountry">,
  locale: Locale = "en",
): CommonFieldResult {
  if (value === null || value === undefined) return { ok: true, value: "" };
  if (typeof value !== "string" && typeof value !== "number") {
    return { ok: false, message: translate(locale, "validation.common") };
  }
  const raw = String(value).trim();
  if (raw === "") return { ok: true, value: "" };
  const allowed = allowedCatalog(type, field);

  if (type === "locale") {
    const canonical = canonicalLocale(raw);
    if (!canonical || !allowed.includes(canonical)) {
      return { ok: false, message: translate(locale, "validation.locale") };
    }
    return { ok: true, value: canonical };
  }
  if (type === "timezone") {
    const canonical = canonicalTimezone(raw);
    if (!canonical || !allowed.includes(canonical)) {
      return { ok: false, message: translate(locale, "validation.timezone") };
    }
    return { ok: true, value: canonical };
  }
  if (type === "country") {
    const canonical = canonicalCountry(raw);
    if (!canonical || !allowed.includes(canonical)) {
      return { ok: false, message: translate(locale, "validation.country") };
    }
    return { ok: true, value: canonical };
  }

  const defaultCountry =
    (field.defaultCountry
      ? canonicalPhoneCountry(field.defaultCountry)
      : undefined) ??
    (allowed.length === 1 ? allowed[0] : undefined);
  const parsed = parsePhoneNumberFromString(
    raw,
    defaultCountry as Parameters<typeof parsePhoneNumberFromString>[1],
  );
  if (!parsed || !parsed.isValid()) {
    return { ok: false, message: translate(locale, "validation.phone") };
  }
  if (
    !parsed.country ||
    (allowed.length > 0 && !allowed.includes(parsed.country))
  ) {
    return { ok: false, message: translate(locale, "validation.phone") };
  }
  return { ok: true, value: parsed.number };
}

export function splitPhoneNumber(
  value: string,
  fallbackCountry?: string,
): { country?: string; national: string } {
  const raw = value.trim();
  if (!raw) return { country: fallbackCountry, national: "" };
  const parsed = parsePhoneNumberFromString(
    raw,
    fallbackCountry as Parameters<typeof parsePhoneNumberFromString>[1],
  );
  if (parsed && parsed.country) {
    return { country: parsed.country, national: parsed.nationalNumber ?? "" };
  }
  return { country: fallbackCountry, national: raw };
}

export function formatPhoneNumber(
  country: string,
  national: string,
): string {
  const digits = national.trim();
  if (!digits) return "";
  if (digits.startsWith("+")) {
    const parsedIntl = parsePhoneNumberFromString(digits);
    if (parsedIntl) return parsedIntl.number;
  }
  const parsed = parsePhoneNumberFromString(
    digits.replace(/[^\d]/g, ""),
    country as Parameters<typeof parsePhoneNumberFromString>[1],
  );
  if (parsed) return parsed.number;
  const calling = isSupportedCountry(country)
    ? getCountryCallingCode(country)
    : "";
  const clean = digits.replace(/[^\d]/g, "");
  return clean && calling ? `+${calling}${clean}` : "";
}

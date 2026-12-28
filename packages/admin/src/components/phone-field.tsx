"use client";

import { useState } from "react";

import {
  formatPhoneNumber,
  resolveLocalized,
  splitPhoneNumber,
  translate,
  type FieldDefinition,
  type Locale,
} from "@dashild/core";

import { Input } from "../ui/input.js";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select.js";
import type { FormOption } from "../types.js";

function fallbackCountry(
  field: FieldDefinition,
  options: FormOption[],
  locale?: Locale,
): string {
  const allowed = new Set(options.map((option) => option.value));
  const configured = field.defaultCountry?.trim().toUpperCase();
  if (configured && allowed.has(configured)) return configured;
  const localeCountry = (locale?.split("-")[0] ?? "en") === "es" ? "ES" : "US";
  if (allowed.has(localeCountry)) return localeCountry;
  return options[0]?.value ?? "";
}

/**
 * Composite phone control: country calling prefix select plus a national
 * number input. It emits a single E.164 candidate for the shared form schema;
 * the server is still authoritative and normalizes/validates the E.164 value.
 */
export function PhoneField({
  id,
  labelId,
  field,
  value,
  onChange,
  onBlur,
  options,
  locale,
}: {
  id: string;
  /** Id of the field's visible label; names the composite group. */
  labelId?: string;
  field: FieldDefinition;
  value: unknown;
  onChange: (value: unknown) => void;
  onBlur: () => void;
  options: FormOption[];
  locale?: Locale;
}) {
  const fieldLabel = resolveLocalized(field.label, locale, field.field);
  const fallback = fallbackCountry(field, options, locale);
  const initial = splitPhoneNumber(
    typeof value === "string" ? value : "",
    fallback,
  );
  const initialCountry =
    initial.country && options.some((option) => option.value === initial.country)
      ? initial.country
      : fallback;
  const [country, setCountry] = useState(initialCountry);
  const [national, setNational] = useState(initial.national);

  function update(nextCountry: string, nextNational: string) {
    setCountry(nextCountry);
    setNational(nextNational);
    onChange(formatPhoneNumber(nextCountry, nextNational));
  }

  const selected = options.find((option) => option.value === country);

  return (
    <div
      role="group"
      {...(labelId ? { "aria-labelledby": labelId } : { "aria-label": fieldLabel })}
      className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]"
    >
      <Select
        value={selected ? country : undefined}
        onValueChange={(next) => update(next, national)}
      >
        <SelectTrigger
          id={id}
          aria-label={translate(locale, "field.phoneCountry")}
          className="w-full min-w-0"
        >
          <SelectValue
            placeholder={translate(locale, "field.phoneCountry")}
          />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        id={`${id}-national`}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        aria-label={translate(locale, "field.phoneNumber")}
        value={national}
        onChange={(event) => update(country, event.target.value)}
        onBlur={onBlur}
        placeholder={translate(locale, "field.phonePlaceholder")}
      />
    </div>
  );
}

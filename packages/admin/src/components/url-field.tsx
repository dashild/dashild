"use client";

import { ExternalLink } from "lucide-react";

import {
  normalizeUrl,
  translate,
  type FieldDefinition,
  type Locale,
} from "@dashild/core";

import { Button } from "../ui/button.js";
import { Input } from "../ui/input.js";

/**
 * URL input with a safe preview link once the value is valid under the field
 * options. The server remains the authority and rejects invalid values.
 */
export function UrlField({
  id,
  field,
  value,
  onChange,
  onBlur,
  locale,
}: {
  id: string;
  field: FieldDefinition;
  value: unknown;
  onChange: (value: unknown) => void;
  onBlur: () => void;
  locale?: Locale;
}) {
  const raw = typeof value === "string" ? value : "";
  const normalized = normalizeUrl(raw, field, locale);
  const href = normalized.ok && normalized.value ? normalized.value : "";
  const external = /^https?:\/\//i.test(href);

  return (
    <div className="flex items-center gap-2">
      <Input
        id={id}
        type={field.allowRelative ? "text" : "url"}
        inputMode="url"
        value={raw}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        placeholder={field.allowRelative ? "https://… or /media/…" : "https://…"}
        autoComplete="url"
        spellCheck={false}
      />
      {href ? (
        <Button asChild variant="outline" size="icon-sm" className="shrink-0">
          <a
            href={href}
            aria-label={translate(locale, "field.openUrl")}
            title={translate(locale, "field.openUrl")}
            {...(external
              ? { target: "_blank", rel: "noopener noreferrer" }
              : {})}
          >
            <ExternalLink className="size-3.5" />
          </a>
        </Button>
      ) : null}
    </div>
  );
}

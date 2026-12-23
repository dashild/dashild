import {
  isLinkableUrl,
  normalizeColor,
  type ColumnDefinition,
  type Locale,
} from "@dashild/core";

import { Badge } from "../ui/badge.js";
import { unitScale } from "../units.js";

type BadgeVariant =
  | "default"
  | "secondary"
  | "destructive"
  | "outline"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "neutral";

const TONE_VARIANT: Record<string, BadgeVariant> = {
  accent: "default",
  default: "default",
  green: "success",
  success: "success",
  info: "info",
  warning: "warning",
  danger: "danger",
  destructive: "danger",
  muted: "neutral",
  neutral: "neutral",
  secondary: "neutral",
  outline: "outline",
};

function badgeLabel(
  value: unknown,
  labels: ColumnDefinition["labels"],
  locale: Locale,
): string {
  const raw = String(value);
  const entry = labels?.[raw];
  if (typeof entry === "string") return entry;
  if (entry) {
    return entry[locale] ?? entry.en ?? entry.es ?? raw;
  }
  return raw;
}

/**
 * Formats a value according to the resource column.
 *
 * Shared by the table and the detail view: the same datum looks the same in
 * both places. Dates follow the panel locale instead of a hardcoded locale.
 */
export function formatCell(
  value: unknown,
  column: ColumnDefinition,
  locale: Locale = "en",
  timezone?: string | { timezone?: string },
) {
  if (value === null || value === undefined || value === "") {
    return <span className="text-muted-foreground">—</span>;
  }

  if (column.display && typeof value === "object" && !Array.isArray(value)) {
    const relation = value as { display?: unknown; id?: unknown };
    return String(relation.display ?? relation.id ?? "—");
  }

  const intlLocale = locale === "es" ? "es-ES" : "en-US";
  const zone =
    typeof timezone === "string" ? timezone : timezone?.timezone;
  const dateTimeZone = zone ?? "UTC";

  switch (column.format) {
    case "badge": {
      const raw = String(value);
      const tone = column.tone?.[raw] ?? "neutral";
      return (
        <Badge variant={TONE_VARIANT[tone] ?? "outline"}>
          {badgeLabel(value, column.labels, locale)}
        </Badge>
      );
    }
    case "number": {
      const scale = unitScale(column);
      return new Intl.NumberFormat(intlLocale).format(
        scale > 0 ? Number(value) / 10 ** scale : Number(value),
      );
    }
    case "currency": {
      const scale = unitScale(column);
      return new Intl.NumberFormat(intlLocale, {
        style: "currency",
        currency: column.currency ?? "USD",
      }).format(scale > 0 ? Number(value) / 10 ** scale : Number(value));
    }
    case "datetime":
      return new Intl.DateTimeFormat(intlLocale, {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: dateTimeZone,
      }).format(new Date(String(value)));
    case "date":
      return new Intl.DateTimeFormat(intlLocale, {
        dateStyle: "medium",
        timeZone: dateTimeZone,
      }).format(new Date(String(value)));
    case "color": {
      const raw = String(value);
      const normalized = normalizeColor(raw, { allowAlpha: true }, locale);
      if (!normalized.ok || !normalized.value) return raw;
      return (
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block size-4 shrink-0 rounded-sm border border-border"
            style={{ backgroundColor: normalized.value }}
          />
          <code className="font-mono text-xs">{normalized.value}</code>
        </span>
      );
    }
    case "url": {
      const raw = String(value);
      if (!isLinkableUrl(raw)) return raw;
      const external = /^https?:\/\//i.test(raw);
      return (
        <a
          href={raw}
          className="break-all text-primary underline underline-offset-4 hover:text-primary/80"
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          {raw}
        </a>
      );
    }
    case "json":
      return (
        <code className="text-xs text-muted-foreground">
          {JSON.stringify(value)}
        </code>
      );
    default:
      return String(value);
  }
}

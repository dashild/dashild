import { resolveLocalized, type DashboardFilterDefinition, type Locale } from "@dashild/core";

export function parseDashboardFilters(
  definitions: readonly DashboardFilterDefinition[],
  raw: Record<string, string | string[] | undefined>,
): Record<string, string> {
  const result: Record<string, string> = {};
  const first = (key: string): string | undefined => {
    const value = raw[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const clean = (value: string | undefined, max = 200): string | undefined => {
    if (value === undefined) return undefined;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > max || /[\u0000-\u001f]/.test(trimmed)) {
      return undefined;
    }
    return trimmed;
  };
  const dateValue = (value: string | undefined): string | undefined => {
    const cleaned = clean(value, 40);
    if (!cleaned) return undefined;
    return /^[0-9]{4}-[0-9]{2}-[0-9]{2}(?:[T ][0-9:.+-Z]+)?$/.test(cleaned)
      ? cleaned
      : undefined;
  };
  const options = (definition: DashboardFilterDefinition): string[] =>
    (definition.options ?? []).map((option) =>
      typeof option === "string" ? option : option.value,
    );

  for (const definition of definitions) {
    const field = definition.field;
    if (!field) continue;
    if (definition.type === "dateRange") {
      let from = dateValue(first(`${field}From`));
      let to = dateValue(first(`${field}To`));
      if (!from && !to && definition.defaultValue) {
        const [left = "", right = ""] = definition.defaultValue.split("..", 2);
        from = dateValue(left);
        to = dateValue(right);
      }
      if (from) result[`${field}From`] = from;
      if (to) result[`${field}To`] = to;
      if (from || to) result[field] = `${from ?? ""}..${to ?? ""}`;
      continue;
    }
    let value = clean(first(field));
    if (value === undefined && definition.defaultValue !== undefined) {
      value = clean(definition.defaultValue);
    }
    if (value === undefined) continue;
    if (definition.type === "select") {
      if (!options(definition).includes(value)) continue;
    } else if (definition.type === "boolean") {
      if (value !== "true" && value !== "false") continue;
    }
    result[field] = value;
  }
  return result;
}

export function dashboardFilterLabel(
  definition: DashboardFilterDefinition,
  locale?: Locale,
): string {
  return resolveLocalized(definition.label, locale, definition.field);
}

export function dashboardFilterOptionLabels(
  definition: DashboardFilterDefinition,
  locale?: Locale,
): Array<{ value: string; label: string }> {
  return (definition.options ?? []).map((option) =>
    typeof option === "string"
      ? { value: option, label: option }
      : {
          value: option.value,
          label: resolveLocalized(option.label, locale, option.value),
        },
  );
}

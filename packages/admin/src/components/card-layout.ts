import type { ColumnDefinition, ResourceDefinition } from "@dashild/core";

export interface ResolvedCardLayout {
  primary: ColumnDefinition;
  secondary: ColumnDefinition[];
}

/**
 * Resolves a resource's mobile card configuration.
 *
 * A resource opts in with `table.mobileCards` (or `mobile`/`card`). Without a
 * `primary` field the first column is used; without `secondary` the remaining
 * columns are shown. `enabled: false` or `layout: "table"` disables cards.
 */
export function resolveCardLayout(
  resource: ResourceDefinition,
): ResolvedCardLayout | null {
  const columns = resource.table.columns;
  if (columns.length === 0) return null;

  const config =
    resource.table.mobileCards ?? resource.table.mobile ?? resource.table.card;
  if (!config) return null;
  if (config === true) {
    const [primary, ...secondary] = columns;
    return primary ? { primary, secondary } : null;
  }
  if (config.enabled === false || config.layout === "table") return null;

  const primary =
    columns.find((column) => column.field === config.primary) ?? columns[0];
  if (!primary) return null;

  const requested = config.secondary;
  const secondary = requested
    ? requested
        .map((field) => columns.find((column) => column.field === field))
        .filter((column): column is ColumnDefinition => Boolean(column))
    : columns.filter((column) => column.field !== primary.field);

  return { primary, secondary };
}

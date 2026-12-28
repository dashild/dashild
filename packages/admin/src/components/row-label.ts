import type { ColumnDefinition } from "@dashild/core";

/**
 * Best-effort visible label for a row, used to give repeated row actions an
 * accessible name that identifies the record (for example "Actions for A-1").
 */
export function rowLabelFor(
  row: Record<string, unknown>,
  columns: readonly ColumnDefinition[],
): string {
  for (const column of columns) {
    const value = row[column.field];
    if (value === null || value === undefined || value === "") continue;
    if (typeof value === "object" && !Array.isArray(value)) {
      const display = (value as { display?: unknown }).display;
      if (
        display !== null &&
        display !== undefined &&
        String(display) !== ""
      ) {
        return String(display);
      }
      continue;
    }
    return String(value);
  }
  return row.id === null || row.id === undefined ? "" : String(row.id);
}

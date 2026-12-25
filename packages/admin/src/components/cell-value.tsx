"use client";

import type { ColumnDefinition, Locale } from "@dashild/core";

import { useFormatLocale } from "../format-locale-context.js";
import { useRegistry } from "../registry.js";
import { useTimezone } from "../timezone-context.js";
import { formatCell } from "./format-cell.js";

/** Renders a column value, preferring a cell registered by the app. */
export function CellValue({
  value,
  row,
  column,
  locale,
  timezone,
}: {
  value: unknown;
  row: Record<string, unknown>;
  column: ColumnDefinition;
  locale?: Locale;
  timezone?: string;
}) {
  const { cells } = useRegistry();
  const contextTimezone = useTimezone();
  const activeTimezone = timezone ?? contextTimezone;
  const contextFormatLocale = useFormatLocale();
  const Renderer = column.cell ? cells[column.cell] : undefined;

  if (Renderer) {
    return (
      <Renderer
        value={value}
        row={row}
        column={column}
        locale={locale}
        timezone={activeTimezone}
      />
    );
  }

  return (
    <>
      {formatCell(
        value,
        column,
        locale,
        activeTimezone,
        contextFormatLocale,
      )}
    </>
  );
}

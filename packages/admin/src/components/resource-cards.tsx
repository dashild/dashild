"use client";

import Link from "next/link";

import {
  resolveLocalized,
  type ActionDefinition,
  type ColumnDefinition,
  type Locale,
  type ResourceDefinition,
} from "@dashild/core";

import type { DeleteAction, FormOption, RunAction } from "../types.js";
import type { ResolvedCardLayout } from "./card-layout.js";
import { rowLabelFor } from "./row-label.js";
import { CellValue } from "./cell-value.js";
import { RowActions } from "./row-actions.js";

interface ResourceCardsProps {
  resource: ResourceDefinition;
  rows: Record<string, unknown>[];
  basePath: string;
  locale?: Locale;
  actions: ActionDefinition[];
  deleteAction: DeleteAction;
  runAction: RunAction;
  actionOptions?: Record<string, Record<string, FormOption[]>>;
  layout: ResolvedCardLayout;
}

/**
 * Mobile card list for a resource. It shares the server-loaded rows, column
 * renderers, filtered row actions and confirmation flow of the table.
 */
export function ResourceCards({
  resource,
  rows,
  basePath,
  locale,
  actions,
  deleteAction,
  runAction,
  actionOptions,
  layout,
}: ResourceCardsProps) {
  const canView = actions.some((action) => action.name === "view");

  return (
    <ul
      data-slot="resource-cards"
      className="flex min-w-0 flex-col gap-3 md:hidden"
    >
      {rows.map((row) => {
        const id = String(row.id);
        const viewHref = `${basePath}/${id}`;
        const primaryValue = (
          <CellValue
            value={row[layout.primary.field]}
            row={row}
            column={layout.primary}
            locale={locale}
          />
        );

        return (
          <li
            key={id}
            data-slot="resource-card"
            data-record-id={id}
            className="min-w-0 overflow-hidden rounded-xl border p-3"
          >
            <div className="flex min-w-0 items-start justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-2">
                <div
                  data-slot="resource-card-primary"
                  data-field={layout.primary.field}
                  className="min-w-0 break-words text-base font-medium"
                >
                  {canView ? (
                    <Link
                      href={viewHref}
                      className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
                    >
                      {primaryValue}
                    </Link>
                  ) : (
                    primaryValue
                  )}
                </div>

                {layout.secondary.length > 0 ? (
                  <dl className="flex min-w-0 flex-col gap-1.5 text-sm">
                    {layout.secondary.map((column) => (
                      <div
                        key={column.field}
                        data-field={column.field}
                        className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"
                      >
                        <dt className="text-xs text-muted-foreground">
                          {resolveLocalized(column.label, locale, column.field)}
                        </dt>
                        <dd className="min-w-0 break-words text-right">
                          <CellValue
                            value={row[column.field]}
                            row={row}
                            column={column}
                            locale={locale}
                          />
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </div>

              {actions.length > 0 ? (
                <RowActions
                  slug={resource.navigation.slug}
                  id={id}
                  actions={actions}
                  viewHref={viewHref}
                  editHref={`${viewHref}/edit`}
                  deleteAction={deleteAction}
                  runAction={runAction}
                  locale={locale}
                  actionOptions={actionOptions}
                  rowLabel={rowLabelFor(row, [
                    layout.primary,
                    ...layout.secondary,
                  ])}
                  touch
                />
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

import Link from "next/link";

import {
  resolveLocalized,
  translate,
  type FilterDefinition,
  type Locale,
  type MessageKey,
} from "@dashild/core";
import type {
  NormalizedFilter,
  NormalizedListParams,
} from "@dashild/core/server";

import { Button } from "../ui/button.js";
import { Input } from "../ui/input.js";
import type { FormOption } from "../types.js";

interface FilterBarProps {
  filters: FilterDefinition[];
  options: Record<string, FormOption[]>;
  params: NormalizedListParams;
  basePath: string;
  locale?: Locale;
}

const CONTROL =
  "min-h-11 rounded-md border border-input bg-transparent px-2 text-sm outline-none transition-[color,box-shadow] focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9";

/**
 * Server-rendered filter controls.
 *
 * A plain GET form keeps every filter in the URL, so the browser and the server
 * share one source of truth and no client JavaScript is required. Empty values
 * are ignored by `normalizeListParams`.
 */
export function FilterBar({
  filters,
  options,
  params,
  basePath,
  locale,
}: FilterBarProps) {
  const active = new Map<string, NormalizedFilter>(
    params.filters.map((entry) => [entry.field, entry]),
  );

  const clearHref = () => {
    const search = new URLSearchParams();
    if (params.search) search.set("q", params.search);
    if (params.sort) {
      search.set("sort", params.sort);
      search.set("dir", params.direction);
    }
    const query = search.toString();
    return query ? `${basePath}?${query}` : basePath;
  };

  return (
    <form
      action={basePath}
      method="get"
      className="flex flex-wrap items-end gap-3 rounded-lg border bg-muted/30 p-3"
      aria-label={translate(locale, "shell.filters")}
    >
      {params.search ? (
        <input type="hidden" name="q" value={params.search} />
      ) : null}
      {params.sort ? (
        <>
          <input type="hidden" name="sort" value={params.sort} />
          <input type="hidden" name="dir" value={params.direction} />
        </>
      ) : null}

      {filters.map((filter) => {
        const activeFilter = active.get(filter.field);
        const value = activeFilter?.value ?? "";
        const list = options[filter.field] ?? [];
        const id = `filter-${filter.field}`;
        const label = resolveLocalized(filter.label, locale, filter.field);

        return (
          <div key={filter.field} className="flex min-w-40 flex-col gap-1">
            <label
              htmlFor={id}
              className="text-xs font-medium text-muted-foreground"
            >
              {label}
            </label>

            {filter.type === "dateRange" ? (
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Input
                  id={id}
                  name={`${filter.field}From`}
                  type="date"
                  aria-label={`${label} ${translate(locale, "shell.from")}`}
                  defaultValue={activeFilter?.from ?? ""}
                  className="min-h-11 min-w-36 sm:min-h-9 sm:h-9"
                />
                <span className="text-xs text-muted-foreground">–</span>
                <Input
                  id={`${id}-to`}
                  name={`${filter.field}To`}
                  type="date"
                  aria-label={`${label} ${translate(locale, "shell.to")}`}
                  defaultValue={activeFilter?.to ?? ""}
                  className="min-h-11 min-w-36 sm:min-h-9 sm:h-9"
                />
              </div>
            ) : filter.type === "date" && filter.presets?.length ? (
              <select
                id={id}
                name={filter.field}
                defaultValue={value}
                className={CONTROL}
              >
                <option value="">
                  {translate(locale, "shell.anyOption")}
                </option>
                {filter.presets.map((preset) => (
                  <option key={preset} value={preset}>
                    {translate(locale, `filter.${preset}` as MessageKey)}
                  </option>
                ))}
                {value &&
                !filter.presets!.includes(
                  value as NonNullable<FilterDefinition["presets"]>[number],
                ) ? (
                  <option value={value}>{value}</option>
                ) : null}
              </select>
            ) : filter.type === "boolean" ? (
              <select
                id={id}
                name={filter.field}
                defaultValue={value}
                className={CONTROL}
              >
                <option value="">
                  {translate(locale, "shell.anyOption")}
                </option>
                <option value="true">{translate(locale, "shell.yes")}</option>
                <option value="false">{translate(locale, "shell.no")}</option>
              </select>
            ) : filter.type === "enum" || filter.type === "relation" ? (
              <select
                id={id}
                name={filter.field}
                defaultValue={value}
                className={CONTROL}
              >
                <option value="">
                  {translate(locale, "shell.anyOption")}
                </option>
                {list.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <Input
                id={id}
                name={filter.field}
                type={
                  filter.type === "date"
                    ? "date"
                    : filter.type === "number"
                      ? "number"
                      : "text"
                }
                step={filter.type === "number" ? "any" : undefined}
                defaultValue={value}
                className="min-h-11 sm:min-h-9 sm:h-9"
              />
            )}
          </div>
        );
      })}

      <Button
        type="submit"
        size="sm"
        variant="secondary"
        className="min-h-11 sm:min-h-7"
      >
        {translate(locale, "shell.apply")}
      </Button>

      {params.filters.length > 0 ? (
        <Button
          asChild
          size="sm"
          variant="ghost"
          className="min-h-11 sm:min-h-7"
        >
          <Link href={clearHref()}>
            {translate(locale, "shell.clearFilters")}
          </Link>
        </Button>
      ) : null}
    </form>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  resolveLocalized,
  translate,
  type FieldDefinition,
  type Locale,
} from "@dashild/core";
import type {
  RelationEditorData,
  RelationEditorRow,
  RuntimeRelationMutationInput,
} from "@dashild/core/server";

import { buildFieldsSchema } from "../forms/schema.js";
import {
  initialFormValue,
  prepareSubmitValues,
} from "../forms/values.js";
import { useTimezone } from "../timezone-context.js";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog.js";
import { Button } from "../ui/button.js";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  type FieldAriaProps,
} from "../ui/field.js";
import { Input } from "../ui/input.js";
import { Spinner } from "../ui/spinner.js";
import type { RelationMutationAction } from "../types.js";

import { HydrationFieldset, useHydrated } from "./form-hydration.js";
import { isGroupField, renderControl } from "./resource-form.js";

function createInitialValues(
  fields: FieldDefinition[],
  values: Record<string, unknown> | undefined,
  mode: "create" | "edit",
  timezone?: string,
): Record<string, unknown> {
  return Object.fromEntries(
    fields.map((field) => [
      field.field,
      initialFormValue(field, values?.[field.field], mode, timezone),
    ]),
  );
}

function displayValue(value: unknown, locale?: Locale): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") {
    return translate(locale, value ? "shell.yes" : "shell.no");
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}

function EditorFields({
  fields,
  values,
  onChange,
  options,
  locale,
  scope,
  errors,
}: {
  fields: FieldDefinition[];
  values: Record<string, unknown>;
  onChange: (field: string, value: unknown) => void;
  options: RelationEditorData["fieldOptions"];
  locale?: Locale;
  scope: string;
  errors: Record<string, string>;
}) {
  return (
    <FieldGroup>
      {fields.map((field) => {
        const inputId = `${scope}-${field.field}`;
        const controlField = { ...field, field: inputId };
        const errorMessage = errors[field.field] || undefined;
        const errorId = `${inputId}-error`;
        const labelId = `${inputId}-label`;
        const aria: FieldAriaProps = errorMessage
          ? { "aria-invalid": true, "aria-describedby": errorId }
          : {};
        return (
          <Field key={field.field} data-invalid={Boolean(errorMessage)}>
            <FieldLabel
              id={labelId}
              htmlFor={isGroupField(field) ? undefined : inputId}
            >
              {resolveLocalized(field.label, locale, field.field)}
            </FieldLabel>
            {renderControl(
              controlField,
              {
                value: values[field.field],
                onChange: (value) => onChange(field.field, value),
                onBlur: () => {},
                ref: () => {},
                name: field.field,
                labelId,
                ...aria,
              },
              options[field.field] ?? [],
              locale,
            )}
            <FieldError
              id={errorId}
              errors={[errorMessage ? { message: errorMessage } : undefined]}
            />
          </Field>
        );
      })}
    </FieldGroup>
  );
}

export function RelationEditor({
  data,
  parentSlug,
  parentId,
  basePath,
  locale,
  runMutation,
}: {
  data: RelationEditorData;
  parentSlug: string;
  parentId: string;
  basePath: string;
  locale?: Locale;
  runMutation: RelationMutationAction;
}) {
  const router = useRouter();
  const timezone = useTimezone();
  const hydrated = useHydrated();
  const [pending, startTransition] = useTransition();
  const [rootError, setRootError] = useState<string | null>(null);
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [childId, setChildId] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] =
    useState<RelationEditorRow | null>(null);
  const editFormRef = useRef<HTMLFormElement | null>(null);
  const editTriggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [createValues, setCreateValues] = useState(() =>
    createInitialValues(data.fields, undefined, "create", timezone),
  );
  const [editValues, setEditValues] = useState<Record<string, unknown>>({});

  useEffect(() => {
    if (!editingId) return;
    const first = editFormRef.current?.querySelector<HTMLElement>(
      'input, select, textarea, button, [tabindex]:not([tabindex="-1"])',
    );
    first?.focus();
  }, [editingId]);
  const schema = useMemo(
    () => buildFieldsSchema(data.fields, locale),
    [data.fields, locale],
  );
  const createInitial = useMemo(
    () => createInitialValues(data.fields, undefined, "create", timezone),
    [data.fields, timezone],
  );

  const detailPath = `${basePath}/${parentSlug}/${parentId}`;
  const searchName = `re_${data.relation}_q`;
  const pageName = `re_${data.relation}_page`;
  const totalPages = Math.max(1, Math.ceil(data.total / data.perPage));
  const canReorder =
    data.capabilities.reorder &&
    data.rows.length > 1 &&
    data.total <= data.rows.length;

  function execute(
    changes: RuntimeRelationMutationInput["changes"],
    onSuccess?: () => void,
    onDone?: () => void,
  ) {
    setRootError(null);
    startTransition(async () => {
      const result = await runMutation({
        parentSlug,
        parentId,
        relation: data.relation,
        changes,
      });
      if (!result.ok) {
        const sourceErrors =
          result.fieldErrors ?? result.rowErrors?.[0]?.fieldErrors ?? {};
        const errors = Object.fromEntries(
          Object.entries(sourceErrors).map(([key, messages]) => [
            key,
            messages[0] ?? "",
          ]),
        );
        if (changes.some((change) => change.op === "update")) {
          setEditErrors(errors);
        } else {
          setCreateErrors(errors);
        }
        const firstMessage = Object.values(errors).find(Boolean);
        setRootError(
          result.message ??
            firstMessage ??
            translate(locale, "error.write"),
        );
        onDone?.();
        return;
      }
      toast.success(translate(locale, "shell.saved"));
      onSuccess?.();
      onDone?.();
      router.refresh();
    });
  }

  function submitCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hydrated) return;
    if (!childId) {
      setCreateErrors({});
      setRootError(translate(locale, "validation.required"));
      return;
    }
    const parsed = schema.safeParse(createValues);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "_form");
        next[key] ??= issue.message;
      }
      setCreateErrors(next);
      return;
    }
    setCreateErrors({});
    const values = prepareSubmitValues(
      data.fields,
      parsed.data as Record<string, unknown>,
      createValues,
      createInitial,
      "create",
      timezone,
    );
    execute([{ op: "create", childId, values }], () => {
      setChildId("");
      setCreateValues(createInitial);
    });
  }

  function startEdit(row: RelationEditorRow) {
    setEditingId(row.id);
    setEditErrors({});
    setEditValues(createInitialValues(data.fields, row.values, "edit", timezone));
  }

  function closeEdit(rowId: string | null) {
    setEditingId(null);
    if (!rowId) return;
    requestAnimationFrame(() => editTriggerRefs.current[rowId]?.focus());
  }

  function submitEdit(event: React.FormEvent<HTMLFormElement>, row: RelationEditorRow) {
    event.preventDefault();
    if (!hydrated) return;
    const initial = createInitialValues(data.fields, row.values, "edit", timezone);
    const parsed = schema.safeParse(editValues);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "_form");
        next[key] ??= issue.message;
      }
      setEditErrors(next);
      return;
    }
    setEditErrors({});
    const values = prepareSubmitValues(
      data.fields,
      parsed.data as Record<string, unknown>,
      editValues,
      initial,
      "edit",
      timezone,
    );
    execute([{ op: "update", id: row.id, values }], () => closeEdit(row.id));
  }

  function move(index: number, direction: -1 | 1) {
    const next = index + direction;
    if (next < 0 || next >= data.rows.length) return;
    const ids = data.rows.map((row) => row.id);
    const [current] = ids.splice(index, 1);
    if (!current) return;
    ids.splice(next, 0, current);
    execute([{ op: "reorder", ids }]);
  }

  function pageHref(page: number): string {
    const params = new URLSearchParams();
    if (data.search) params.set(searchName, data.search);
    if (page > 1) params.set(pageName, String(page));
    const query = params.toString();
    return query ? `${detailPath}?${query}` : detailPath;
  }

  return (
    <section className="flex flex-col gap-4" aria-labelledby={`relation-${data.relation}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`relation-${data.relation}`} className="text-lg font-semibold tracking-tight">
          {data.label}
        </h2>
        {data.searchable.length > 0 ? (
          <form action={detailPath} method="get" className="flex items-center gap-2">
            <Input
              type="search"
              name={searchName}
              defaultValue={data.search}
              placeholder={translate(locale, "relation.searchPlaceholder")}
              aria-label={translate(locale, "relation.searchPlaceholder")}
              className="h-11 sm:h-9"
            />
            <Button type="submit" size="sm" variant="secondary" className="min-h-11 sm:min-h-9">
              {translate(locale, "shell.search")}
            </Button>
          </form>
        ) : null}
      </div>

      {data.rows.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          {translate(locale, "relation.empty")}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.rows.map((row, index) => {
            const rowLabel =
              row.child?.display !== null && row.child?.display !== undefined
                ? String(row.child.display)
                : (row.childId ?? row.id);
            const editFormId = `edit-${data.relation}-${row.id}`;
            return (
            <li
              key={row.id}
              className="rounded-xl border bg-card p-3 text-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">
                    {rowLabel}
                  </p>
                  <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    {data.fields.map((field) => (
                      <div key={field.field} className="flex gap-1">
                        <dt>{resolveLocalized(field.label, locale, field.field)}:</dt>
                        <dd>{displayValue(row.values[field.field], locale)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {canReorder ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="min-h-11 sm:min-h-8"
                        disabled={pending || index === 0}
                        aria-label={`${translate(locale, "relation.reorderUp")} ${rowLabel}`}
                        onClick={() => move(index, -1)}
                      >
                        ↑
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="min-h-11 sm:min-h-8"
                        disabled={pending || index === data.rows.length - 1}
                        aria-label={`${translate(locale, "relation.reorderDown")} ${rowLabel}`}
                        onClick={() => move(index, 1)}
                      >
                        ↓
                      </Button>
                    </>
                  ) : null}
                  {data.capabilities.update ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="min-h-11 sm:min-h-8"
                      disabled={pending}
                      aria-label={`${translate(locale, "action.edit")} ${rowLabel}`}
                      aria-expanded={editingId === row.id}
                      aria-controls={editFormId}
                      ref={(node) => {
                        editTriggerRefs.current[row.id] = node;
                      }}
                      onClick={() =>
                        editingId === row.id ? closeEdit(row.id) : startEdit(row)
                      }
                    >
                      {translate(locale, "action.edit")}
                    </Button>
                  ) : null}
                  {data.capabilities.delete ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      className="min-h-11 sm:min-h-8"
                      disabled={pending}
                      aria-label={`${translate(locale, "relation.delete")} ${rowLabel}`}
                      aria-haspopup="dialog"
                      onClick={() => setPendingDelete(row)}
                    >
                      {translate(locale, "relation.delete")}
                    </Button>
                  ) : null}
                </div>
              </div>

              {editingId === row.id ? (
                <form
                  id={editFormId}
                  ref={editFormRef}
                  method="post"
                  onSubmit={(event) => submitEdit(event, row)}
                  aria-busy={hydrated ? undefined : true}
                  className="mt-3 flex flex-col gap-3 border-t pt-3"
                >
                  <HydrationFieldset hydrated={hydrated} locale={locale} className="flex flex-col gap-3">
                    <EditorFields
                      fields={data.fields}
                      values={editValues}
                      onChange={(field, value) =>
                        setEditValues((current) => ({ ...current, [field]: value }))
                      }
                      options={data.fieldOptions}
                      locale={locale}
                      scope={`edit-${data.relation}-${row.id}`}
                      errors={editErrors}
                    />
                    <div className="flex gap-2">
                      <Button type="submit" size="sm" disabled={!hydrated || pending} className="min-h-11 sm:min-h-8">
                        {translate(locale, "relation.save")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="min-h-11 sm:min-h-8"
                        onClick={() => closeEdit(row.id)}
                      >
                        {translate(locale, "relation.cancel")}
                      </Button>
                    </div>
                  </HydrationFieldset>
                </form>
              ) : null}
            </li>
            );
          })}
        </ul>
      )}

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {translate(locale, "shell.deleteTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {translate(locale, "relation.deleteConfirm")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>
              {translate(locale, "relation.cancel")}
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={() => {
                if (!pendingDelete) return;
                const target = pendingDelete;
                execute([{ op: "delete", id: target.id }], undefined, () =>
                  setPendingDelete(null),
                );
              }}
            >
              {pending ? <Spinner data-icon="inline-start" /> : null}
              {translate(locale, "relation.delete")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {totalPages > 1 ? (
        <div className="flex items-center gap-2 text-sm">
          {data.page > 1 ? (
            <Button asChild size="sm" variant="outline" className="min-h-11 sm:min-h-8">
              <Link href={pageHref(data.page - 1)}>{translate(locale, "relation.previous")}</Link>
            </Button>
          ) : null}
          <span className="text-muted-foreground">
            {translate(locale, "relation.page", {
              page: data.page,
              total: totalPages,
            })}
          </span>
          {data.page < totalPages ? (
            <Button asChild size="sm" variant="outline" className="min-h-11 sm:min-h-8">
              <Link href={pageHref(data.page + 1)}>{translate(locale, "relation.next")}</Link>
            </Button>
          ) : null}
        </div>
      ) : null}

      {rootError ? (
        <p role="alert" className="text-sm text-destructive">
          {rootError}
        </p>
      ) : null}

      {data.capabilities.create || data.capabilities.attach ? (
        <form
          method="post"
          onSubmit={submitCreate}
          aria-busy={hydrated ? undefined : true}
          className="flex flex-col gap-3 rounded-xl border p-4"
        >
          <HydrationFieldset hydrated={hydrated} locale={locale} className="flex flex-col gap-3">
            <h3 className="text-sm font-medium">{translate(locale, "relation.create")}</h3>
            <Field>
              <FieldLabel htmlFor={`relation-child-${data.relation}`}>
                {translate(locale, "relation.child")}
              </FieldLabel>
              <select
                id={`relation-child-${data.relation}`}
                value={childId}
                onChange={(event) => setChildId(event.target.value)}
                className="h-11 rounded-lg border border-input bg-transparent px-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-50 sm:h-9"
              >
                <option value="">{translate(locale, "shell.selectOption")}</option>
                {data.candidates.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
            <EditorFields
              fields={data.fields}
              values={createValues}
              onChange={(field, value) =>
                setCreateValues((current) => ({ ...current, [field]: value }))
              }
              options={data.fieldOptions}
              locale={locale}
              scope={`create-${data.relation}`}
              errors={createErrors}
            />
            <div>
              <Button type="submit" size="sm" disabled={!hydrated || pending} className="min-h-11 sm:min-h-8">
                {translate(locale, "relation.create")}
              </Button>
            </div>
          </HydrationFieldset>
        </form>
      ) : null}
    </section>
  );
}

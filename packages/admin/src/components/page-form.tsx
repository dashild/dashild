"use client";

import Link from "next/link";
import { useMemo, useState, useTransition, type ComponentType } from "react";

import {
  resolveLocalized,
  translate,
  type FieldDefinition,
  type Locale,
} from "@dashild/core";

import { buildFieldsSchema } from "../forms/schema.js";
import {
  initialFormValue,
  prepareSubmitValues,
  type FormMode,
} from "../forms/values.js";
import { useTimezone } from "../timezone-context.js";
import { HydrationFieldset, useHydrated } from "./form-hydration.js";
import { Button } from "../ui/button.js";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  type FieldAriaProps,
} from "../ui/field.js";
import { Spinner } from "../ui/spinner.js";
import { useRegistry, type FieldRendererProps } from "../registry.js";
import type { FormOption } from "../types.js";

import { isGroupField, renderControl } from "./resource-form.js";

/**
 * Reusable form for custom pages, wired to a Server Action.
 *
 * It reuses the resource field definitions and client validation schema while
 * keeping the page's own action fully responsible for server authorization and
 * persistence.
 */
export function PageForm({
  fields,
  action,
  defaultValues,
  options = {},
  submitLabel,
  cancelHref,
  locale,
  successMessage,
  mode,
  submitMode,
}: {
  fields: FieldDefinition[];
  action: (formData: FormData) => unknown | Promise<unknown>;
  defaultValues?: Record<string, unknown>;
  options?: Record<string, FormOption[]>;
  submitLabel?: string;
  cancelHref?: string;
  locale?: Locale;
  successMessage?: string;
  /** Editing preserves defaults/stored values; defaults to edit when defaultValues is provided. */
  mode?: FormMode;
  /** `patch` sends only changed fields on edit; `full` sends every field. */
  submitMode?: "patch" | "full";
}) {
  const registry = useRegistry();
  const timezone = useTimezone();
  const hydrated = useHydrated();
  const resolvedMode: FormMode =
    mode ?? (defaultValues === undefined ? "create" : "edit");
  const resolvedSubmitMode =
    submitMode ?? (resolvedMode === "edit" ? "patch" : "full");
  const schema = useMemo(
    () => buildFieldsSchema(fields, locale),
    [fields, locale],
  );
  const initialValues = useMemo(
    () =>
      Object.fromEntries(
        fields.map((field) => [
          field.field,
          initialFormValue(
            field,
            defaultValues?.[field.field],
            resolvedMode,
            timezone,
          ),
        ]),
      ),
    [fields, defaultValues, resolvedMode, timezone],
  );
  const [values, setValues] = useState<Record<string, unknown>>(() =>
    ({ ...initialValues }),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [rootError, setRootError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hydrated) return;
    setRootError(null);
    setSuccess(null);
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.length > 0 ? String(issue.path[0]) : "_form";
        next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});

    const submitValues = prepareSubmitValues(
      fields,
      parsed.data as Record<string, unknown>,
      values,
      initialValues,
      resolvedMode,
      timezone,
      resolvedSubmitMode,
    );
    const formData = new FormData();
    for (const field of fields) {
      if (!(field.field in submitValues)) continue;
      let value = submitValues[field.field];
      if (value === null) value = "";
      if (value === undefined) continue;
      if (Array.isArray(value)) {
        formData.set(field.field, JSON.stringify(value));
      } else {
        formData.set(field.field, String(value));
      }
    }

    startTransition(async () => {
      const result = await action(formData);
      if (result && typeof result === "object") {
        const candidate = result as {
          ok?: boolean;
          message?: string;
          fieldErrors?: Record<string, string[]>;
        };
        if (candidate.ok === false) {
          const next: Record<string, string> = {};
          for (const [field, messages] of Object.entries(
            candidate.fieldErrors ?? {},
          )) {
            next[field] = messages[0] ?? "";
          }
          setErrors(next);
          setRootError(candidate.message ?? translate(locale, "error.write"));
          return;
        }
        setSuccess(
          candidate.message ??
            successMessage ??
            translate(locale, "shell.saved"),
        );
        return;
      }
      setSuccess(successMessage ?? translate(locale, "shell.saved"));
    });
  }

  return (
    <form
      method="post"
      onSubmit={submit}
      aria-busy={hydrated ? undefined : true}
      className="flex max-w-2xl flex-col gap-6"
    >
      <HydrationFieldset hydrated={hydrated} locale={locale} className="flex flex-col gap-6">
        <FieldGroup>
        {fields.map((field) => {
          const controlId = `page-${field.field}`;
          const controlField = { ...field, field: controlId };
          const errorMessage = errors[field.field] || undefined;
          const errorId = `${controlId}-error`;
          const labelId = `${controlId}-label`;
          const aria: FieldAriaProps = errorMessage
            ? { "aria-invalid": true, "aria-describedby": errorId }
            : {};
          return (
            <Field
              key={field.field}
              data-invalid={Boolean(errorMessage)}
            >
              <FieldLabel
                id={labelId}
                htmlFor={isGroupField(field) ? undefined : controlId}
              >
                {resolveLocalized(field.label, locale, field.field)}
              </FieldLabel>
              {field.component && registry.fields[field.component] ? (
                (() => {
                  const Custom = registry.fields[
                    field.component
                  ] as ComponentType<FieldRendererProps & FieldAriaProps>;
                  return (
                    <Custom
                      field={controlField}
                      value={values[field.field]}
                      onChange={(value) =>
                        setValues((current) => ({
                          ...current,
                          [field.field]: value,
                        }))
                      }
                      onBlur={() => {}}
                      id={controlId}
                      name={field.field}
                      options={options[field.field] ?? []}
                      locale={locale}
                      {...aria}
                    />
                  );
                })()
              ) : field.type === "select" && field.options?.length ? (
                <select
                  id={controlId}
                  name={field.field}
                  value={
                    typeof values[field.field] === "string"
                      ? String(values[field.field])
                      : ""
                  }
                  onChange={(event) =>
                    setValues((current) => ({
                      ...current,
                      [field.field]: event.target.value,
                    }))
                  }
                  className="h-11 rounded-lg border border-input bg-transparent px-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-50 sm:h-9"
                  {...aria}
                >
                  <option value="">
                    {translate(locale, "shell.selectOption")}
                  </option>
                  {field.options.map((option) => {
                    const entry =
                      typeof option === "string"
                        ? { value: option, label: option }
                        : option;
                    return (
                      <option key={entry.value} value={entry.value}>
                        {resolveLocalized(entry.label, locale, entry.value)}
                      </option>
                    );
                  })}
                </select>
              ) : (
                renderControl(
                  controlField,
                  {
                    value: values[field.field],
                    onChange: (value) =>
                      setValues((current) => ({
                        ...current,
                        [field.field]: value,
                      })),
                    onBlur: () => {},
                    ref: () => {},
                    name: field.field,
                    labelId,
                    ...aria,
                  },
                  options[field.field] ?? [],
                  locale,
                )
              )}
              <FieldError
                id={errorId}
                errors={[errorMessage ? { message: errorMessage } : undefined]}
              />
            </Field>
          );
        })}
        {rootError ? (
          <p role="alert" className="text-sm text-destructive">
            {rootError}
          </p>
        ) : null}
        {success ? (
          <p
            role="status"
            className="rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-sm"
          >
            {success}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="submit"
            disabled={!hydrated || pending}
            className="min-h-11 sm:min-h-8"
          >
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {pending
              ? translate(locale, "shell.saving")
              : (submitLabel ?? translate(locale, "action.save"))}
          </Button>
          {cancelHref ? (
            <Button asChild variant="outline" className="min-h-11 sm:min-h-8">
              <Link href={cancelHref}>
                {translate(locale, "action.cancel")}
              </Link>
            </Button>
          ) : null}
        </div>
        </FieldGroup>
      </HydrationFieldset>
    </form>
  );
}

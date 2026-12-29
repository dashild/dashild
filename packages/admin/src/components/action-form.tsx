"use client";

import { useMemo, useState, type ComponentType } from "react";

import {
  resolveLocalized,
  translate,
  type ActionDefinition,
  type Locale,
} from "@dashild/core";

import { buildFieldsSchema } from "../forms/schema.js";
import {
  AlertDialogCancel,
  AlertDialogFooter,
} from "../ui/alert-dialog.js";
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

import { HydrationFieldset, useHydrated } from "./form-hydration.js";
import { isGroupField, renderControl } from "./resource-form.js";

function initialValue(field: NonNullable<ActionDefinition["form"]>[number]): unknown {
  if (field.type === "boolean") {
    if (field.default === undefined || field.default === null) {
      return field.tristate ? null : false;
    }
    return Boolean(field.default);
  }
  if (field.type === "relation" && field.multiple) return [];
  if (field.default === null || field.default === undefined) return "";
  return String(field.default);
}

/**
 * Collects field values declared on `ActionDefinition.form`, validates them
 * with the shared client schema and submits the parsed values to the action.
 */
export function ActionForm({
  action,
  locale,
  pending,
  options = {},
  onSubmit,
}: {
  action: ActionDefinition;
  locale?: Locale;
  pending: boolean;
  options?: Record<string, FormOption[]>;
  onSubmit: (values: Record<string, unknown>) => void;
}) {
  const fields = action.form ?? [];
  const registry = useRegistry();
  const hydrated = useHydrated();
  const schema = useMemo(
    () => buildFieldsSchema(fields, locale),
    [fields, locale],
  );
  const [values, setValues] = useState<Record<string, unknown>>(() =>
    Object.fromEntries(fields.map((field) => [field.field, initialValue(field)])),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hydrated) return;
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
    const data: Record<string, unknown> = { ...parsed.data };
    for (const field of fields) {
      if (data[field.field] === null && values[field.field] === "") {
        data[field.field] = "";
      }
    }
    onSubmit(data);
  }

  return (
    <form
      method="post"
      onSubmit={submit}
      aria-busy={hydrated ? undefined : true}
      className="flex flex-col gap-4"
    >
      <HydrationFieldset hydrated={hydrated} locale={locale} className="flex flex-col gap-4">
        <FieldGroup>
        {fields.map((field) => {
          const controlId = `action-${action.name}-${field.field}`;
          const controlField = { ...field, field: controlId };
          const errorMessage = errors[field.field] || undefined;
          const errorId = `${controlId}-error`;
          const labelId = `${controlId}-label`;
          const aria: FieldAriaProps = errorMessage
            ? { "aria-invalid": true, "aria-describedby": errorId }
            : {};
          return (
          <Field key={field.field} data-invalid={Boolean(errorMessage)}>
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
                value={typeof values[field.field] === "string" ? String(values[field.field]) : ""}
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    [field.field]: event.target.value,
                  }))
                }
                className="h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                {...aria}
              >
                <option value="">{translate(locale, "shell.selectOption")}</option>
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
        </FieldGroup>
        <AlertDialogFooter>
        <AlertDialogCancel disabled={pending} className="min-h-11 sm:min-h-8">
          {translate(locale, "action.cancel")}
        </AlertDialogCancel>
        <Button
          type="submit"
          variant={action.variant ?? "default"}
          disabled={!hydrated || pending}
          className="min-h-11 sm:min-h-8"
        >
          {pending ? <Spinner data-icon="inline-start" /> : null}
          {translate(locale, "shell.confirm")}
        </Button>
        </AlertDialogFooter>
      </HydrationFieldset>
    </form>
  );
}

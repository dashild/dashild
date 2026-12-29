"use client";

import Link from "next/link";
import { useMemo, useState, type ComponentType } from "react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import {
  resolveLocalized,
  translate,
  type ActionDefinition,
  type FieldDefinition,
  type Locale,
  type ResourceDefinition,
} from "@dashild/core";

import { Button } from "../ui/button.js";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  type FieldAriaProps,
} from "../ui/field.js";
import { Input } from "../ui/input.js";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "../ui/select.js";
import { Spinner } from "../ui/spinner.js";
import { Switch } from "../ui/switch.js";
import { Textarea } from "../ui/textarea.js";
import { buildFormSchema } from "../forms/schema.js";
import { initialFormValue, prepareSubmitValues } from "../forms/values.js";
import { useTimezone } from "../timezone-context.js";
import type { FormOption, RunAction, SaveAction } from "../types.js";

import { useRegistry, type FieldRendererProps } from "../registry.js";
import { ActionButton } from "./action-button.js";
import { BytesField } from "./bytes-field.js";
import { ColorField } from "./color-field.js";
import { HydrationFieldset, useHydrated } from "./form-hydration.js";
import { PhoneField } from "./phone-field.js";
import { RelationMultiSelect } from "./relation-multi-select.js";
import { UrlField } from "./url-field.js";

interface ResourceFormProps {
  slug: string;
  path: string;
  resource: ResourceDefinition;
  id?: string;
  values?: Record<string, unknown> | null;
  options: Record<string, FormOption[]>;
  actions: ActionDefinition[];
  actionOptions?: Record<string, Record<string, FormOption[]>>;
  saveAction: SaveAction;
  runAction: RunAction;
  locale?: Locale;
  /** Custom actions the server allowed for this user. */
  allowedActions?: string[];
}

type FormValues = Record<string, unknown>;

/** Fields rendered as a named group instead of one labelable control. */
export function isGroupField(field: FieldDefinition): boolean {
  return (
    field.type === "phone" ||
    (field.type === "relation" && Boolean(field.multiple))
  );
}

function ListField({
  id,
  value,
  onChange,
  onBlur,
  ...aria
}: {
  id: string;
  value: unknown;
  onChange: (value: unknown) => void;
  onBlur: () => void;
} & FieldAriaProps) {
  const [text, setText] = useState(() =>
    JSON.stringify(Array.isArray(value) ? value : [], null, 2),
  );

  return (
    <Textarea
      id={id}
      value={text}
      onChange={(event) => {
        const next = event.target.value;
        setText(next);
        try {
          const parsed = JSON.parse(next);
          if (Array.isArray(parsed)) onChange(parsed);
        } catch {
          // Keep the last valid array in the form until the JSON is fixed.
        }
      }}
      onBlur={onBlur}
      rows={4}
      className="font-mono text-xs"
      {...aria}
    />
  );
}

export function ResourceForm({
  slug,
  path,
  resource,
  id,
  values,
  options,
  actions,
  actionOptions,
  saveAction,
  runAction,
  locale,
  allowedActions,
}: ResourceFormProps) {
  const registry = useRegistry();
  const timezone = useTimezone();
  const hydrated = useHydrated();
  const mode = id ? "edit" : "create";
  const schema = useMemo(
    () => buildFormSchema(resource, locale),
    [locale, resource],
  );

  const defaultValues = useMemo(() => {
    const result: FormValues = {};
    for (const field of resource.form.fields) {
      result[field.field] = initialFormValue(
        field,
        values?.[field.field],
        mode,
        timezone,
      );
    }
    return result;
  }, [resource, values, mode, timezone]);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema) as unknown as Resolver<FormValues>,
    defaultValues,
  });

  const onSubmit = form.handleSubmit(async (data) => {
    if (!hydrated) return;
    const rawCurrent = form.getValues();
    const payload = prepareSubmitValues(
      resource.form.fields,
      data,
      rawCurrent,
      defaultValues,
      mode,
      timezone,
    );
    const result = await saveAction({ slug, id, values: payload });

    if (result.ok) return;

    for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
      form.setError(field, { message: messages[0] });
    }
    if (result.message) form.setError("root", { message: result.message });
  });

  const rootError = form.formState.errors.root?.message;

  return (
    <form
      method="post"
      onSubmit={onSubmit}
      aria-busy={hydrated ? undefined : true}
      className="flex max-w-2xl flex-col gap-6"
    >
      <HydrationFieldset hydrated={hydrated} locale={locale} className="flex flex-col gap-6">
        <FieldGroup>
        {resource.form.fields.map((field) => (
          <Controller
            key={field.field}
            control={form.control}
            name={field.field}
            render={({ field: control, fieldState }) => {
              const errorMessage = fieldState.error?.message;
              const errorId = `${field.field}-error`;
              const labelId = `${field.field}-label`;
              const aria: FieldAriaProps = errorMessage
                ? { "aria-invalid": true, "aria-describedby": errorId }
                : {};
              return (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel
                    id={labelId}
                    htmlFor={isGroupField(field) ? undefined : field.field}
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
                          field={field}
                          value={control.value}
                          onChange={control.onChange}
                          onBlur={control.onBlur}
                          id={field.field}
                          name={field.field}
                          options={options[field.field] ?? []}
                          locale={locale}
                          {...aria}
                        />
                      );
                    })()
                  ) : (
                    renderControl(
                      field,
                      {
                        value: control.value,
                        onChange: control.onChange,
                        onBlur: control.onBlur,
                        ref: control.ref,
                        name: control.name,
                        labelId,
                        ...aria,
                      },
                      options[field.field] ?? [],
                      locale,
                    )
                  )}
                  <FieldError id={errorId} errors={[fieldState.error]} />
                </Field>
              );
            }}
          />
        ))}

        {rootError ? (
          <p role="alert" className="text-sm text-destructive">
            {rootError}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          {actions.map((action) => {
            if (action.name === "save") {
              return (
                <Button
                  key={action.name}
                  type="submit"
                  variant={action.variant ?? "default"}
                  disabled={!hydrated || form.formState.isSubmitting}
                >
                  {form.formState.isSubmitting ? (
                    <Spinner data-icon="inline-start" />
                  ) : null}
                  {form.formState.isSubmitting
                    ? translate(locale, "shell.saving")
                    : resolveLocalized(
                        action.label,
                        locale,
                        translate(locale, "action.save"),
                      )}
                </Button>
              );
            }

            if (action.name === "cancel") {
              return (
                <Button
                  key={action.name}
                  asChild
                  variant={action.variant ?? "outline"}
                >
                  <Link href={`${path}/${slug}`}>
                    {resolveLocalized(
                      action.label,
                      locale,
                      translate(locale, "action.cancel"),
                    )}
                  </Link>
                </Button>
              );
            }

            if (allowedActions && !allowedActions.includes(action.name)) {
              return null;
            }

            return (
              <ActionButton
                key={action.name}
                action={action}
                slug={slug}
                id={id}
                getValues={() => form.getValues()}
                runAction={runAction}
                locale={locale}
                options={actionOptions?.[action.name]}
              />
            );
          })}
        </div>
        </FieldGroup>
      </HydrationFieldset>
    </form>
  );
}

function SelectOptions({ options }: { options: FormOption[] }) {
  const groups = new Map<string, FormOption[]>();
  for (const option of options) {
    const key = option.group ?? "";
    const list = groups.get(key) ?? [];
    list.push(option);
    groups.set(key, list);
  }

  const renderItem = (option: FormOption) => (
    <SelectItem key={option.value} value={option.value}>
      {option.label}
    </SelectItem>
  );

  if (groups.size === 1 && groups.has("")) {
    return <>{options.map(renderItem)}</>;
  }

  return (
    <>
      {[...groups.entries()].map(([group, items]) => (
        <SelectGroup key={group}>
          {group ? <SelectLabel>{group}</SelectLabel> : null}
          {items.map(renderItem)}
        </SelectGroup>
      ))}
    </>
  );
}

export function renderControl(
  field: FieldDefinition,
  control: {
    value: unknown;
    onChange: (value: unknown) => void;
    onBlur: () => void;
    ref: (instance: unknown) => void;
    name: string;
    labelId?: string;
  } & FieldAriaProps,
  options: FormOption[],
  locale?: Locale,
) {
  const id = field.field;
  const aria: FieldAriaProps = {
    ...(control["aria-invalid"]
      ? { "aria-invalid": true as const }
      : {}),
    ...(control["aria-describedby"]
      ? { "aria-describedby": control["aria-describedby"] }
      : {}),
  };

  switch (field.type) {
    case "boolean":
      if (field.tristate) {
        const selectValue =
          control.value === true
            ? "true"
            : control.value === false
              ? "false"
              : "__null__";
        return (
          <Select
            value={selectValue}
            onValueChange={(value) =>
              control.onChange(
                value === "__null__" ? null : value === "true",
              )
            }
          >
            <SelectTrigger id={id} className="w-full" {...aria}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__null__">
                {resolveLocalized(
                  field.nullLabel,
                  locale,
                  translate(locale, "shell.noValue"),
                )}
              </SelectItem>
              <SelectItem value="true">
                {resolveLocalized(
                  field.trueLabel,
                  locale,
                  translate(locale, "shell.yes"),
                )}
              </SelectItem>
              <SelectItem value="false">
                {resolveLocalized(
                  field.falseLabel,
                  locale,
                  translate(locale, "shell.no"),
                )}
              </SelectItem>
            </SelectContent>
          </Select>
        );
      }
      return (
        <Switch
          id={id}
          checked={Boolean(control.value)}
          onCheckedChange={control.onChange}
          {...aria}
        />
      );

    case "relation":
      if (field.multiple) {
        return (
          <RelationMultiSelect
            id={id}
            labelId={control.labelId}
            value={Array.isArray(control.value) ? control.value : []}
            onChange={control.onChange}
            options={options}
            locale={locale}
          />
        );
      }
      // Single relation uses the same select control.
      // falls through
    case "select":
    case "locale":
    case "timezone":
    case "country":
    case "currency": {
      const none = "__none__";
      const required = field.rules?.required ?? field.required;
      return (
        <Select
          value={
            typeof control.value === "string" && control.value !== ""
              ? control.value
              : undefined
          }
          onValueChange={(value) =>
            control.onChange(value === none ? "" : value)
          }
        >
          <SelectTrigger id={id} className="w-full" {...aria}>
            <SelectValue placeholder={translate(locale, "shell.selectOption")} />
          </SelectTrigger>
          <SelectContent>
            {required ? null : (
              <SelectItem value={none}>{translate(locale, "shell.noValue")}</SelectItem>
            )}
            <SelectOptions options={options} />
          </SelectContent>
        </Select>
      );
    }

    case "phone":
      return (
        <PhoneField
          id={id}
          labelId={control.labelId}
          field={field}
          value={control.value}
          onChange={control.onChange}
          onBlur={control.onBlur}
          options={options}
          locale={locale}
        />
      );

    case "color":
      return (
        <ColorField
          id={id}
          field={field}
          value={control.value}
          onChange={control.onChange}
          onBlur={control.onBlur}
          locale={locale}
        />
      );

    case "url":
      return (
        <UrlField
          id={id}
          field={field}
          value={control.value}
          onChange={control.onChange}
          onBlur={control.onBlur}
          locale={locale}
        />
      );

    case "time":
      return (
        <Input
          id={id}
          type="time"
          step={field.withSeconds ? 1 : 60}
          value={typeof control.value === "string" ? control.value : ""}
          onChange={(event) => control.onChange(event.target.value)}
          onBlur={control.onBlur}
          {...aria}
        />
      );

    case "textarea":
      return (
        <Textarea
          id={id}
          value={typeof control.value === "string" ? control.value : ""}
          onChange={(event) => control.onChange(event.target.value)}
          onBlur={control.onBlur}
          rows={4}
          {...aria}
        />
      );

    case "bytes":
      return (
        <BytesField
          id={id}
          value={control.value}
          onChange={control.onChange}
          onBlur={control.onBlur}
          locale={locale}
        />
      );

    case "json":
      return (
        <Textarea
          id={id}
          value={typeof control.value === "string" ? control.value : ""}
          onChange={(event) => control.onChange(event.target.value)}
          onBlur={control.onBlur}
          rows={6}
          className="font-mono text-xs"
          {...aria}
        />
      );

    case "list":
      return (
        <ListField
          id={id}
          value={control.value}
          onChange={control.onChange}
          onBlur={control.onBlur}
          {...aria}
        />
      );

    case "date":
    case "datetime":
      return (
        <Input
          id={id}
          type={field.type === "date" ? "date" : "datetime-local"}
          step={field.type === "datetime" ? 1 : undefined}
          value={typeof control.value === "string" ? control.value : ""}
          onChange={(event) => control.onChange(event.target.value)}
          onBlur={control.onBlur}
          {...aria}
        />
      );

    case "number":
      return (
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          step="any"
          value={typeof control.value === "string" ? control.value : ""}
          onChange={(event) => control.onChange(event.target.value)}
          onBlur={control.onBlur}
          {...aria}
        />
      );

    case "email":
    case "password":
      return (
        <Input
          id={id}
          type={field.type}
          value={typeof control.value === "string" ? control.value : ""}
          onChange={(event) => control.onChange(event.target.value)}
          onBlur={control.onBlur}
          {...aria}
        />
      );

    default:
      return (
        <Input
          id={id}
          type="text"
          value={typeof control.value === "string" ? control.value : ""}
          onChange={(event) => control.onChange(event.target.value)}
          onBlur={control.onBlur}
          {...aria}
        />
      );
  }
}

import {
  resolveFormFieldOptions,
  resolveLocalized,
  type CurrentUser,
  type FieldDefinition,
  type LocalizedText,
  type PageDefinition,
  type PageRenderContext,
} from "@dashild/core";

import { PageForm } from "./components/page-form.js";
import type { FormOption } from "./types.js";

export interface FormPageOptions<TUser extends CurrentUser = CurrentUser> {
  slug: string;
  label: LocalizedText;
  icon?: string;
  group?: LocalizedText;
  canView?: PageDefinition<TUser>["canView"];
  fields: FieldDefinition[];
  /** Server Action receiving the form data; authorize it on the server. */
  action: (formData: FormData) => unknown | Promise<unknown>;
  options?: Record<string, FormOption[]>;
  defaultValues?: Record<string, unknown>;
  /** Optional server loader for singleton defaults. */
  load?: (
    context: PageRenderContext<TUser>,
  ) =>
    | Record<string, unknown>
    | null
    | Promise<Record<string, unknown> | null>;
  description?: LocalizedText;
  submitLabel?: LocalizedText;
  cancelHref?: string;
  successMessage?: LocalizedText;
}

/**
 * Declares a custom page backed by one server form (for singleton settings and
 * configuration screens). The page keeps the normal shell, navigation and
 * `canView` authorization; the Server Action remains the security boundary.
 */
export function defineFormPage<TUser extends CurrentUser = CurrentUser>(
  options: FormPageOptions<TUser>,
): PageDefinition<TUser> {
  return {
    slug: options.slug,
    label: options.label,
    ...(options.icon ? { icon: options.icon } : {}),
    ...(options.group ? { group: options.group } : {}),
    ...(options.canView ? { canView: options.canView } : {}),
    async render(context) {
      const values = options.load
        ? ((await options.load(context)) ?? options.defaultValues)
        : options.defaultValues;
      const fieldOptions = resolveFormFieldOptions(
        options.fields,
        context.locale,
        context.timezone,
        options.options,
        context.formatLocale,
      );
      return (
        <div className="flex max-w-2xl flex-col gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {resolveLocalized(options.label, context.locale)}
            </h1>
            {options.description ? (
              <p className="text-sm text-muted-foreground">
                {resolveLocalized(options.description, context.locale)}
              </p>
            ) : null}
          </div>
          <PageForm
            fields={options.fields}
            action={options.action}
            options={fieldOptions}
            defaultValues={values}
            submitLabel={
              options.submitLabel
                ? resolveLocalized(options.submitLabel, context.locale)
                : undefined
            }
            cancelHref={options.cancelHref}
            successMessage={
              options.successMessage
                ? resolveLocalized(options.successMessage, context.locale)
                : undefined
            }
            locale={context.locale}
          />
        </div>
      );
    },
  };
}

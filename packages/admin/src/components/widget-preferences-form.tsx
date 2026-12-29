"use client";

import { useActionState } from "react";

import {
  translate,
  type Locale,
  type WidgetPreferences,
} from "@dashild/core";

import type { WidgetPreferencesAction } from "../types.js";
import { Button } from "../ui/button.js";
import { Input } from "../ui/input.js";
import { Spinner } from "../ui/spinner.js";
import type { DashboardWidget } from "../widgets.js";

interface FeedbackState {
  ok: boolean;
  message?: string;
}

function isNextControlFlow(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const digest = (error as { digest?: unknown }).digest;
  return (
    typeof digest === "string" &&
    (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_NOT_FOUND"))
  );
}

/**
 * Native dashboard customisation form. It accepts either a typed
 * `WidgetPreferencesSaveResult` or a legacy action returning nothing, and
 * exposes success/error feedback through status/alert live regions.
 */
export function WidgetPreferencesForm({
  widgets,
  preferences,
  action,
  locale,
}: {
  widgets: DashboardWidget[];
  preferences: WidgetPreferences | null;
  action: WidgetPreferencesAction;
  locale?: Locale;
}) {
  const [feedback, formAction, pending] = useActionState<
    FeedbackState | null,
    FormData
  >(
    async (_previous, formData) => {
      try {
        const result = await action(formData);
        if (result && typeof result === "object") {
          return {
            ok: Boolean(result.ok),
            ...(typeof result.message === "string" && result.message
              ? { message: result.message }
              : {}),
          };
        }
        return { ok: true };
      } catch (error) {
        if (isNextControlFlow(error)) throw error;
        return {
          ok: false,
          message: translate(locale, "widget.preferencesFailed"),
        };
      }
    },
    null,
  );

  return (
    <details className="rounded-xl border p-3">
      <summary className="cursor-pointer text-sm font-medium">
        {translate(locale, "widget.customize")}
      </summary>
      <form action={formAction} className="mt-3 flex flex-col gap-3">
        <input
          type="hidden"
          name="widgetIds"
          value={JSON.stringify(widgets.map((widget) => widget.id))}
        />
        {widgets.map((widget, index) => {
          const order = preferences?.order?.indexOf(widget.id) ?? -1;
          const hidden = preferences?.hidden?.includes(widget.id) ?? false;
          const width = preferences?.widths?.[widget.id] ?? widget.width;
          const widgetLabel = widget.title ?? widget.id;
          return (
            <fieldset
              key={widget.id}
              className="flex flex-wrap items-end gap-3 border-t pt-3 first:border-t-0 first:pt-0"
            >
              <legend className="min-w-40 flex-1 text-sm font-medium">
                {widgetLabel}
              </legend>
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                {translate(locale, "widget.order")}
                <Input
                  type="number"
                  name={`order:${widget.id}`}
                  defaultValue={order >= 0 ? order : index}
                  disabled={pending}
                  className="h-9 w-20"
                  aria-label={`${translate(locale, "widget.order")}: ${widgetLabel}`}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                {translate(locale, "widget.width")}
                <select
                  name={`width:${widget.id}`}
                  defaultValue={width}
                  disabled={pending}
                  className="h-9 rounded-md border border-input bg-transparent px-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label={`${translate(locale, "widget.width")}: ${widgetLabel}`}
                >
                  {["full", "half", "third", "two-thirds"].map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 pb-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  name={`hidden:${widget.id}`}
                  defaultChecked={hidden}
                  disabled={pending}
                  className="disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label={`${translate(locale, "widget.hidden")}: ${widgetLabel}`}
                />
                {translate(locale, "widget.hidden")}
              </label>
            </fieldset>
          );
        })}
        {feedback ? (
          feedback.ok ? (
            <p
              role="status"
              aria-atomic="true"
              className="rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-sm"
            >
              {feedback.message ??
                translate(locale, "widget.preferencesSaved")}
            </p>
          ) : (
            <p
              role="alert"
              aria-atomic="true"
              className="rounded-md border border-destructive/40 bg-background px-3 py-2 text-sm text-destructive"
            >
              {feedback.message ??
                translate(locale, "widget.preferencesFailed")}
            </p>
          )
        ) : null}
        <div>
          <Button
            type="submit"
            size="sm"
            variant="secondary"
            disabled={pending}
            className="min-h-11 sm:min-h-8"
          >
            {pending ? (
              <Spinner data-icon="inline-start" aria-hidden="true" />
            ) : null}
            {pending
              ? translate(locale, "shell.saving")
              : translate(locale, "shell.apply")}
          </Button>
        </div>
      </form>
    </details>
  );
}

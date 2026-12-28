"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import {
  resolveLocalized,
  translate,
  type ActionDefinition,
  type Locale,
} from "@dashild/core";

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
import { Spinner } from "../ui/spinner.js";
import type { FormOption, RunAction } from "../types.js";

import { useIcons } from "../icon-context.js";
import { ActionForm } from "./action-form.js";
import { resolveIcon } from "./icon-map.js";

interface ActionButtonProps {
  action: ActionDefinition;
  slug: string;
  id?: string;
  getValues?: () => Record<string, unknown>;
  runAction: RunAction;
  locale?: Locale;
  options?: Record<string, FormOption[]>;
  size?: "sm" | "default";
}

/** Success feedback shown when an action result does not carry its own message. */
export function actionSuccessMessage(locale?: Locale): string {
  return translate(locale, "shell.actionDone");
}

/**
 * Botón de una acción personalizada.
 *
 * La lógica no vive aquí: `runAction` es la acción genérica de servidor, que
 * resuelve el handler por nombre. Esto solo maneja confirmación, pending y
 * feedback.
 */
export function ActionButton({
  action,
  slug,
  id,
  getValues,
  runAction,
  locale,
  options,
  size = "sm",
}: ActionButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const icons = useIcons();
  const Icon = resolveIcon(action.icon, icons);
  const label = resolveLocalized(action.label, locale, action.name);
  const variant = action.variant ?? "outline";
  const hasForm = Boolean(action.form?.length);

  if (action.href) {
    return (
      <Button asChild size={size} variant={variant}>
        <Link href={action.href.replace("{id}", id ?? "")}>
          {Icon ? <Icon data-icon="inline-start" /> : null}
          {label}
        </Link>
      </Button>
    );
  }

  function execute(formValues?: Record<string, unknown>) {
    startTransition(async () => {
      const baseValues = getValues?.();
      const values = hasForm
        ? formValues
        : formValues !== undefined || baseValues !== undefined
          ? { ...(baseValues ?? {}), ...(formValues ?? {}) }
          : undefined;
      const result = await runAction({
        slug,
        name: action.name,
        id,
        values,
        data: action.data,
      });

      setOpen(false);

      if (!result.ok) {
        toast.error(result.message ?? translate(locale, "error.actionFailed"));
        return;
      }

      toast.success(result.message ?? actionSuccessMessage(locale));
      router.refresh();
      if (result.href) router.push(result.href);
    });
  }

  return (
    <>
      <Button
        type="button"
        size={size}
        variant={variant}
        disabled={pending}
        onClick={() =>
          hasForm || action.confirm ? setOpen(true) : execute()
        }
      >
        {pending ? (
          <Spinner data-icon="inline-start" />
        ) : Icon ? (
          <Icon data-icon="inline-start" />
        ) : null}
        {label}
      </Button>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{label}</AlertDialogTitle>
            <AlertDialogDescription>
              {action.confirm && typeof action.confirm !== "boolean"
                ? resolveLocalized(action.confirm, locale)
                : translate(locale, "shell.confirmAction")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {hasForm ? (
            <ActionForm
              action={action}
              locale={locale}
              pending={pending}
              options={options}
              onSubmit={execute}
            />
          ) : (
            <AlertDialogFooter>
              <AlertDialogCancel disabled={pending}>{translate(locale, "action.cancel")}</AlertDialogCancel>
              <Button
                type="button"
                variant={variant}
                onClick={() => execute()}
                disabled={pending}
              >
                {pending ? <Spinner data-icon="inline-start" /> : null}
                {translate(locale, "shell.confirm")}
              </Button>
            </AlertDialogFooter>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

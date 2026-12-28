"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Eye, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import type { ElementType } from "react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu.js";
import { Spinner } from "../ui/spinner.js";
import type { DeleteAction, FormOption, RunAction } from "../types.js";

import { useIcons } from "../icon-context.js";
import { ActionForm } from "./action-form.js";
import { resolveIcon, type IconMap } from "./icon-map.js";

interface RowActionsProps {
  slug: string;
  id: string;
  actions: ActionDefinition[];
  viewHref: string;
  editHref: string;
  deleteAction: DeleteAction;
  runAction: RunAction;
  locale?: Locale;
  actionOptions?: Record<string, Record<string, FormOption[]>>;
  /** Larger targets and menu rows for mobile card lists. */
  touch?: boolean;
  /** Visible row label used to disambiguate the trigger's accessible name. */
  rowLabel?: string;
}

type Pending =
  | { kind: "delete" }
  | { kind: "action"; action: ActionDefinition };

function iconFor(
  action: ActionDefinition,
  icons: IconMap,
): ElementType | undefined {
  if (action.name === "view") return Eye;
  if (action.name === "edit") return Pencil;
  if (action.name === "delete") return Trash2;
  return resolveIcon(action.icon, icons);
}

export function RowActions({
  slug,
  id,
  actions,
  viewHref,
  editHref,
  deleteAction,
  runAction,
  locale,
  actionOptions,
  touch = false,
  rowLabel,
}: RowActionsProps) {
  const router = useRouter();
  const icons = useIcons();
  const [pendingConfirm, setPendingConfirm] = useState<Pending | null>(null);
  const [pending, startTransition] = useTransition();

  if (actions.length === 0) return null;

  const targetLabel = rowLabel?.trim();
  const actionsLabel = targetLabel
    ? translate(locale, "shell.actionsFor", { label: targetLabel })
    : translate(locale, "shell.actions");

  function execute(
    target: Pending,
    formValues?: Record<string, unknown>,
  ) {
    startTransition(async () => {
      if (target.kind === "delete") {
        const result = await deleteAction({ slug, id });
        setPendingConfirm(null);
        if (!result.ok) {
          toast.error(result.message ?? translate(locale, "error.deleteFailed"));
        }
        return;
      }

      const { action } = target;
      const result = await runAction({
        slug,
        name: action.name,
        id,
        values: formValues,
        data: action.data,
      });
      setPendingConfirm(null);

      if (!result.ok) {
        toast.error(result.message ?? translate(locale, "error.actionFailed"));
        return;
      }

      toast.success(result.message ?? translate(locale, "shell.actionDone"));
      router.refresh();
      if (result.href) router.push(result.href);
    });
  }

  function select(action: ActionDefinition) {
    if (action.form?.length || action.confirm) {
      setPendingConfirm({ kind: "action", action });
    } else {
      execute({ kind: "action", action });
    }
  }

  const isDelete = pendingConfirm?.kind === "delete";
  const pendingAction =
    pendingConfirm?.kind === "action" ? pendingConfirm.action : undefined;
  const title = isDelete
    ? translate(locale, "shell.deleteTitle")
    : resolveLocalized(
        pendingAction?.label,
        locale,
        translate(locale, "shell.confirm"),
      );
  const description = isDelete
    ? translate(locale, "action.deleteConfirm")
    : pendingAction?.confirm && typeof pendingAction.confirm !== "boolean"
      ? resolveLocalized(pendingAction.confirm, locale)
      : translate(locale, "shell.confirmAction");

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className={touch ? "size-11" : undefined}
            aria-label={actionsLabel}
          >
            <MoreHorizontal />
            <span className="sr-only">{translate(locale, "shell.actions")}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuGroup>
            {actions.map((action) => {
              const Icon = iconFor(action, icons);
              const label = resolveLocalized(action.label, locale, action.name);

              if (action.name === "view") {
                return (
                  <DropdownMenuItem
                    key={action.name}
                    asChild
                    className={touch ? "min-h-11" : undefined}
                  >
                    <Link href={viewHref}>
                      <Eye />
                      {label}
                    </Link>
                  </DropdownMenuItem>
                );
              }

              if (action.name === "edit") {
                return (
                  <DropdownMenuItem
                    key={action.name}
                    asChild
                    className={touch ? "min-h-11" : undefined}
                  >
                    <Link href={editHref}>
                      <Pencil />
                      {label}
                    </Link>
                  </DropdownMenuItem>
                );
              }

              if (action.name === "delete") {
                return (
                  <DropdownMenuItem
                    key={action.name}
                    variant="destructive"
                    className={touch ? "min-h-11" : undefined}
                    onSelect={(event) => {
                      event.preventDefault();
                      setPendingConfirm({ kind: "delete" });
                    }}
                  >
                    <Trash2 />
                    {label}
                  </DropdownMenuItem>
                );
              }

              if (action.href) {
                return (
                  <DropdownMenuItem
                    key={action.name}
                    asChild
                    className={touch ? "min-h-11" : undefined}
                  >
                    <Link href={action.href.replace("{id}", id)}>
                      {Icon ? <Icon /> : null}
                      {label}
                    </Link>
                  </DropdownMenuItem>
                );
              }

              return (
                <DropdownMenuItem
                  key={action.name}
                  className={touch ? "min-h-11" : undefined}
                  onSelect={(event) => {
                    event.preventDefault();
                    select(action);
                  }}
                >
                  {Icon ? <Icon /> : null}
                  {label}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog
        open={pendingConfirm !== null}
        onOpenChange={(open) => {
          if (!open) setPendingConfirm(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          {!isDelete && pendingAction?.form?.length ? (
            <ActionForm
              action={pendingAction}
              locale={locale}
              pending={pending}
              options={actionOptions?.[pendingAction.name]}
              onSubmit={(values) =>
                pendingConfirm && execute(pendingConfirm, values)
              }
            />
          ) : (
            <AlertDialogFooter>
              <AlertDialogCancel
                disabled={pending}
                className="min-h-11 sm:min-h-8"
              >
                {translate(locale, "action.cancel")}
              </AlertDialogCancel>
              <Button
                type="button"
                className="min-h-11 sm:min-h-8"
                variant={
                  isDelete
                    ? "destructive"
                    : (pendingAction?.variant ?? "default")
                }
                disabled={pending}
                onClick={() => pendingConfirm && execute(pendingConfirm)}
              >
                {pending ? <Spinner data-icon="inline-start" /> : null}
                {isDelete ? translate(locale, "action.delete") : translate(locale, "shell.confirm")}
              </Button>
            </AlertDialogFooter>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

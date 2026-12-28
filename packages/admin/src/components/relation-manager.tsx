"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import {
  resolveLocalized,
  translate,
  type Locale,
} from "@dashild/core";
import type {
  RelationActionInput,
  RelationManagerData,
} from "@dashild/core/server";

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
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table.js";
import type { SaveResult } from "../types.js";

import { CellValue } from "./cell-value.js";
import { rowLabelFor } from "./row-label.js";

interface RelationManagerProps {
  data: RelationManagerData[];
  parentSlug: string;
  parentId: string;
  basePath: string;
  locale?: Locale;
  runAction: (input: RelationActionInput) => Promise<SaveResult>;
}

function isDetach(operation: string): boolean {
  return operation === "detach" || operation === "dissociate";
}

export function RelationManager({
  data,
  parentSlug,
  parentId,
  basePath,
  locale,
  runAction,
}: RelationManagerProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [pendingDelete, setPendingDelete] = useState<{
    relation: RelationManagerData;
    childId: string;
  } | null>(null);

  if (data.length === 0) return null;

  function execute(
    relation: RelationManagerData,
    operation: RelationActionInput["operation"],
    childId: string,
    onDone?: () => void,
  ) {
    startTransition(async () => {
      const result = await runAction({
        parentSlug,
        parentId,
        relation: relation.field,
        operation,
        childId,
      });
      if (!result.ok) {
        toast.error(result.message ?? translate(locale, "error.actionFailed"));
        onDone?.();
        return;
      }
      toast.success(translate(locale, "shell.actionDone"));
      onDone?.();
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-8">
      {data.map((relation) => {
        const operation =
          relation.kind === "m2m" ? "attach" : "associate";
        const detachOperation =
          relation.kind === "m2m" ? "detach" : "dissociate";
        const selectedId = selected[relation.field] ?? "";
        const detachLabel =
          relation.kind === "m2m"
            ? translate(locale, "relation.detach")
            : translate(locale, "relation.dissociate");
        const attachLabel =
          relation.kind === "m2m"
            ? translate(locale, "relation.attach")
            : translate(locale, "relation.associate");

        const relationHeadingId = `relation-manager-${relation.field}`;

        return (
          <section
            key={relation.field}
            aria-labelledby={relationHeadingId}
            className="flex flex-col gap-3"
          >
            <div>
              <h2
                id={relationHeadingId}
                className="text-lg font-semibold tracking-tight"
              >
                {relation.label}
              </h2>
              <p className="text-sm text-muted-foreground">
                {relation.kind === "m2m"
                  ? translate(locale, "relation.kindManyToMany")
                  : translate(locale, "relation.kindOneToMany")}
              </p>
            </div>

            {relation.rows.length === 0 ? (
              <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                {translate(locale, "relation.empty")}
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border">
                <Table>
                  <TableCaption className="sr-only">
                    {relation.label}
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      {relation.columns.map((column) => (
                        <TableHead key={column.field} scope="col">
                          {resolveLocalized(column.label, locale, column.field)}
                        </TableHead>
                      ))}
                      <TableHead scope="col" className="w-12 text-right">
                        <span className="sr-only">
                          {translate(locale, "shell.actions")}
                        </span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {relation.rows.map((row) => {
                      const id = String(row.id);
                      const rowLabel = rowLabelFor(row, relation.columns) || id;
                      return (
                        <TableRow key={id}>
                          {relation.columns.map((column) => (
                            <TableCell key={column.field}>
                              <CellValue
                                value={row[column.field]}
                                row={row}
                                column={column}
                                locale={locale}
                              />
                            </TableCell>
                          ))}
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button asChild variant="ghost" size="sm">
                                <Link
                                  href={`${basePath}/${relation.childSlug}/${id}/edit`}
                                  aria-label={`${translate(locale, "action.edit")} ${rowLabel}`}
                                >
                                  {translate(locale, "action.edit")}
                                </Link>
                              </Button>
                              {relation.canDissociate ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={pending}
                                  aria-label={`${detachLabel} ${rowLabel}`}
                                  onClick={() =>
                                    execute(relation, detachOperation, id)
                                  }
                                >
                                  {detachLabel}
                                </Button>
                              ) : null}
                              {relation.canDelete ? (
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  disabled={pending}
                                  aria-label={`${translate(locale, "action.delete")} ${rowLabel}`}
                                  aria-haspopup="dialog"
                                  onClick={() =>
                                    setPendingDelete({ relation, childId: id })
                                  }
                                >
                                  {translate(locale, "action.delete")}
                                </Button>
                              ) : null}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={`${basePath}/${relation.childSlug}/create`}>
                  {translate(locale, "relation.createRelated")}
                </Link>
              </Button>

              {relation.canAssociate && relation.candidates.length > 0 ? (
                <>
                  <select
                    className="h-7 rounded-lg border border-input bg-transparent px-2 text-sm"
                    value={selectedId}
                    onChange={(event) =>
                      setSelected((current) => ({
                        ...current,
                        [relation.field]: event.target.value,
                      }))
                    }
                    aria-label={translate(locale, "relation.selectRelated")}
                  >
                    <option value="">
                      {translate(locale, "relation.selectPlaceholder")}
                    </option>
                    {relation.candidates.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    disabled={pending || selectedId === ""}
                    onClick={() =>
                      selectedId && execute(relation, operation, selectedId)
                    }
                  >
                    {attachLabel}
                  </Button>
                </>
              ) : null}
            </div>
          </section>
        );
      })}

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
              {translate(locale, "action.deleteConfirm")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>
              {translate(locale, "action.cancel")}
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={() => {
                if (!pendingDelete) return;
                const target = pendingDelete;
                execute(target.relation, "delete", target.childId, () =>
                  setPendingDelete(null),
                );
              }}
            >
              {pending ? <Spinner data-icon="inline-start" /> : null}
              {translate(locale, "action.delete")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

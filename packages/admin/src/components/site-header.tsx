"use client";

import { useId, type ReactNode } from "react";
import { Check, ChevronDown, Monitor, Moon, Sun } from "lucide-react";

import { translate, type Locale } from "@dashild/core";
import Link from "next/link";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../ui/breadcrumb.js";
import { Button } from "../ui/button.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu.js";
import { Separator } from "../ui/separator.js";
import { SidebarTrigger } from "../ui/sidebar.js";
import type { ThemeMode } from "../theme.js";

interface SiteHeaderProps {
  section: string;
  path: string;
  theme: ThemeMode;
  themeToggle: boolean;
  nextPath: string;
  themeAction?: (formData: FormData) => Promise<void>;
  locale?: Locale;
  headerSlot?: ReactNode;
}

const THEME_OPTIONS = [
  { value: "system", labelKey: "shell.themeSystem", icon: Monitor },
  { value: "light", labelKey: "shell.themeLight", icon: Sun },
  { value: "dark", labelKey: "shell.themeDark", icon: Moon },
] as const satisfies ReadonlyArray<{
  value: ThemeMode;
  labelKey: "shell.themeSystem" | "shell.themeLight" | "shell.themeDark";
  icon: typeof Sun;
}>;

export function SiteHeader({
  section,
  path,
  theme,
  themeToggle,
  nextPath,
  themeAction,
  locale,
  headerSlot,
}: SiteHeaderProps) {
  const formId = useId();
  const current = THEME_OPTIONS.find((option) => option.value === theme) ?? THEME_OPTIONS[0];
  const CurrentIcon = current.icon;

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
      <SidebarTrigger
        className="-ml-1"
        srLabel={translate(locale, "shell.toggleSidebar")}
      />
      <Separator orientation="vertical" className="mr-1 h-4" />
      <Breadcrumb label={translate(locale, "shell.breadcrumb")}>
        <BreadcrumbList>
          <BreadcrumbItem className="hidden md:block">
            <BreadcrumbLink asChild>
              <Link href={path}>{translate(locale, "shell.administration")}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator className="hidden md:block" />
          <BreadcrumbItem>
            <BreadcrumbPage>{section}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="ml-auto flex items-center gap-2">
        {headerSlot}
        {themeToggle && themeAction ? (
          <>
            <form id={formId} action={themeAction} className="hidden">
              <input type="hidden" name="next" value={nextPath} />
            </form>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 gap-2 px-2.5 sm:min-h-9"
                  aria-label={`${translate(locale, "shell.changeTheme")}: ${translate(locale, current.labelKey)}`}
                >
                  <CurrentIcon className="size-4" aria-hidden="true" />
                  <span className="hidden text-sm sm:inline">
                    {translate(locale, current.labelKey)}
                  </span>
                  <ChevronDown className="size-3.5 opacity-70" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuLabel>{translate(locale, "shell.theme")}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {THEME_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const selected = option.value === theme;
                  return (
                    <DropdownMenuItem key={option.value} asChild>
                      <button
                        type="submit"
                        form={formId}
                        name="mode"
                        value={option.value}
                        className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm outline-hidden select-none focus-visible:bg-accent focus-visible:text-accent-foreground sm:min-h-8"
                        aria-current={selected ? "true" : undefined}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                        <span>{translate(locale, option.labelKey)}</span>
                        {selected ? (
                          <Check className="ml-auto size-4" aria-hidden="true" />
                        ) : null}
                      </button>
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : null}
      </div>
    </header>
  );
}

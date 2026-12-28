"use client";

import { Suspense, useEffect, type ReactNode } from "react";

import { cn } from "cn";

import {
  translate,
  type Locale,
  type PanelBrand,
  type PanelColor,
} from "@dashild/core";

import { SidebarInset, SidebarProvider } from "../ui/sidebar.js";
import { Toaster } from "../ui/sonner.js";
import { TooltipProvider } from "../ui/tooltip.js";
import { AppSidebar } from "./app-sidebar.js";
import { FlashToast } from "./flash-toast.js";
import type { NavGroup } from "./nav-main.js";
import { PanelTheme } from "./panel-theme.js";
import { SiteHeader } from "./site-header.js";
import { FormatLocaleProvider } from "../format-locale-context.js";
import { TimezoneProvider } from "../timezone-context.js";
import { maxWidthClass, type ThemeMode } from "../theme.js";

export interface AdminShellProps {
  title: string;
  path: string;
  section: string;
  theme: ThemeMode;
  primary?: PanelColor;
  themeToggle: boolean;
  nextPath: string;
  maxContentWidth?: "sm" | "md" | "lg" | "xl" | "full";
  sidebarCollapsible?: "icon" | "offcanvas" | "none";
  groups: NavGroup[];
  user: { name: string; email: string };
  signOut?: () => Promise<void>;
  organizations?: { id: string; name: string }[];
  activeOrganizationId?: string | null;
  switchOrganization?: (formData: FormData) => Promise<void>;
  themeAction?: (formData: FormData) => Promise<void>;
  locale?: Locale;
  /** Regional BCP 47 locale for Intl formatting. */
  formatLocale?: string;
  /** Optional server-rendered header extension (notifications, search, ...). */
  headerSlot?: ReactNode;
  /** IANA timezone used to format dates consistently on server and client. */
  timezone?: string;
  accountHref?: string;
  brand?: PanelBrand;
  children: React.ReactNode;
}

/**
 * Panel shell.
 *
 * The page keeps the server-only work (session, policies, data loading) and
 * hands the shell serializable data plus server actions. The shell itself is
 * reusable by any app and never imports Prisma or the app's panel config.
 */
export function AdminShell({
  title,
  path,
  section,
  theme,
  primary,
  themeToggle,
  nextPath,
  maxContentWidth,
  sidebarCollapsible,
  groups,
  user,
  signOut,
  organizations,
  activeOrganizationId = null,
  switchOrganization,
  themeAction,
  locale,
  formatLocale,
  headerSlot,
  timezone,
  accountHref,
  brand,
  children,
}: AdminShellProps) {
  useEffect(() => {
    if (!locale) return;
    const root = document.documentElement;
    const previous = root.lang;
    root.lang = locale;
    return () => {
      root.lang = previous;
    };
  }, [locale]);

  return (
    <TimezoneProvider timezone={timezone}>
    <FormatLocaleProvider formatLocale={formatLocale}>
    <PanelTheme mode={theme} primary={primary}>
      <div lang={locale} className="contents" data-slot="admin-shell">
      <TooltipProvider>
        <SidebarProvider>
          <a
            href="#dashild-main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-lg focus:ring-2 focus:ring-foreground focus:ring-offset-2 focus:ring-offset-background focus:outline-none"
          >
            {translate(locale, "shell.skipToContent")}
          </a>
          <AppSidebar
            title={title}
            path={path}
            groups={groups}
            collapsible={sidebarCollapsible}
            user={user}
            signOut={signOut}
            organizations={organizations}
            activeOrganizationId={activeOrganizationId}
            switchOrganization={switchOrganization}
            locale={locale}
            accountHref={accountHref}
            brand={brand}
            nextPath={nextPath}
          />
          <SidebarInset id="dashild-main-content" tabIndex={-1}>
            <SiteHeader
              section={section}
              path={path}
              theme={theme}
              themeToggle={themeToggle}
              nextPath={nextPath}
              themeAction={themeAction}
              locale={locale}
              headerSlot={headerSlot}
            />
            <div
              className={cn(
                "mx-auto w-full flex-1 p-4 md:p-6",
                maxWidthClass(maxContentWidth),
              )}
            >
              {children}
            </div>
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
      <Suspense fallback={null}>
        <FlashToast locale={locale} />
      </Suspense>
      <Toaster theme={theme} />
      </div>
    </PanelTheme>
    </FormatLocaleProvider>
    </TimezoneProvider>
  );
}

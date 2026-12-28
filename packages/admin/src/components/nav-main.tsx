"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ChevronRight } from "lucide-react";

import { translate, type Locale } from "@dashild/core";

import { useIcons } from "../icon-context.js";
import { resourceIcon } from "./icon-map.js";


import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "../ui/collapsible.js";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "../ui/sidebar.js";

export interface NavResource {
  label: string;
  url: string;
  icon?: string;
  /**
   * A direct custom page link, the Dashboard link, or a resource with a List
   * submenu (the default).
   */
  kind?: "resource" | "page" | "dashboard";
}

export interface NavGroup {
  label: string;
  resources: NavResource[];
}

interface NavMainProps {
  /** Kept for backwards compatibility; the Dashboard path is in `groups`. */
  path?: string;
  groups: NavGroup[];
  locale?: Locale;
}

/**
 * Navegación del sidebar-07: grupos y recursos colapsables.
 *
 * Un recurso se abre para enseñar sus páginas (hoy solo el listado; creación y
 * edición llegan con el CRUD). El grupo es una etiqueta, como en Filament.
 */
export function NavMain({ groups, locale }: NavMainProps) {
  const icons = useIcons();
  const pathname = usePathname();

  return (
    <>
      {groups.map((group) => (
        <SidebarGroup key={group.label}>
          <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
          <SidebarMenu>
            {group.resources.map((resource) => {
              const Icon = resourceIcon(resource.icon, icons);
              if (resource.kind === "dashboard") {
                const isActive = pathname === resource.url;
                return (
                  <SidebarMenuItem key={`dashboard:${resource.url}`}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={resource.label}
                      className="data-[active=true]:bg-sidebar-primary! data-[active=true]:text-sidebar-primary-foreground! data-[active=true]:hover:bg-sidebar-primary/90! data-[active=true]:hover:text-sidebar-primary-foreground!"
                    >
                      <Link
                        href={resource.url}
                        aria-current={isActive ? "page" : undefined}
                      >
                        <Icon />
                        <span>{resource.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              }

              const isActive =
                pathname === resource.url ||
                pathname.startsWith(`${resource.url}/`);

              if (resource.kind === "page") {
                return (
                  <SidebarMenuItem key={`page:${resource.url}`}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={resource.label}
                      className="data-[active=true]:bg-sidebar-primary! data-[active=true]:text-sidebar-primary-foreground! data-[active=true]:hover:bg-sidebar-primary/90! data-[active=true]:hover:text-sidebar-primary-foreground!"
                    >
                      <Link
                        href={resource.url}
                        aria-current={isActive ? "page" : undefined}
                      >
                        <Icon />
                        <span>{resource.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              }

              return (
                <Collapsible
                  key={resource.url}
                  asChild
                  defaultOpen={isActive}
                  className="group/collapsible"
                >
                  <SidebarMenuItem>
                    <CollapsibleTrigger asChild>
                      <SidebarMenuButton
                        tooltip={resource.label}
                        className={isActive ? "text-sidebar-primary" : undefined}
                      >
                        <Icon />
                        <span>{resource.label}</span>
                        <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <SidebarMenuSub>
                        <SidebarMenuSubItem>
                          <SidebarMenuSubButton
                            asChild
                            isActive={isActive}
                            className="data-[active=true]:bg-sidebar-primary/10! data-[active=true]:text-sidebar-primary! data-[active=true]:font-medium!"
                          >
                            <Link
                              href={resource.url}
                              aria-label={translate(locale, "shell.listFor", {
                                label: resource.label,
                              })}
                              aria-current={isActive ? "page" : undefined}
                            >
                              <span>{translate(locale, "shell.list")}</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      </SidebarMenuSub>
                    </CollapsibleContent>
                  </SidebarMenuItem>
                </Collapsible>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      ))}
    </>
  );
}

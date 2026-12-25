import type { Locale, LocalizedText } from "./messages.js";
import type { CurrentUser, PanelDefinition } from "./index.js";

/** Context passed to a custom page's server-side renderer. */
export interface PageRenderContext {
  user: CurrentUser;
  locale: Locale;
  /** Regional locale for Intl formatting (numbers, dates, currencies). */
  formatLocale: string;
  /** Panel timezone (IANA), for server-side defaults. */
  timezone?: string;
  /** Panel route prefix, for example `/admin`. */
  path: string;
  /** The request's search parameters, already resolved by Next.js. */
  searchParams: Record<string, string | string[] | undefined>;
}

/** Context used to decide whether a page is visible and reachable. */
export interface PageAuthorizationContext {
  user: CurrentUser;
  locale: Locale;
}

/**
 * A custom panel page rendered inside the native shell.
 *
 * Pages are server-only: `canView` and `render` run on the server for every
 * request, and the page's own Server Actions handle mutations. The renderer is
 * called only after authentication and `canView` succeed; a denied or unknown
 * slug resolves to Next's `notFound()`.
 */
export interface PageDefinition {
  /** URL segment under `panel.path`; must be unique across resources and pages. */
  slug: string;
  /** Sidebar and page title label. */
  label: LocalizedText;
  icon?: string;
  group?: LocalizedText;
  /** Order inside its sidebar group; lower first, defaults to 0. */
  order?: number;
  /**
   * Server-side authorization. Return false to hide the page from navigation
   * and to reject direct requests to its URL. Defaults to allowing any signed-in
   * user.
   */
  canView?: (context: PageAuthorizationContext) => boolean | Promise<boolean>;
  /** Server renderer. It may load data and return Server Components. */
  render: (context: PageRenderContext) => unknown | Promise<unknown>;
}

/** Declares a custom panel page. Identity function: only types at runtime. */
export function definePage(definition: PageDefinition): PageDefinition {
  return definition;
}

/**
 * Fails fast when a resource and a page (or two entries) claim the same slug,
 * instead of silently shadowing one of them.
 */
export function assertUniquePanelSlugs(
  panel: Pick<PanelDefinition, "resources" | "pages">,
): void {
  const seen = new Map<string, string>();

  const register = (slug: string, owner: string) => {
    if (!slug || slug.includes("/")) {
      throw new Error(
        `Dashild: invalid panel slug "${slug}" for ${owner}. Use one URL segment.`,
      );
    }
    const previous = seen.get(slug);
    if (previous) {
      throw new Error(
        `Dashild: duplicate panel slug "${slug}" (${previous} and ${owner}). Rename one so routes stay predictable.`,
      );
    }
    seen.set(slug, owner);
  };

  for (const resource of panel.resources) {
    register(resource.navigation.slug, `resource ${resource.model}`);
  }
  for (const page of panel.pages ?? []) {
    register(page.slug, `page ${page.label}`);
  }
}

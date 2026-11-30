import { definePolicies, type PolicyContext } from "@dashild/core";

import type { SessionUser } from "@/lib/session";

/**
 * Server policies.
 *
 * `organization` is the active organization resolved by the panel (the switcher
 * cookie is validated on the server). Every resource exposed to the panel must
 * have an entry here; without one, the runtime fails closed.
 */

const isAdmin = (ctx: PolicyContext<SessionUser>): boolean =>
  ctx.roles.includes("ADMIN");

export const policies = definePolicies<SessionUser>({
  organizationOf: async (user) => user.organizationId,
  rolesOf: async (user) => user.roles,

  resources: {
    User: {
      scope: (ctx) =>
        ctx.organizationId ? { organizationId: ctx.organizationId } : null,

      can: {
        // Staff management is admin-only. A USER must not be able to create a
        // row with `role: "ADMIN"` or edit their own role/organization.
        create: (ctx) => isAdmin(ctx),
        update: (ctx) => isAdmin(ctx),
        delete: (ctx) => isAdmin(ctx),
      },
    },

    Organization: {
      scope: (ctx) => (ctx.organizationId ? { id: ctx.organizationId } : null),
      can: {
        create: (ctx) => isAdmin(ctx),
        update: (ctx) => isAdmin(ctx),
        delete: (ctx) => isAdmin(ctx),
      },
    },
  
    Post: {
      scope: () => ({}),
      can: {
        create: () => true,
        update: () => true,
        delete: () => true,
      },
    },

    Label: {
      scope: () => ({}),
      can: {
        create: () => true,
        update: () => true,
        delete: () => true,
      },
    },
  },
});

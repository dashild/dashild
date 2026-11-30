import {
  definePolicies,
  hasRole,
  type CurrentUser,
} from "@dashild/core";

const isAdmin = (ctx: { roles: string[] }) => hasRole(ctx, "ADMIN");

/**
 * Authors may only attribute a post to themselves. Admins can assign any
 * author. The form/import value is the relation id (`author`).
 */
const authorValue = (values?: Record<string, unknown>) =>
  values?.author ?? values?.authorId;

const authorIsSelf = (
  ctx: { user: { id: string }; roles: string[] },
  values?: Record<string, unknown>,
) => isAdmin(ctx) || authorValue(values) === ctx.user.id;

/**
 * Authors only see and edit their own posts and the comments on them.
 * Admins see everything and manage categories, tags and staff.
 */
export const policies = definePolicies<CurrentUser>({
  resources: {
    Post: {
      scope: (ctx) => (isAdmin(ctx) ? {} : { authorId: ctx.user.id }),
      can: {
        create: authorIsSelf,
        update: (ctx, values) =>
          isAdmin(ctx) ||
          authorValue(values) === undefined ||
          authorValue(values) === ctx.user.id,
        delete: isAdmin,
        publish: () => true,
        unpublish: () => true,
      },
    },
    Category: {
      scope: () => ({}),
      can: { create: isAdmin, update: isAdmin, delete: isAdmin },
    },
    Tag: {
      scope: () => ({}),
      can: { create: isAdmin, update: isAdmin, delete: isAdmin },
    },
    Comment: {
      scope: (ctx) =>
        isAdmin(ctx) ? {} : { post: { authorId: ctx.user.id } },
      can: {
        // Authors moderate comments from the public site; only admins create
        // or edit them from the panel, so `approved` cannot be forged.
        create: isAdmin,
        update: isAdmin,
        delete: isAdmin,
        approve: () => true,
        unapprove: () => true,
      },
    },
    User: {
      scope: (ctx) => (isAdmin(ctx) ? {} : { id: ctx.user.id }),
      can: { create: () => false, update: isAdmin, delete: () => false },
    },
  },
});

import { definePolicies, type CurrentUser } from "@dashild/core";

/**
 * The shop starter is a staff backoffice.
 *
 * Public signup is disabled and the staff allowlist lives in
 * `DASHILD_STAFF_EMAILS` (comma-separated). Only those accounts can read or
 * write the shop, even if someone enables signup later. Update the env var when
 * you add staff; it is seeded with the two demo accounts.
 */
const staff = (ctx: { user: { email?: string } }) => {
  const allowed = (process.env.DASHILD_STAFF_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  const email = ctx.user.email?.toLowerCase();
  return Boolean(email && allowed.includes(email));
};

const scope = (ctx: { user: { email?: string } }) =>
  staff(ctx) ? {} : null;

export const policies = definePolicies<CurrentUser>({
  resources: {
    Category: {
      scope,
      can: { create: staff, update: staff, delete: staff },
    },
    Supplier: {
      scope,
      can: { create: staff, update: staff, delete: staff },
    },
    Customer: {
      scope,
      can: { create: staff, update: staff, delete: staff },
    },
    Product: {
      scope,
      can: {
        create: staff,
        update: staff,
        delete: staff,
        restock: staff,
      },
    },
    Order: {
      scope,
      can: {
        create: staff,
        update: staff,
        delete: staff,
        markPaid: staff,
        ship: staff,
        cancelOrder: staff,
      },
    },
    OrderItem: {
      scope,
      can: { create: staff, update: staff, delete: staff },
    },
  },
});

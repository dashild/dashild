# Shop (single-tenant example)

Inventory and orders for a small shop: products, stock, suppliers, customers,
orders, and order items. It is generated from the `shop` starter and installed
from npm (`@dashild/*` 0.1.0-alpha.15), never through `workspace:*`.

## Run it

```bash
cp .env.example .env   # set BETTER_AUTH_SECRET if you change the demo
pnpm install
pnpm prisma migrate deploy
pnpm db:seed
pnpm dev
```

Open <http://localhost:3000/admin>. SQLite database at `prisma/dev.db`.

The starter is staff-only: public signup is disabled, email verification is
required for new accounts, and `DASHILD_STAFF_EMAILS` allowlists the seeded demo
staff. Update the allowlist when you add staff.

## Sign in

| Email | Password |
| --- | --- |
| `ana@shop.test` | `dashild123` |
| `bruno@shop.test` | `dashild123` |

## What to try

- **Products**: prices are `Decimal` rendered as EUR, stock as a number. The
  “Restock +10” action increments stock and refreshes the table.
- **Orders**: filters by status and customer; “Mark paid”, “Ship”, and “Cancel”
  change the status. Open an order to manage its items (relation manager).
- **Money**: `total` is denormalized in this example; a real checkout would
  update it when items change.
- **Stripe**: customers have a `stripeCustomerId`; “Open in Stripe” opens the
  dashboard (test mode).
- **CSV**: export the current view and import new rows from a CSV that follows
  the form fields.
- **Relations**: supplier and category link to products; customers link to
  orders.
- **Dashboard widgets**: revenue, orders, customers and low stock stats; a
  doughnut chart of orders by status; the five latest orders in a table.

## Layout

```text
prisma/schema.prisma                 catalog, customers, orders, items
prisma/seed.ts                       two users, products, orders and items
src/dashild/resources/*.ts           one file per model
src/dashild/widgets/*.ts             dashboard stats, chart and table
src/dashild/policies.ts              authenticated staff manages the shop
src/dashild/actions/index.ts         restock, mark paid, ship, cancel
```

This is the `shop` starter: `pnpm create dashild@latest my-shop --template shop`.

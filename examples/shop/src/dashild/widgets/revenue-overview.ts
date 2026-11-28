import { defineWidget } from "@dashild/core";

interface ScopedClient {
  order: {
    count(args?: { where?: Record<string, unknown> }): Promise<number>;
    aggregate(args: {
      where?: Record<string, unknown>;
      _sum: { total: true };
    }): Promise<{ _sum: { total: unknown } }>;
  };
  product: {
    count(args?: { where?: Record<string, unknown> }): Promise<number>;
  };
  customer: {
    count(): Promise<number>;
  };
}

function money(value: unknown) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(Number(value ?? 0));
}

/**
 * Store overview: revenue, orders, customers and low stock.
 *
 * The `db` passed to `data()` is Prisma extended with the user's policy scope,
 * so these numbers respect the same rules as the resource tables.
 */
export const revenueOverviewWidget = defineWidget({
  type: "stats",
  title: "Store overview",
  description: "Live numbers from the shop.",
  width: "full",

  async data({ db }) {
    const client = db as ScopedClient;
    const [revenue, orders, pending, lowStock, customers] = await Promise.all([
      client.order.aggregate({
        where: { status: { in: ["PAID", "SHIPPED"] } },
        _sum: { total: true },
      }),
      client.order.count(),
      client.order.count({ where: { status: "PENDING" } }),
      client.product.count({ where: { stock: { lt: 10 } } }),
      client.customer.count(),
    ]);

    return [
      {
        label: "Revenue",
        value: money(revenue._sum.total),
        description: "Paid and shipped orders",
        descriptionIcon: "trending-up",
        color: "success",
      },
      {
        label: "Orders",
        value: orders,
        description: `${pending} pending`,
        descriptionIcon: "clock",
        color: "info",
      },
      {
        label: "Customers",
        value: customers,
        description: "In the demo database",
        descriptionIcon: "users",
      },
      {
        label: "Low stock",
        value: lowStock,
        description: "Products under 10 units",
        descriptionIcon: "alert",
        color: lowStock > 0 ? "warning" : "success",
      },
    ];
  },
});

import { defineWidget } from "@dashild/core";

interface OrderRow {
  id: string;
  number: string;
  status: string;
  total: unknown;
  createdAt: Date;
  customer: { id: string; name: string } | null;
}

interface ScopedClient {
  order: {
    findMany(args: {
      take: number;
      orderBy: { createdAt: "desc" };
      include: { customer: { select: { id: true; name: true } } };
    }): Promise<OrderRow[]>;
  };
}

/** The five newest orders, with a link to the full list through the table. */
export const latestOrdersWidget = defineWidget({
  type: "table",
  title: "Latest orders",
  description: "The five most recent orders.",
  width: "half",
  empty: "No orders yet.",
  columns: [
    { field: "number", label: "Number" },
    { field: "customer", label: "Customer", display: "name" },
    {
      field: "status",
      label: "Status",
      format: "badge",
      tone: {
        PENDING: "accent",
        PAID: "green",
        SHIPPED: "muted",
        CANCELLED: "danger",
      },
    },
    { field: "total", label: "Total", format: "currency", currency: "EUR" },
    { field: "createdAt", label: "Created", format: "datetime" },
  ],

  async data({ db }) {
    const client = db as ScopedClient;
    const rows = await client.order.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      include: { customer: { select: { id: true, name: true } } },
    });

    return rows.map((row) => ({
      id: row.id,
      number: row.number,
      customer: row.customer
        ? { id: row.customer.id, display: row.customer.name }
        : null,
      status: row.status,
      total: row.total,
      createdAt: row.createdAt,
    }));
  },
});

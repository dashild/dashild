import { defineWidget } from "@dashild/core";

interface ScopedClient {
  order: {
    groupBy(args: {
      by: ["status"];
      _count: { _all: true };
    }): Promise<Array<{ status: string; _count: { _all: number } }>>;
  };
}

const STATUSES = ["PENDING", "PAID", "SHIPPED", "CANCELLED"] as const;
const LABELS = ["Pending", "Paid", "Shipped", "Cancelled"];

/** Orders grouped by status. */
export const ordersChartWidget = defineWidget({
  type: "chart",
  chart: "doughnut",
  title: "Orders by status",
  description: "Current orders grouped by state.",
  width: "half",

  async data({ db }) {
    const client = db as ScopedClient;
    const groups = await client.order.groupBy({
      by: ["status"],
      _count: { _all: true },
    });
    const counts = new Map(
      groups.map((group) => [group.status, group._count._all]),
    );

    return {
      labels: LABELS,
      datasets: [
        {
          label: "Orders",
          data: STATUSES.map((status) => counts.get(status) ?? 0),
        },
      ],
    };
  },
});

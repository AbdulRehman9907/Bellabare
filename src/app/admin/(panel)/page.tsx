import Link from "next/link";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { netProfit } from "@/lib/finance";
import { formatDate, formatPrice, ORDER_STATUSES, productImages, thumbUrl } from "@/lib/utils";
import { Card, CardHeader, PageHeader, StatusBadge, Td, Th } from "@/components/admin/ui";

export const metadata = { title: "Dashboard" };

function dayKey(d: Date) {
  return d.toISOString().slice(0, 10);
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const me = await requirePage("dashboard");
  const { denied } = await searchParams;
  const finance = can(me.role, "finance.view");
  const settings = await getSettings();
  const p = (n: number) => formatPrice(n, settings.currency);
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - 13);
  const prevSince = new Date(since);
  prevSince.setDate(prevSince.getDate() - 14);

  const [orders, prevOrders, recent, customers, lowStock, statusGroups, topItems, productCount] = await Promise.all([
    db.order.findMany({ where: { createdAt: { gte: since }, status: { not: "CANCELLED" } }, select: { total: true, refundAmount: true, createdAt: true, costTotal: true } }),
    db.order.findMany({ where: { createdAt: { gte: prevSince, lt: since }, status: { not: "CANCELLED" } }, select: { total: true, refundAmount: true } }),
    db.order.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { _count: { select: { items: true } } } }),
    db.customer.count(),
    db.product.findMany({ where: { stock: { lte: settings.lowStockThreshold }, active: true }, orderBy: { stock: "asc" }, take: 6 }),
    db.order.groupBy({ by: ["status"], _count: true }),
    db.orderItem.groupBy({
      by: ["productId", "name"],
      where: { order: { status: { not: "CANCELLED" } } },
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 5,
    }),
    db.product.count({ where: { active: true } }),
  ]);
  const [expenseAgg, openSupport] = await Promise.all([
    finance ? db.expense.aggregate({ where: { date: { gte: since } }, _sum: { amount: true } }) : null,
    db.supportMessage.count({ where: { status: "OPEN" } }),
  ]);

  const revenue = orders.reduce((s, o) => s + o.total - o.refundAmount, 0);
  const prevRevenue = prevOrders.reduce((s, o) => s + o.total - o.refundAmount, 0);
  const change = prevRevenue ? Math.round(((revenue - prevRevenue) / prevRevenue) * 100) : null;
  const aov = orders.length ? Math.round(revenue / orders.length) : 0;
  const cogs = orders.reduce((s, o) => s + o.costTotal, 0);
  const spent = expenseAgg?._sum.amount ?? 0;
  const profit = netProfit({ revenue, cogs, expenses: spent });

  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(since);
    d.setDate(d.getDate() + i);
    return { key: dayKey(d), label: d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }), total: 0, count: 0 };
  });
  for (const o of orders) {
    const day = days.find((d) => d.key === dayKey(o.createdAt));
    if (day) {
      day.total += o.total;
      day.count += 1;
    }
  }
  const max = Math.max(...days.map((d) => d.total), 1);
  const statusCount = Object.fromEntries(statusGroups.map((g) => [g.status, g._count]));
  const totalOrders = statusGroups.reduce((s, g) => s + g._count, 0);

  const stats = [
    { label: "Revenue", value: p(revenue), sub: change === null ? "No earlier period to compare" : `${change >= 0 ? "Up" : "Down"} ${Math.abs(change)}% on the 14 days before` },
    { label: "Orders", value: String(orders.length), sub: `${statusCount.PENDING ?? 0} waiting to be confirmed` },
    finance
      ? { label: "Net profit", value: p(profit), sub: `After ${p(cogs)} stock cost and ${p(spent)} expenses` }
      : { label: "Average order", value: p(aov), sub: "Cancelled orders left out" },
    { label: "Customers", value: String(customers), sub: `${productCount} products live, ${openSupport} open tickets` },
  ];

  return (
    <>
      {denied && <p className="mb-4 rounded-lg border border-wine/30 bg-wine/5 px-4 py-3 text-sm text-wine">Your role doesn&apos;t have access to that page.</p>}
      <PageHeader title={`Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening"}, ${me.name.split(" ")[0]}`} description={`Here is how the last 14 days went, up to ${formatDate(new Date())}.`}>
        <Link href="/admin/orders/new" className="btn-light h-10">New order</Link>
        <Link href="/admin/products/new" className="btn-dark h-10">Add product</Link>
      </PageHeader>

      <Card className="grid grid-cols-2 gap-px overflow-hidden bg-line lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-white p-5 lg:p-6">
            <p className="text-sm text-muted">{s.label}</p>
            <p className="mt-2 font-serif text-[22px] leading-tight sm:text-[28px] lg:whitespace-nowrap lg:leading-none tabular-nums xl:text-[34px]">{s.value}</p>
            <p className="mt-2 text-xs text-muted">{s.sub}</p>
          </div>
        ))}
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Daily revenue">
            <span className="text-xs text-muted">{p(revenue)} total</span>
          </CardHeader>
          <div className="px-4 pb-4 pt-6 md:px-5">
            <div className="flex h-36 items-end gap-1 md:h-48 md:gap-1.5">
              {days.map((d) => (
                <div key={d.key} className="group relative flex h-full flex-1 flex-col justify-end">
                  <div
                    className="w-full rounded-t-[2px] bg-ink transition-colors group-hover:bg-wine"
                    style={{ height: `${Math.max((d.total / max) * 100, d.total ? 3 : 1)}%` }}
                  />
                  <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded bg-ink px-2 py-1 text-[11px] text-paper group-hover:block">
                    {d.label}: {p(d.total)}, {d.count} {d.count === 1 ? "order" : "orders"}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-muted">
              <span>{days[0].label}</span>
              <span>{days[6].label}</span>
              <span>{days[13].label}</span>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Orders by status" />
          <ul className="space-y-3.5 p-5">
            {ORDER_STATUSES.map((s) => {
              const n = statusCount[s] ?? 0;
              return (
                <li key={s}>
                  <Link href={`/admin/orders?status=${s}`} className="flex items-center justify-between text-sm hover:underline">
                    <StatusBadge status={s} />
                    <span className="tabular-nums">{n}</span>
                  </Link>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-sand">
                    <div className="h-full bg-ink" style={{ width: `${totalOrders ? (n / totalOrders) * 100 : 0}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader title="Recent orders">
            <Link href="/admin/orders" className="text-xs text-muted underline-offset-4 hover:text-ink hover:underline">
              All orders
            </Link>
          </CardHeader>
          <ul className="divide-y divide-line md:hidden">
            {recent.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.id}`} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">BB-{o.number}</span>
                    <span className="block truncate text-xs text-muted">{o.name}, {o.city}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-sm tabular-nums">{p(o.total)}</span>
                    <StatusBadge status={o.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="border-b border-line"><tr><Th>Order</Th><Th>Customer</Th><Th>Status</Th><Th className="text-right">Total</Th></tr></thead>
              <tbody className="divide-y divide-line">
                {recent.map((o) => (
                  <tr key={o.id} className="hover:bg-paper">
                    <Td>
                      <Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">BB-{o.number}</Link>
                      <p className="text-xs text-muted">{formatDate(o.createdAt)}</p>
                    </Td>
                    <Td>{o.name}<p className="text-xs text-muted">{o.city}</p></Td>
                    <Td><StatusBadge status={o.status} /></Td>
                    <Td className="text-right">{p(o.total)}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Low stock">
              <span className="text-xs text-muted">{settings.lowStockThreshold} or fewer left</span>
            </CardHeader>
            {lowStock.length === 0 ? (
              <p className="p-5 text-sm text-muted">Everything is well stocked.</p>
            ) : (
              <ul className="divide-y divide-line">
                {lowStock.map((prod) => (
                  <li key={prod.id}>
                    <Link href={`/admin/products/${prod.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-paper md:px-5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={thumbUrl(productImages(prod.images)[0])} alt="" className="h-10 w-8 rounded-sm bg-sand object-cover" />
                      <span className="flex-1 truncate text-sm">{prod.name}</span>
                      <span className={`text-sm font-medium ${prod.stock === 0 ? "text-wine" : ""}`}>{prod.stock}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Top sellers" />
            <ol className="divide-y divide-line">
              {topItems.map((t, i) => (
                <li key={t.name} className="flex items-center gap-3 px-4 py-3 text-sm md:px-5">
                  <span className="w-4 tabular-nums text-muted">{i + 1}</span>
                  <span className="flex-1 truncate">{t.name}</span>
                  <span className="text-muted">{t._sum.quantity} sold</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}

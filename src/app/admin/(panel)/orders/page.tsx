import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { cn, formatDate, formatPrice, ORDER_STATUSES } from "@/lib/utils";
import { param, wholeNumber } from "@/lib/input";
import { Card, Empty, PageHeader, StatusBadge, Td, Th } from "@/components/admin/ui";
import { OrderStatusSelect } from "@/components/admin/order-status";

export const metadata = { title: "Orders" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  await requirePage("orders");
  const raw = await searchParams;
  const sp = { status: ORDER_STATUSES.find((s) => s === param(raw.status)), q: param(raw.q) || undefined };
  const settings = await getSettings();
  const where: Prisma.OrderWhereInput = {};
  if (sp.status) where.status = sp.status;
  if (sp.q) {
    const n = wholeNumber(sp.q.replace(/^#|^BB-?/i, ""), 999_999_999);
    where.OR = [{ name: { contains: sp.q, mode: "insensitive" } }, { email: { contains: sp.q, mode: "insensitive" } }, { phone: { contains: sp.q, mode: "insensitive" } }, ...(n ? [{ number: n }] : [])];
  }

  const [orders, counts] = await Promise.all([
    db.order.findMany({ where, orderBy: { createdAt: "desc" }, include: { _count: { select: { items: true } } }, take: 200 }),
    db.order.groupBy({ by: ["status"], _count: true }),
  ]);
  const countOf = (s?: string) => (s ? counts.find((c) => c.status === s)?._count ?? 0 : counts.reduce((a, c) => a + c._count, 0));

  return (
    <>
      <PageHeader title="Orders" description="Confirm, ship and track every order.">
        <Link href="/admin/orders/new" className="btn-dark h-10">New order</Link>
      </PageHeader>
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center">
          <div className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:px-0">
            {[undefined, ...ORDER_STATUSES].map((s) => (
              <Link
                key={s ?? "all"}
                href={s ? `/admin/orders?status=${s}` : "/admin/orders"}
                className={cn("shrink-0 rounded-full px-3 py-1.5 text-[13px] capitalize", sp.status === s ? "bg-ink text-paper" : "text-muted hover:bg-sand hover:text-ink")}
              >
                {s ? s.toLowerCase() : "All"} <span className="opacity-60">{countOf(s)}</span>
              </Link>
            ))}
          </div>
          <form className="flex gap-2 lg:ml-auto">
            {sp.status && <input type="hidden" name="status" value={sp.status} />}
            <input name="q" type="search" defaultValue={sp.q} placeholder="Order #, name, phone, email" className="field h-10 min-w-0 flex-1 lg:h-9 lg:w-64 lg:flex-none" />
            <button className="btn-light h-10 shrink-0 px-4 lg:h-9">Search</button>
          </form>
        </div>

        {orders.length === 0 ? (
          <Empty title="No orders yet">Orders placed in the store will appear here.</Empty>
        ) : (
          <>
          {/* Phones: one stacked row per order, everything needed to act on it visible */}
          <ul className="divide-y divide-line md:hidden">
            {orders.map((o) => (
              <li key={o.id} className="px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/admin/orders/${o.id}`} className="min-w-0">
                    <p className="font-medium">
                      BB-{o.number}
                      {o.source === "MANUAL" && <span className="ml-2 text-[11px] font-normal text-muted">manual</span>}
                    </p>
                    <p className="mt-0.5 truncate text-sm">{o.name}</p>
                    <p className="truncate text-xs text-muted">{o.city}, {formatDate(o.createdAt)}</p>
                  </Link>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-medium tabular-nums">{formatPrice(o.total, settings.currency)}</p>
                    <p className={`text-xs ${o.isPaid ? "text-olive" : "text-muted"}`}>{o.isPaid ? "Paid" : "COD due"}, {o._count.items} {o._count.items === 1 ? "item" : "items"}</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <StatusBadge status={o.status} />
                  <OrderStatusSelect id={o.id} status={o.status} compact />
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="border-b border-line">
                <tr><Th>Order</Th><Th>Date</Th><Th>Customer</Th><Th>Items</Th><Th>Total</Th><Th>Status</Th><Th>Update</Th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-paper">
                    <Td><Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">BB-{o.number}</Link>{o.source === "MANUAL" && <span className="ml-2 text-[10px] text-muted">manual</span>}</Td>
                    <Td className="text-muted">{formatDate(o.createdAt)}</Td>
                    <Td>{o.name}<p className="text-xs text-muted">{o.phone}, {o.city}</p></Td>
                    <Td className="text-muted">{o._count.items}</Td>
                    <Td className="whitespace-nowrap">{formatPrice(o.total, settings.currency)}<p className={`text-xs ${o.isPaid ? "text-olive" : "text-muted"}`}>{o.isPaid ? "Paid" : "COD due"}</p></Td>
                    <Td><StatusBadge status={o.status} /></Td>
                    <Td><OrderStatusSelect id={o.id} status={o.status} compact /></Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Card>
    </>
  );
}

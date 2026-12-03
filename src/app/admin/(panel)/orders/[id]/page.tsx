import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { formatPrice, ORDER_STATUSES } from "@/lib/utils";
import { Card, CardHeader, StatusBadge } from "@/components/admin/ui";
import { DeleteOrderButton, OrderStatusSelect } from "@/components/admin/order-status";
import { PrintButton } from "@/components/admin/print-button";
import { PaidToggle, ShipmentForm } from "@/components/admin/order-tools";
import { RefundForm } from "@/components/admin/refund-form";
import { can } from "@/lib/permissions";

export const metadata = { title: "Order" };

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePage("orders");
  const { id } = await params;
  const [order, settings] = await Promise.all([
    db.order.findUnique({ where: { id }, include: { items: { include: { product: { select: { slug: true, id: true } } } }, customer: { include: { _count: { select: { orders: true } } } } } }),
    getSettings(),
  ]);
  if (!order) notFound();
  const p = (n: number) => formatPrice(n, settings.currency);
  const finance = can(me.role, "finance.view");
  const profit = order.total - order.refundAmount - order.shipping - order.costTotal;
  const step = ORDER_STATUSES.indexOf(order.status as (typeof ORDER_STATUSES)[number]);
  const flow = ORDER_STATUSES.filter((s) => s !== "CANCELLED");

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/admin/orders" className="flex items-center gap-1 text-xs text-muted hover:text-ink"><ArrowLeft size={13} /> Orders</Link>
          <div className="mt-2 flex items-center gap-3">
            <h1 className="text-2xl font-medium tracking-tight">Order BB-{order.number}</h1>
            <StatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-sm text-muted">
            Placed {order.createdAt.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}{order.source === "MANUAL" ? ", entered manually" : ", online"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <PrintButton />
          <div className="w-44"><OrderStatusSelect id={order.id} status={order.status} /></div>
        </div>
      </div>

      {order.status !== "CANCELLED" && (
        <Card className="mb-4 p-5">
          <ol className="grid grid-cols-4 gap-2">
            {flow.map((s, i) => (
              <li key={s}>
                <div className={`h-1 ${i <= step ? "bg-ink" : "bg-stone"}`} />
                <p className={`mt-2 text-xs capitalize ${i <= step ? "text-ink" : "text-muted"}`}>{s.toLowerCase()}</p>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={`Items (${order.items.length})`} />
          <ul className="divide-y divide-line">
            {order.items.map((i) => (
              <li key={i.id} className="flex items-center gap-4 px-5 py-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={i.image || "/ph/tee"} alt="" className="h-16 w-12 bg-sand object-cover" />
                <div className="flex-1 text-sm">
                  {i.product ? (
                    <Link href={`/admin/products/${i.product.id}`} className="font-medium hover:underline">{i.name}</Link>
                  ) : (
                    <p className="font-medium">{i.name} <span className="text-xs text-muted">(deleted)</span></p>
                  )}
                  <p className="text-xs text-muted">{[i.color, i.size].filter(Boolean).join(" / ")}</p>
                </div>
                <p className="text-sm text-muted">{p(i.price)} × {i.quantity}</p>
                <p className="w-24 text-right text-sm font-medium">{p(i.price * i.quantity)}</p>
              </li>
            ))}
          </ul>
          <dl className="space-y-2 border-t border-line px-5 py-4 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd>{p(order.subtotal)}</dd></div>
            {order.discount > 0 && <div className="flex justify-between text-olive"><dt>Discount{order.couponCode && ` (${order.couponCode})`}</dt><dd>−{p(order.discount)}</dd></div>}
            <div className="flex justify-between"><dt className="text-muted">Delivery</dt><dd>{order.shipping ? p(order.shipping) : "Free"}</dd></div>
            <div className="flex justify-between border-t border-line pt-2 text-base font-medium"><dt>Total</dt><dd>{p(order.total)}</dd></div>
            <div className="flex items-center justify-between text-xs text-muted"><dt>Cash on delivery</dt><dd className="print:hidden"><PaidToggle id={order.id} paid={order.isPaid} /></dd></div>
            {order.refundAmount > 0 && <div className="flex justify-between text-wine"><dt>Refunded{order.refundedAt && ` ${order.refundedAt.toLocaleDateString("en-GB", { dateStyle: "medium" })}`}</dt><dd>−{p(order.refundAmount)}</dd></div>}
            {finance && (
              <div className="flex justify-between border-t border-dashed border-line pt-2 text-xs text-muted">
                <dt>Stock cost {p(order.costTotal)}, gross profit</dt>
                <dd className={profit >= 0 ? "text-olive" : "text-wine"}>{p(profit)}</dd>
              </div>
            )}
          </dl>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Customer" />
            <div className="space-y-1 p-5 text-sm">
              <p className="font-medium">{order.name}</p>
              <p><a href={`mailto:${order.email}`} className="text-muted hover:text-ink">{order.email}</a></p>
              <p><a href={`tel:${order.phone}`} className="text-muted hover:text-ink">{order.phone}</a></p>
              {can(me.role, "customers") ? (
                <Link href={`/admin/customers?email=${encodeURIComponent(order.email)}`} className="block pt-2 text-xs text-muted hover:text-ink">{order.customer._count.orders} order{order.customer._count.orders === 1 ? "" : "s"} in total → history</Link>
              ) : (
                <p className="pt-2 text-xs text-muted">{order.customer._count.orders} order{order.customer._count.orders === 1 ? "" : "s"} in total</p>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="Delivery address" />
            <div className="p-5 text-sm">
              <p>{order.address}</p>
              <p>{order.city}{order.postalCode && ` ${order.postalCode}`}</p>
            </div>
          </Card>
          <ShipmentForm id={order.id} courierName={order.courierName} trackingNumber={order.trackingNumber} courierUrl={order.courierUrl} notes={order.notes} />
          {order.isPaid && order.refundAmount < order.total && can(me.role, "orders.refund") && <RefundForm key={order.refundAmount} id={order.id} left={order.total - order.refundAmount} />}
          {can(me.role, "orders.delete") && <div className="px-1 print:hidden"><DeleteOrderButton id={order.id} /></div>}
        </div>
      </div>
    </>
  );
}

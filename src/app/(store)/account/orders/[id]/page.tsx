import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { requireCustomer } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { formatPrice } from "@/lib/utils";
import { OrderTimeline } from "@/components/store/order-timeline";

export const metadata = { title: "Order details" };

export default async function AccountOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireCustomer();
  const [order, settings] = await Promise.all([db.order.findUnique({ where: { id }, include: { items: true } }), getSettings()]);
  // Ownership check: customers can only ever see their own orders
  if (!order || (order.userId !== user.id && order.email !== user.email)) notFound();
  const p = (n: number) => formatPrice(n, settings.currency);

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 md:px-8">
      <Link href="/account" className="flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft size={14} /> My orders</Link>
      <div className="mt-6">
        <OrderTimeline
          currency={settings.currency}
          order={{
            number: order.number, status: order.status, createdAt: order.createdAt.toISOString(), updatedAt: order.updatedAt.toISOString(), total: order.total,
            items: order.items.map((i) => ({ name: i.name, image: i.image, quantity: i.quantity, size: i.size, color: i.color })),
            name: order.name, address: `${order.address}, ${order.city}`, phone: order.phone, email: order.email,
            courierName: order.courierName, trackingNumber: order.trackingNumber, courierUrl: order.courierUrl, full: true,
          }}
        />
      </div>
      <dl className="mt-4 space-y-2 rounded-lg border border-line bg-white p-6 text-sm">
        <div className="flex justify-between"><dt>Subtotal</dt><dd>{p(order.subtotal)}</dd></div>
        {order.discount > 0 && <div className="flex justify-between text-olive"><dt>Discount ({order.couponCode})</dt><dd>−{p(order.discount)}</dd></div>}
        <div className="flex justify-between"><dt>Delivery</dt><dd>{order.shipping ? p(order.shipping) : "Free"}</dd></div>
        <div className="flex justify-between border-t border-line pt-2 font-medium"><dt>Total ({order.isPaid ? "paid" : "cash on delivery"})</dt><dd>{p(order.total)}</dd></div>
      </dl>
      <p className="mt-6 text-sm text-muted">Need help with this order? <Link href="/support" className="link-underline text-ink">Contact us</Link> and mention BB-{order.number}.</p>
    </div>
  );
}

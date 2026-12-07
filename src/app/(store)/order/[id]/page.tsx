import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Check } from "lucide-react";
import { db } from "@/lib/db";
import { getCustomer } from "@/lib/auth";
import { validTrackToken } from "@/lib/order-access";
import { getSettings } from "@/lib/settings";
import { formatPrice, thumbUrl } from "@/lib/utils";
import { orderLabel } from "@/lib/pricing";

export const metadata = { title: "Order confirmed", robots: { index: false } };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [order, settings, user, jar] = await Promise.all([
    db.order.findUnique({ where: { id }, include: { items: true } }),
    getSettings(),
    getCustomer(),
    cookies(),
  ]);
  // Only the browser that placed the order, or the signed-in owner, sees full details. Everyone else gets the same answer for any address
  if (!order) redirect("/track");
  const [placedId, proof = ""] = (jar.get("bb_last_order")?.value ?? "").split(".");
  const allowed = (placedId === order.id && validTrackToken(order.id, proof)) || (user && (order.userId === user.id || order.email === user.email));
  if (!allowed) redirect("/track");
  const p = (n: number) => formatPrice(n, settings.currency);

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 md:px-8">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-olive text-paper animate-[rise-in_.4s_ease-out]"><Check size={22} /></div>
      <p className="label mt-8 text-muted">Order {orderLabel(order.number)}</p>
      <h1 className="mt-3 font-serif text-5xl">Thank you, {order.name.split(" ")[0]}.</h1>
      <p className="mt-4 text-[15px] text-muted">
        We&apos;ve emailed a confirmation to {order.email} and will call {order.phone} to confirm before dispatch. Please keep {p(order.total)} ready for cash on delivery.
      </p>

      <ol className="mt-8 grid grid-cols-4 gap-2 text-xs">
        {["Placed", "Confirmed", "Shipped", "Delivered"].map((s, i) => (
          <li key={s}><div className={`h-1 ${i === 0 ? "bg-ink" : "bg-stone"}`} /><p className={`mt-2 ${i === 0 ? "" : "text-muted"}`}>{s}</p></li>
        ))}
      </ol>

      <div className="mt-10 rounded-lg border border-line bg-white">
        <ul className="divide-y divide-line">
          {order.items.map((i) => (
            <li key={i.id} className="flex gap-4 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={thumbUrl(i.image)} alt="" className="aspect-[4/5] w-14 bg-sand object-cover" />
              <div className="flex-1 text-sm">
                <p>{i.name}</p>
                <p className="text-xs text-muted">{[i.color, i.size].filter(Boolean).join(" / ")} · Qty {i.quantity}</p>
              </div>
              <p className="text-sm">{p(i.price * i.quantity)}</p>
            </li>
          ))}
        </ul>
        <dl className="space-y-2 border-t border-line p-4 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{p(order.subtotal)}</dd></div>
          {order.discount > 0 && <div className="flex justify-between text-olive"><dt>Discount ({order.couponCode})</dt><dd>−{p(order.discount)}</dd></div>}
          <div className="flex justify-between"><dt>Delivery</dt><dd>{order.shipping ? p(order.shipping) : "Free"}</dd></div>
          <div className="flex justify-between font-medium"><dt>Total</dt><dd>{p(order.total)}</dd></div>
        </dl>
        <div className="border-t border-line p-4 text-sm">
          <p className="label mb-2 text-muted">Delivering to</p>
          <p>{order.name}</p>
          <p className="text-muted">{order.address}, {order.city}</p>
        </div>
      </div>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/shop" className="btn-dark">Continue shopping</Link>
        {!user && <Link href="/account/register" className="btn-light">Create an account to track orders</Link>}
      </div>
    </div>
  );
}

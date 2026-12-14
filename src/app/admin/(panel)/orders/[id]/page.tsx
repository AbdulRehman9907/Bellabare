import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { getSettings, getStorefront } from "@/lib/settings";
import { siteUrl } from "@/lib/email";
import { trackToken } from "@/lib/order-access";
import { fillOrderMessage, whatsappLink } from "@/lib/order-message";
import { CANCEL_REASONS, formatPrice, isCancelReason, ORDER_STATUSES, thumbUrl } from "@/lib/utils";
import { Card, CardHeader, StatusBadge } from "@/components/admin/ui";
import { DeleteOrderButton, OrderStatusSelect } from "@/components/admin/order-status";
import { PrintButton } from "@/components/admin/print-button";
import { PaidToggle, ShipmentForm } from "@/components/admin/order-tools";
import { RefundForm } from "@/components/admin/refund-form";
import { can } from "@/lib/permissions";
import { Logo } from "@/components/logo";

export const metadata = { title: "Order" };

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePage("orders");
  const { id } = await params;
  const [order, settings, storefront] = await Promise.all([
    db.order.findUnique({ where: { id }, include: { items: { include: { product: { select: { slug: true, id: true } } } }, customer: { include: { _count: { select: { orders: true } } } } } }),
    getSettings(),
    getStorefront(),
  ]);
  if (!order) notFound();
  const ctx = { storeName: settings.storeName, currency: settings.currency, trackingLink: `${siteUrl()}/track?o=${order.number}&k=${trackToken(order.id)}` };
  const confirmLink = whatsappLink(order.phone, fillOrderMessage(storefront.text.waConfirm, order, ctx));
  const shippedLink = order.trackingNumber ? whatsappLink(order.phone, fillOrderMessage(storefront.text.waShipped, order, ctx)) : null;
  const p = (n: number) => formatPrice(n, settings.currency);
  const finance = can(me.role, "finance.view");
  const profit = order.total - order.refundAmount - order.shipping - order.costTotal;
  const step = ORDER_STATUSES.indexOf(order.status as (typeof ORDER_STATUSES)[number]);
  const flow = ORDER_STATUSES.filter((s) => s !== "CANCELLED");
  const cancelled = order.status === "CANCELLED";
  const toCollect = order.isPaid ? 0 : order.total;
  // On the printed slip, so whoever receives the parcel can scan straight to the store
  const shop = siteUrl();
  const qr = await QRCode.toString(shop, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#2b1a25", light: "#ffffff" } });

  return (
    <>
      {/* Printed slip header: what a packer or rider needs, nothing from the admin screen */}
      <div className="mb-6 hidden border-b border-ink pb-4 print:block">
        <div className="flex items-start justify-between gap-6">
          <div>
            <Logo className="h-8" />
            <p className="mt-2 text-xs">{[settings.contactPhone, settings.businessAddress].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="text-right">
            <p className="text-xl font-medium">Order BB-{order.number}</p>
            <p className="text-xs">{order.createdAt.toLocaleDateString("en-GB", { dateStyle: "medium" })}</p>
          </div>
        </div>
        {cancelled ? (
          <p className="mt-4 border-2 border-ink px-4 py-2 text-center text-lg font-medium">Cancelled: do not send</p>
        ) : (
          <p className="mt-4 flex items-center justify-between border-2 border-ink px-4 py-2 text-lg font-medium">
            <span>{toCollect > 0 ? "Cash to collect" : "Already paid"}</span>
            <span>{toCollect > 0 ? p(toCollect) : "Nothing to collect"}</span>
          </p>
        )}
      </div>

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between print:hidden">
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

      {cancelled && (
        <Card className="mb-4 border-wine/40 p-5 print:hidden">
          <p className="label text-wine">Cancelled</p>
          <p className="mt-1 text-sm">
            {isCancelReason(order.cancelReason) ? CANCEL_REASONS[order.cancelReason].label : "No reason was saved."}
            {order.cancelNote && <span className="block text-muted">Note to customer: {order.cancelNote}</span>}
          </p>
        </Card>
      )}

      {!cancelled && (
        <Card className="mb-4 p-5 print:hidden">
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
                <img src={thumbUrl(i.image) || "/ph/tee"} alt="" className="h-16 w-12 bg-sand object-cover" />
                <div className="flex-1 text-sm">
                  {i.product ? (
                    <Link href={`/admin/products/${i.product.id}`} className="font-medium hover:underline print:no-underline">{i.name}</Link>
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
            <div className="flex items-center justify-between text-xs text-muted print:hidden"><dt>Cash on delivery</dt><dd><PaidToggle id={order.id} paid={order.isPaid} /></dd></div>
            {order.refundAmount > 0 && <div className="flex justify-between text-wine"><dt>Refunded{order.refundedAt && ` ${order.refundedAt.toLocaleDateString("en-GB", { dateStyle: "medium" })}`}</dt><dd>−{p(order.refundAmount)}</dd></div>}
            {/* A cancelled order earns nothing, so there's no profit to show */}
            {finance && !cancelled && (
              <div className="flex justify-between border-t border-dashed border-line pt-2 text-xs text-muted print:hidden">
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
              <p className="print:hidden"><a href={`mailto:${order.email}`} className="text-muted hover:text-ink">{order.email}</a></p>
              <p><a href={`tel:${order.phone}`} className="text-muted hover:text-ink">{order.phone}</a></p>
              {order.status !== "CANCELLED" && (
                <div className="space-y-2 pt-3 print:hidden">
                  {confirmLink ? (
                    <>
                      <a href={confirmLink} target="_blank" rel="noopener noreferrer" className={`${order.status === "PENDING" ? "btn-dark" : "btn-light"} h-10 w-full`}>
                        <WhatsAppIcon /> Confirm on WhatsApp
                      </a>
                      {shippedLink && (
                        <a href={shippedLink} target="_blank" rel="noopener noreferrer" className="btn-light h-10 w-full">
                          <WhatsAppIcon /> Send tracking on WhatsApp
                        </a>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-muted">This phone number can&apos;t be opened in WhatsApp. Call the customer instead.</p>
                  )}
                </div>
              )}
              <div className="print:hidden">
              {can(me.role, "customers") ? (
                <Link href={`/admin/customers?email=${encodeURIComponent(order.email)}`} className="block pt-2 text-xs text-muted hover:text-ink">{order.customer._count.orders} order{order.customer._count.orders === 1 ? "" : "s"} in total → history</Link>
              ) : (
                <p className="pt-2 text-xs text-muted">{order.customer._count.orders} order{order.customer._count.orders === 1 ? "" : "s"} in total</p>
              )}
              </div>
            </div>
          </Card>
          <Card>
            <CardHeader title="Delivery address" />
            <div className="p-5 text-sm">
              <p>{order.address}</p>
              <p>{order.city}{order.postalCode && ` ${order.postalCode}`}</p>
              {order.notes && <p className="mt-3 text-xs text-muted print:text-sm print:text-ink">Note: {order.notes}</p>}
              {order.trackingNumber && <p className="mt-3 hidden text-sm print:block">{order.courierName || "Courier"} tracking: {order.trackingNumber}</p>}
            </div>
          </Card>
          <ShipmentForm id={order.id} courierName={order.courierName} trackingNumber={order.trackingNumber} courierUrl={order.courierUrl} notes={order.notes} />
          {order.isPaid && order.refundAmount < order.total && can(me.role, "orders.refund") && <RefundForm key={order.refundAmount} id={order.id} left={order.total - order.refundAmount} />}
          {can(me.role, "orders.delete") && <div className="px-1 print:hidden"><DeleteOrderButton id={order.id} /></div>}
        </div>
      </div>

      <div className="mt-8 hidden items-center gap-5 border-t border-ink pt-5 print:flex" style={{ breakInside: "avoid" }}>
        <div className="h-24 w-24 shrink-0 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
        <div>
          <p className="text-base font-medium">Thank you for shopping with {settings.storeName}</p>
          <p className="mt-1 text-sm">Scan to see our new suits</p>
          <p className="mt-1 text-xs">{shop.replace(/^https?:\/\//, "")}</p>
        </div>
      </div>
    </>
  );
}

function WhatsAppIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.3.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  );
}

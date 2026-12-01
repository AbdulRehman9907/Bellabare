import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { validTrackToken } from "@/lib/order-access";
import { TrackForm } from "@/components/store/track-form";
import { OrderTimeline, type TrackedOrder } from "@/components/store/order-timeline";
import { maskEmail } from "@/lib/security";

export const metadata = { title: "Track your order" };

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ o?: string; k?: string }> }) {
  const sp = await searchParams;
  let fromLink: TrackedOrder | null = null;

  // Signed links from our emails show the order directly
  if (sp.o && sp.k && /^\d{3,9}$/.test(sp.o)) {
    const order = await db.order.findUnique({ where: { number: Number(sp.o) }, include: { items: true } });
    if (order && validTrackToken(order.id, sp.k)) {
      fromLink = {
        number: order.number, status: order.status, createdAt: order.createdAt.toISOString(), updatedAt: order.updatedAt.toISOString(), total: order.total,
        items: order.items.map((i) => ({ name: i.name, image: i.image, quantity: i.quantity, size: i.size, color: i.color })),
        name: order.name, address: `${order.address}, ${order.city}`, phone: order.phone, email: maskEmail(order.email),
        courierName: order.courierName, trackingNumber: order.trackingNumber, courierUrl: order.courierUrl, full: true,
      };
    }
  }
  const settings = await getSettings();

  return (
    <div className="mx-auto max-w-3xl px-4 py-14 md:px-8">
      <p className="label text-muted">Order tracking</p>
      <h1 className="mt-3 font-serif text-5xl md:text-6xl">Where&apos;s my order?</h1>
      <p className="mt-4 max-w-lg text-[15px] text-muted">Enter your order number and the email or phone number you used at checkout.</p>
      <div className="mt-10">
        {fromLink ? <OrderTimeline order={fromLink} currency={settings.currency} /> : <TrackForm currency={settings.currency} />}
      </div>
    </div>
  );
}

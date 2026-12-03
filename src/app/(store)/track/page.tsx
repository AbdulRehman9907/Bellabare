import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { validTrackToken } from "@/lib/order-access";
import { TrackForm } from "@/components/store/track-form";
import { OrderTimeline } from "@/components/store/order-timeline";
import { param } from "@/lib/input";
import { trackedOrder, type TrackedOrder } from "@/lib/tracked-order";

export const metadata = { title: "Track your order", robots: { index: false } };

export default async function TrackPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  const sp = await searchParams;
  const number = param(sp.o);
  const key = param(sp.k);
  let fromLink: TrackedOrder | null = null;

  // Signed links from our emails show the order directly
  if (key && /^\d{3,9}$/.test(number)) {
    const order = await db.order.findUnique({ where: { number: Number(number) }, include: { items: true } });
    if (order && validTrackToken(order.id, key)) fromLink = trackedOrder(order, true);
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

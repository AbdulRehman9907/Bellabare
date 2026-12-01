import { ExternalLink } from "lucide-react";
import { formatDate, formatPrice } from "@/lib/utils";

export type TrackedOrder = {
  number: number; status: string; createdAt: string; updatedAt: string; total: number;
  items: { name: string; image: string; quantity: number; size: string; color: string }[];
  name: string; address: string; phone: string; email: string;
  courierName: string; trackingNumber: string; courierUrl: string; full: boolean;
};

const STEPS = [
  { key: "PENDING", label: "Order placed", desc: "We've received your order." },
  { key: "CONFIRMED", label: "Confirmed", desc: "We've confirmed it with you by phone." },
  { key: "SHIPPED", label: "On its way", desc: "Handed to the courier in discreet packaging." },
  { key: "DELIVERED", label: "Delivered", desc: "Enjoy — and let us know how it fits." },
];

export function OrderTimeline({ order, currency }: { order: TrackedOrder; currency: string }) {
  const cancelled = order.status === "CANCELLED";
  const current = STEPS.findIndex((s) => s.key === order.status);
  return (
    <div className="rounded-lg border border-line bg-white animate-[rise-in_.3s_ease-out]">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line p-6">
        <div>
          <p className="label text-muted">Order BB-{order.number}</p>
          <p className="mt-1 font-serif text-3xl">{cancelled ? "Cancelled" : STEPS[current]?.label ?? order.status}</p>
        </div>
        <p className="text-sm text-muted">Placed {formatDate(order.createdAt)} · {formatPrice(order.total, currency)}</p>
      </div>

      {cancelled ? (
        <p className="p-6 text-sm text-muted">This order was cancelled. If you weren&apos;t expecting this, please contact us.</p>
      ) : (
        <ol className="space-y-0 p-6">
          {STEPS.map((s, i) => {
            const done = i <= current;
            return (
              <li key={s.key} className="relative flex gap-4 pb-6 last:pb-0">
                {i < STEPS.length - 1 && <span className={`absolute left-[7px] top-4 h-full w-px ${i < current ? "bg-ink" : "bg-line"}`} />}
                <span className={`relative mt-1 h-[15px] w-[15px] shrink-0 rounded-full border-2 ${done ? "border-ink bg-ink" : "border-line bg-white"}`} />
                <div>
                  <p className={`text-sm font-medium ${done ? "" : "text-muted"}`}>{s.label}</p>
                  <p className="text-xs text-muted">{s.desc}</p>
                  {s.key === "SHIPPED" && done && order.trackingNumber && (
                    <p className="mt-2 text-xs">
                      {order.courierName} · <span className="font-medium">{order.trackingNumber}</span>
                      {order.courierUrl && /^https:\/\//.test(order.courierUrl) && (
                        <a href={order.courierUrl} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center gap-1 link-underline">Courier site <ExternalLink size={11} /></a>
                      )}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <div className="grid gap-6 border-t border-line p-6 text-sm sm:grid-cols-2">
        <div>
          <p className="label mb-2 text-muted">Items</p>
          <ul className="space-y-2">
            {order.items.map((i, idx) => (
              <li key={idx} className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={i.image} alt="" className="h-12 w-10 bg-sand object-cover" />
                <span>{i.name} <span className="text-muted">× {i.quantity}</span></span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="label mb-2 text-muted">Delivery</p>
          <p>{order.name}</p>
          <p className="text-muted">{order.address}</p>
          <p className="text-muted">{order.phone}</p>
          {!order.full && <p className="mt-3 text-xs text-muted">Some details are hidden. Track with your email address to see the full address.</p>}
        </div>
      </div>
    </div>
  );
}

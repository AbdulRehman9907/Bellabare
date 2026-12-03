"use client";

import { useActionState } from "react";
import { Search } from "lucide-react";
import { trackOrder } from "@/app/(store)/track-actions";
import { OrderTimeline } from "./order-timeline";

export function TrackForm({ currency }: { currency: string }) {
  const [state, action, pending] = useActionState(trackOrder, {});
  return (
    <div className="space-y-10">
      <form action={action} data-keep={!!state?.error} className="grid gap-3 rounded-lg border border-line bg-white p-5 sm:grid-cols-[1fr_1.4fr_auto]">
        <label><span className="mb-1.5 block text-xs font-medium">Order number</span>
          <input name="order" required placeholder="BB-1024" className="field uppercase placeholder:normal-case" /></label>
        <label><span className="mb-1.5 block text-xs font-medium">Email or phone</span>
          <input name="proof" required placeholder="you@email.com or 03XXXXXXXXX" className="field" /></label>
        <button disabled={pending} className="btn-dark self-end"><Search size={15} /> {pending ? "Finding…" : "Track"}</button>
        {state?.error && <p className="text-sm text-wine sm:col-span-3" role="alert">{state.error}</p>}
      </form>
      {state?.order && <OrderTimeline order={state.order} currency={currency} />}
    </div>
  );
}

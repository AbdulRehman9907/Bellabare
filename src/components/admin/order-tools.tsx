"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { togglePaid, updateShipment } from "@/app/admin/ops-actions";
import { useToast } from "../toast";
import { Field, Switch } from "./form-bits";

const COURIERS = ["TCS", "Leopards", "M&P", "PostEx", "Trax", "Call Courier", "BlueEx", "Pakistan Post"];

export function PaidToggle({ id, paid }: { id: string; paid: boolean }) {
  const [on, setOn] = useState(paid);
  const [busy, start] = useTransition();
  const { toast } = useToast();
  return (
    <span className="flex items-center gap-2">
      <span className={on ? "text-olive" : ""}>{on ? "Paid" : "Not collected"}</span>
      <Switch on={on} disabled={busy} label="Payment collected" onChange={() => start(async () => { const res = await togglePaid(id); if (res?.ok) setOn(!on); toast(res?.error ?? res?.message ?? "Saved"); })} />
    </span>
  );
}

export function ShipmentForm({ id, courierName, trackingNumber, courierUrl, notes }: { id: string; courierName: string; trackingNumber: string; courierUrl: string; notes: string }) {
  const [state, action, pending] = useActionState(updateShipment, null);
  const { toast } = useToast();
  useEffect(() => {
    if (state?.ok) toast(state.message ?? "Saved");
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <form action={action} data-keep={!!state?.error} className="rounded-lg border border-line bg-white print:hidden">
      <h2 className="border-b border-line px-5 py-4 text-sm font-medium">Shipping & notes</h2>
      <div className="space-y-3 p-5">
        <input type="hidden" name="id" value={id} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Courier">
            <input name="courierName" list="couriers" defaultValue={courierName} maxLength={60} className="field h-9" />
            <datalist id="couriers">{COURIERS.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Tracking no."><input name="trackingNumber" defaultValue={trackingNumber} maxLength={60} className="field h-9" /></Field>
        </div>
        <Field label="Courier tracking link" hint="Shown to the customer on their tracking page."><input name="courierUrl" type="url" defaultValue={courierUrl} placeholder="https://" className="field h-9" /></Field>
        <Field label="Notes"><textarea name="notes" rows={2} defaultValue={notes} maxLength={500} className="field" /></Field>
        {state?.error && <p className="text-sm text-wine">{state.error}</p>}
        <button disabled={pending} className="btn-light h-9 w-full">{pending ? "Saving…" : "Save shipping details"}</button>
        <p className="text-[11px] text-muted">The customer gets the tracking number in the Shipped email. Add or change it after that and they get a separate email.</p>
      </div>
    </form>
  );
}

"use client";

import { askConfirm } from "@/components/admin/confirm";
import { useActionState, useEffect, useState, useTransition } from "react";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteCoupon, saveCoupon, toggleCoupon } from "@/app/admin/ops-actions";
import { cn, formatPrice } from "@/lib/utils";
import { useToast } from "../toast";
import { Field, Switch } from "./form-bits";

type Coupon = {
  id: string; code: string; description: string; type: string; value: number; minOrder: number; maxDiscount: number;
  startsAt: string; endsAt: string; isActive: boolean; isPublic: boolean; perCustomerLimit: number; usageLimit: number; usedCount: number;
  expired: boolean; orders: number; discounted: number;
};

export function CouponManager({ coupons, currency }: { coupons: Coupon[]; currency: string }) {
  const [editing, setEditing] = useState<Coupon | "new" | null>(null);
  const [state, action, saving] = useActionState(saveCoupon, null);
  const [type, setType] = useState("PERCENTAGE");
  const [busy, start] = useTransition();
  const { toast } = useToast();
  const p = (n: number) => formatPrice(n, currency);
  const current = editing && editing !== "new" ? editing : null;

  useEffect(() => setType(current?.type ?? "PERCENTAGE"), [editing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (state?.ok) {
      toast(state.message ?? "Saved");
      setEditing(null);
    }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const describe = (c: Coupon) => (c.type === "PERCENTAGE" ? `${c.value}% off${c.maxDiscount ? ` (max ${p(c.maxDiscount)})` : ""}` : c.type === "FIXED" ? `${p(c.value)} off` : "Free delivery");

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
      <div className="overflow-hidden rounded-lg border border-line bg-white">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <p className="text-sm font-medium">{coupons.length} codes</p>
          <button onClick={() => setEditing("new")} className="btn-dark h-9 px-4"><Plus size={15} /> New code</button>
        </div>
        {coupons.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted">No coupons yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {coupons.map((c) => {
              const status = !c.isActive ? "Off" : c.expired ? "Expired" : c.usageLimit && c.usedCount >= c.usageLimit ? "Used up" : "Live";
              return (
                <li key={c.id} className={cn("flex flex-wrap items-center gap-4 px-5 py-4", current?.id === c.id && "bg-paper")}>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => navigator.clipboard?.writeText(c.code).then(() => toast(`${c.code} copied`))}
                        className="flex items-center gap-1.5 border border-dashed border-ink/40 px-2 py-0.5 font-mono text-sm font-medium hover:border-ink"
                        title="Copy code"
                      >
                        {c.code} <Copy size={11} className="text-muted" />
                      </button>
                      <span className={cn("rounded-full px-2 py-0.5 text-[11px]", status === "Live" ? "bg-[#E1EBDF] text-[#3B5A35]" : "bg-sand text-muted")}>{status}</span>
                      {c.isPublic && <span className="text-[11px] text-muted">Public</span>}
                    </div>
                    <p className="mt-1.5 text-sm">{describe(c)}{c.minOrder > 0 && <span className="text-muted">, min {p(c.minOrder)}</span>}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      Used {c.usedCount}{c.usageLimit ? `/${c.usageLimit}` : ""}, {c.perCustomerLimit ? `${c.perCustomerLimit} per customer` : "unlimited per customer"}
                      {c.discounted > 0 && `, ${p(c.discounted)} given in ${c.orders} orders`}
                      {c.endsAt && `, ends ${new Date(c.endsAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
                    </p>
                  </div>
                  <Switch on={c.isActive} label={`Toggle ${c.code}`} onChange={() => start(() => toggleCoupon(c.id))} disabled={busy} />
                  <button onClick={() => setEditing(c)} className="p-2 text-muted hover:text-ink" title="Edit"><Pencil size={15} /></button>
                  <button
                    onClick={async () => (await askConfirm(`Delete ${c.code}? Past orders keep their discount.`)) && start(async () => { await deleteCoupon(c.id); toast(`${c.code} deleted`, { tone: "info" }); })}
                    className="p-2 text-muted hover:text-wine" title="Delete"
                  ><Trash2 size={15} /></button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {editing ? (
        <form key={current?.id ?? "new"} action={action} data-keep={!!state?.error} className="h-fit rounded-lg border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-sm font-medium">{current ? `Edit ${current.code}` : "New coupon"}</h2>
            <button type="button" onClick={() => setEditing(null)} className="text-xs text-muted hover:text-ink">Cancel</button>
          </div>
          <div className="space-y-4 p-5">
            <input type="hidden" name="id" value={current?.id ?? ""} />
            <Field label="Code *"><input name="code" required defaultValue={current?.code} maxLength={40} className="field font-mono uppercase" placeholder="SUMMER15" /></Field>
            <Field label="Internal note"><input name="description" defaultValue={current?.description} maxLength={160} className="field" /></Field>
            <Field label="Discount type">
              <select name="type" value={type} onChange={(e) => setType(e.target.value)} className="field">
                <option value="PERCENTAGE">Percentage off</option>
                <option value="FIXED">Fixed amount off</option>
                <option value="FREE_SHIPPING">Free delivery</option>
              </select>
            </Field>
            {type !== "FREE_SHIPPING" && (
              <div className="grid grid-cols-2 gap-3">
                <Field label={type === "PERCENTAGE" ? "Percent *" : "Amount *"}><input name="value" type="number" min={1} max={type === "PERCENTAGE" ? 90 : undefined} required defaultValue={current?.value || ""} className="field" /></Field>
                {type === "PERCENTAGE" && <Field label="Max discount" hint="0 = no cap"><input name="maxDiscount" type="number" min={0} defaultValue={current?.maxDiscount ?? 0} className="field" /></Field>}
              </div>
            )}
            <Field label="Minimum order"><input name="minOrder" type="number" min={0} defaultValue={current?.minOrder ?? 0} className="field" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Uses per customer" hint="0 = unlimited"><input name="perCustomerLimit" type="number" min={0} defaultValue={current?.perCustomerLimit ?? 1} className="field" /></Field>
              <Field label="Total uses" hint="0 = unlimited"><input name="usageLimit" type="number" min={0} defaultValue={current?.usageLimit ?? 0} className="field" /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Starts"><input name="startsAt" type="datetime-local" defaultValue={current?.startsAt} className="field text-xs" /></Field>
              <Field label="Ends"><input name="endsAt" type="datetime-local" defaultValue={current?.endsAt} className="field text-xs" /></Field>
            </div>
            <label className="flex items-center justify-between text-sm">Active<input type="checkbox" name="isActive" defaultChecked={current?.isActive ?? true} className="h-4 w-4 accent-[#1c1a17]" /></label>
            <label className="flex items-center justify-between text-sm">Public (can be advertised)<input type="checkbox" name="isPublic" defaultChecked={current?.isPublic ?? false} className="h-4 w-4 accent-[#1c1a17]" /></label>
            {state?.error && <p className="text-sm text-wine">{state.error}</p>}
            <button disabled={saving} className="btn-dark h-10 w-full">{saving ? "Saving…" : current ? "Save changes" : "Create coupon"}</button>
          </div>
        </form>
      ) : (
        <div className="h-fit border border-dashed border-line p-6 text-sm text-muted">
          <p className="font-medium text-ink">How limits work</p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5">
            <li>“Per customer” matches by account, email and phone, so the same person can&apos;t reuse a code with a new email.</li>
            <li>Cancelling an order gives the use back.</li>
            <li>Discounts are recalculated on the server — editing the page can&apos;t change them.</li>
          </ul>
        </div>
      )}
    </div>
  );
}

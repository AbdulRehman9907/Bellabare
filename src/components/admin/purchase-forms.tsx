"use client";

import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, X } from "lucide-react";
import { askConfirm } from "@/components/admin/confirm";
import { addSupplierPayment, deletePurchase, deleteSupplierPayment, receivePurchase, savePurchase } from "@/app/admin/purchase-actions";
import { cn, formatPrice, todayInput } from "@/lib/utils";
import { useToast } from "../toast";
import { Field, Notice } from "./form-bits";

export type PickProduct = { id: string; name: string; stock: number; category: string };
export type PickOption = { id: string; name: string };
export type PickAccount = { id: string; name: string; balance: number };

type Line = { key: number; mode: "existing" | "new"; productId: string; name: string; categoryId: string; price: string; quantity: string; unitCost: string };
let nextKey = 1;
const blank = (mode: Line["mode"] = "new"): Line => ({ key: nextKey++, mode, productId: "", name: "", categoryId: "", price: "", quantity: "1", unitCost: "" });

/** "Paid from" choices: an account, a partner paying directly, or money outside the books. */
function PayFromSelect({ accounts, partners, currency, name = "payFrom" }: { accounts: PickAccount[]; partners: PickOption[]; currency: string; name?: string }) {
  return (
    <select name={name} className="field h-10" defaultValue={accounts[0] ? `acc:${accounts[0].id}` : ""}>
      {accounts.map((a) => <option key={a.id} value={`acc:${a.id}`}>{a.name} ({formatPrice(a.balance, currency)})</option>)}
      {partners.map((p) => <option key={p.id} value={`partner:${p.id}`}>Paid directly by {p.name}</option>)}
      <option value="">Not from a tracked account</option>
    </select>
  );
}

export function PurchaseForm({
  products, categories, accounts, partners, suppliers, currency, initial,
}: {
  products: PickProduct[]; categories: PickOption[]; accounts: PickAccount[]; partners: PickOption[]; suppliers: { name: string; phone: string }[]; currency: string;
  initial?: { id: string; supplier: string; date: string; notes: string; lines: { productId: string; quantity: number; unitCost: number }[]; paid: number };
}) {
  const [state, action, pending] = useActionState(savePurchase, null);
  const [lines, setLines] = useState<Line[]>(() =>
    initial ? initial.lines.map((l) => ({ ...blank("existing"), productId: l.productId, quantity: String(l.quantity), unitCost: String(l.unitCost) })) : [blank("new")],
  );
  const [supplier, setSupplier] = useState(initial?.supplier ?? "");
  const router = useRouter();
  const { toast } = useToast();
  const p = (n: number) => formatPrice(n, currency);
  const total = useMemo(() => lines.reduce((sum, l) => sum + (Math.max(0, Math.round(Number(l.quantity))) || 0) * (Math.max(0, Math.round(Number(l.unitCost))) || 0), 0), [lines]);
  const known = suppliers.find((s) => s.name.toLowerCase() === supplier.trim().toLowerCase());
  const payload = JSON.stringify(
    lines.map((l) => (l.mode === "existing" ? { productId: l.productId, quantity: l.quantity, unitCost: l.unitCost } : { name: l.name, categoryId: l.categoryId, price: l.price, quantity: l.quantity, unitCost: l.unitCost })),
  );

  useEffect(() => {
    if (!state?.ok) return;
    toast(state.message ?? "Saved");
    if (state.id) router.push(`/admin/purchases/${state.id}`);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  return (
    <form action={action} data-keep={!!state?.error} className="rounded-lg border border-line bg-white">
      <h2 className="border-b border-line px-5 py-4 text-sm font-medium">{initial ? "Edit bill" : "New purchase"}</h2>
      <div className="space-y-4 p-5">
        {initial && <input type="hidden" name="id" value={initial.id} />}
        <input type="hidden" name="lines" value={payload} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Supplier">
            <input name="supplier" required maxLength={80} list="supplier-list" value={supplier} onChange={(e) => setSupplier(e.target.value)} className="field h-10" autoComplete="off" />
            <datalist id="supplier-list">{suppliers.map((s) => <option key={s.name} value={s.name} />)}</datalist>
          </Field>
          <Field label="Supplier phone" hint={known ? "Leave empty to keep the saved number." : "Optional."}>
            <input name="supplierPhone" maxLength={30} placeholder={known?.phone || ""} className="field h-10" />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Bill date"><input name="date" type="date" defaultValue={initial?.date ?? todayInput()} className="field h-10" /></Field>
          <Field label="Notes"><input name="notes" maxLength={300} defaultValue={initial?.notes} placeholder="Bill number, anything to remember" className="field h-10" /></Field>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-medium">Suits on this bill</p>
          {lines.map((l, i) => (
            <div key={l.key} className="space-y-3 rounded-md border border-line bg-paper/60 p-3">
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted">{i + 1}.</span>
                <div className="flex flex-1 gap-1 text-xs">
                  {(["new", "existing"] as const).map((m) => (
                    <button key={m} type="button" onClick={() => set(l.key, { mode: m })} className={cn("rounded-full border px-3 py-1.5", l.mode === m ? "border-ink bg-ink text-paper" : "border-line bg-white")}>
                      {m === "new" ? "New design" : "More of a suit I sell"}
                    </button>
                  ))}
                </div>
                {lines.length > 1 && <button type="button" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="p-2 text-muted hover:text-wine" aria-label="Remove line"><X size={15} /></button>}
              </div>
              {l.mode === "existing" ? (
                <select value={l.productId} onChange={(e) => set(l.key, { productId: e.target.value })} required className="field h-10">
                  <option value="" disabled>Choose a product…</option>
                  {products.map((pr) => <option key={pr.id} value={pr.id}>{pr.name} ({pr.category}, {pr.stock} in stock)</option>)}
                </select>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <input value={l.name} onChange={(e) => set(l.key, { name: e.target.value })} required maxLength={120} placeholder="Design name, e.g. Mint lawn 3-piece" className="field col-span-2 h-10" />
                  <select value={l.categoryId} onChange={(e) => set(l.key, { categoryId: e.target.value })} required className="field h-10">
                    <option value="" disabled>Category…</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <input value={l.price} onChange={(e) => set(l.key, { price: e.target.value })} required type="number" min={1} inputMode="numeric" placeholder="Selling price" className="field h-10" />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Quantity"><input value={l.quantity} onChange={(e) => set(l.key, { quantity: e.target.value })} required type="number" min={1} max={10000} inputMode="numeric" className="field h-10" /></Field>
                <Field label="Cost per suit"><input value={l.unitCost} onChange={(e) => set(l.key, { unitCost: e.target.value })} required type="number" min={0} inputMode="numeric" className="field h-10" /></Field>
                <p className="col-span-2 text-right text-sm text-muted">{p((Number(l.quantity) || 0) * (Number(l.unitCost) || 0))}</p>
              </div>
            </div>
          ))}
          {lines.length < 50 && (
            <button type="button" onClick={() => setLines((ls) => [...ls, blank(ls[ls.length - 1]?.mode ?? "new")])} className="btn-light h-10 w-full"><Plus size={15} /> Add another suit</button>
          )}
        </div>

        <div className="flex items-baseline justify-between border-t border-line pt-4">
          <span className="text-sm text-muted">Bill total</span>
          <span className="text-lg font-medium tabular-nums">{p(total)}</span>
        </div>
        {initial && initial.paid > 0 && <p className="text-xs text-muted">Already paid {p(initial.paid)}. The bill can't be less than that.</p>}

        {!initial && (
          <>
            <label className="flex items-start gap-3 rounded-md border border-line p-3 text-sm">
              <input type="checkbox" name="arrived" defaultChecked className="mt-0.5 h-4 w-4 accent-[#2b1a25]" />
              <span>Suits already arrived<span className="block text-xs text-muted">Untick if they're coming later. Stock is added when you mark the bill as received.</span></span>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Paid now" hint="Leave empty if you'll pay later."><input name="paidNow" type="number" min={0} inputMode="numeric" className="field h-10" /></Field>
              <Field label="Paid from"><PayFromSelect accounts={accounts} partners={partners} currency={currency} /></Field>
            </div>
          </>
        )}
        <Notice state={state?.error ? state : null} />
        <button disabled={pending} className="btn-dark h-11 w-full">{pending ? "Saving…" : initial ? "Save changes" : "Save bill"}</button>
        {!initial && <p className="text-[11px] text-muted">New designs are created switched off, so customers don&apos;t see them until you add photos and switch them on.</p>}
      </div>
    </form>
  );
}

export function ReceiveForm({ id, items }: { id: string; items: { id: string; name: string; quantity: number }[] }) {
  const [state, action, pending] = useActionState(receivePurchase, null);
  const { toast } = useToast();
  useEffect(() => { if (state?.ok) toast(state.message ?? "Received"); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <form action={action} className="rounded-lg border border-line bg-white">
      <h2 className="border-b border-line px-5 py-4 text-sm font-medium">Mark as received</h2>
      <div className="space-y-3 p-5">
        <input type="hidden" name="id" value={id} />
        <p className="text-xs text-muted">Change a number if fewer suits arrived than you ordered.</p>
        {items.map((i) => (
          <label key={i.id} className="flex items-center gap-3 text-sm">
            <span className="min-w-0 flex-1 truncate">{i.name}</span>
            <input name={`received_${i.id}`} type="number" min={0} max={i.quantity} defaultValue={i.quantity} inputMode="numeric" className="field h-10 w-24" />
            <span className="w-16 text-xs text-muted">of {i.quantity}</span>
          </label>
        ))}
        <Notice state={state?.error ? state : null} />
        <button disabled={pending} className="btn-dark h-10 w-full">{pending ? "Adding stock…" : "Add to stock"}</button>
      </div>
    </form>
  );
}

export function PaymentForm({ purchaseId, owed, accounts, partners, currency }: { purchaseId: string; owed: number; accounts: PickAccount[]; partners: PickOption[]; currency: string }) {
  const [state, action, pending] = useActionState(addSupplierPayment, null);
  const ref = useRef<HTMLFormElement>(null);
  const { toast } = useToast();
  useEffect(() => {
    if (state?.ok) { ref.current?.reset(); toast(state.message ?? "Saved"); }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <form ref={ref} action={action} data-keep={!!state?.error} className="rounded-lg border border-line bg-white">
      <h2 className="border-b border-line px-5 py-4 text-sm font-medium">Pay the supplier</h2>
      <div className="space-y-3 p-5">
        <input type="hidden" name="purchaseId" value={purchaseId} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount"><input name="amount" type="number" min={1} max={owed} defaultValue={owed} required inputMode="numeric" className="field h-10" /></Field>
          <Field label="Date"><input name="date" type="date" defaultValue={todayInput()} className="field h-10" /></Field>
        </div>
        <Field label="Paid from"><PayFromSelect accounts={accounts} partners={partners} currency={currency} /></Field>
        <Field label="Notes"><input name="notes" maxLength={200} className="field h-10" /></Field>
        <Notice state={state?.error ? state : null} />
        <button disabled={pending} className="btn-dark h-10 w-full">{pending ? "Saving…" : "Record payment"}</button>
      </div>
    </form>
  );
}

export function PaymentDelete({ id, label }: { id: string; label: string }) {
  const [busy, start] = useTransition();
  const { toast } = useToast();
  return (
    <button
      disabled={busy}
      title="Delete payment"
      onClick={async () => (await askConfirm(`Delete this payment of ${label}? The money goes back where it came from, and every owner is emailed.`)) && start(async () => {
        const r = await deleteSupplierPayment(id);
        toast(r?.error ?? "Payment deleted", { tone: r?.error ? "error" : "info" });
      })}
      className="p-2 text-muted hover:text-wine"
    >
      <Trash2 size={14} />
    </button>
  );
}

export function PurchaseDelete({ id, received }: { id: string; received: boolean }) {
  const [busy, start] = useTransition();
  const router = useRouter();
  const { toast } = useToast();
  return (
    <button
      disabled={busy}
      onClick={async () => (await askConfirm(received ? "Delete this bill? Its suits are taken back out of stock, its payments are undone, and every owner is emailed." : "Delete this bill? Its payments are undone, new designs that never sold are removed, and every owner is emailed.", "Delete bill")) && start(async () => {
        const r = await deletePurchase(id);
        toast(r?.error ?? "Bill deleted", { tone: r?.error ? "error" : "info" });
        if (!r?.error) router.push("/admin/purchases");
      })}
      className="text-sm text-muted hover:text-wine"
    >
      Delete bill
    </button>
  );
}

"use client";

import { askConfirm } from "@/components/admin/confirm";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { addInvestment, addPayout, deleteInvestment, deletePartner, deletePayout, savePartner, setSplitModel, settlePartner, type FinState } from "@/app/admin/finance-actions";
import { formatPrice, todayInput } from "@/lib/utils";
import { useToast } from "../toast";
import { Field, Notice } from "./form-bits";

type Opt = { id: string; name: string };
type Acc = { id: string; name: string; balance: number };

function useOk(state: FinState, onOk?: () => void) {
  const ref = useRef<HTMLFormElement>(null);
  const { toast } = useToast();
  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      toast(state.message ?? "Saved");
      onOk?.();
    }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}

function AccountSelect({ accounts, currency, label, hint }: { accounts: Acc[]; currency: string; label: string; hint?: string }) {
  return (
    <Field label={label} hint={hint}>
      <select name="accountId" className="field h-10" defaultValue={accounts[0]?.id ?? ""}>
        {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({formatPrice(a.balance, currency)})</option>)}
        <option value="">Not a tracked account</option>
      </select>
    </Field>
  );
}

export function SplitModelPicker({ model }: { model: string }) {
  const [busy, start] = useTransition();
  return (
    <select value={model} disabled={busy} onChange={(e) => start(() => setSplitModel(e.target.value))} className="field h-9 w-auto text-xs">
      <option value="CAPITAL">By money put in</option>
      <option value="EQUAL">Equal split</option>
      <option value="CUSTOM">Custom percentages</option>
    </select>
  );
}

export function InvestmentForm({ partners, accounts, currency }: { partners: Opt[]; accounts: Acc[]; currency: string }) {
  const [state, action, pending] = useActionState(addInvestment, null);
  const ref = useOk(state);
  return (
    <form ref={ref} action={action} data-keep={!!state?.error} className="rounded-lg border border-line bg-white">
      <h2 className="border-b border-line px-5 py-4 text-sm font-medium">Money put in</h2>
      <div className="space-y-3 p-5">
        <Field label="Partner"><select name="partnerId" required className="field h-10" defaultValue=""><option value="" disabled>Choose…</option>{partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount" hint="Negative to take capital out"><input name="amount" type="number" required inputMode="numeric" className="field h-10" /></Field>
          <Field label="Date"><input name="date" type="date" defaultValue={todayInput()} className="field h-10" /></Field>
        </div>
        <AccountSelect accounts={accounts} currency={currency} label="Into account" hint="Its balance goes up (or down for money taken out)." />
        <Field label="How it was paid"><input name="source" defaultValue="Bank transfer" maxLength={60} className="field h-10" /></Field>
        <Field label="Notes"><input name="notes" maxLength={200} className="field h-10" /></Field>
        <Notice state={state?.error ? state : null} />
        <button disabled={pending || partners.length === 0} className="btn-dark h-10 w-full">{pending ? "Saving…" : "Save"}</button>
      </div>
    </form>
  );
}

export function PayoutForm({ partners, accounts, currency }: { partners: (Opt & { owed: number })[]; accounts: Acc[]; currency: string }) {
  const [state, action, pending] = useActionState(addPayout, null);
  const ref = useOk(state);
  return (
    <form ref={ref} action={action} data-keep={!!state?.error} className="rounded-lg border border-line bg-white">
      <h2 className="border-b border-line px-5 py-4 text-sm font-medium">Pay out profit</h2>
      <div className="space-y-3 p-5">
        <Field label="Partner">
          <select name="partnerId" required className="field h-10" defaultValue="">
            <option value="" disabled>Choose…</option>
            {partners.map((p) => <option key={p.id} value={p.id}>{p.name} ({formatPrice(Math.max(0, p.owed), currency)} owed)</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount"><input name="amount" type="number" min={1} required inputMode="numeric" className="field h-10" /></Field>
          <Field label="Date"><input name="date" type="date" defaultValue={todayInput()} className="field h-10" /></Field>
        </div>
        <AccountSelect accounts={accounts} currency={currency} label="Paid from" />
        <Field label="Notes"><input name="notes" maxLength={200} className="field h-10" /></Field>
        <Notice state={state?.error ? state : null} />
        <button disabled={pending || partners.length === 0} className="btn-dark h-10 w-full">{pending ? "Saving…" : "Record payment"}</button>
      </div>
    </form>
  );
}

/** Delete button for a capital entry or a payout. Every owner is emailed when one is deleted. */
export function MoneyDelete({ id, kind, label }: { id: string; kind: "investment" | "payout"; label: string }) {
  const [busy, start] = useTransition();
  const { toast } = useToast();
  return (
    <button
      disabled={busy}
      title="Delete"
      onClick={async () => (await askConfirm(`Delete ${label}? Any account it touched is put back, and every owner is emailed.`)) && start(async () => {
        const r = kind === "investment" ? await deleteInvestment(id) : await deletePayout(id);
        toast(r?.error ?? "Deleted", { tone: r?.error ? "error" : "info" });
      })}
      className="p-2 text-muted hover:text-wine"
    >
      <Trash2 size={13} />
    </button>
  );
}

export function PartnerForm({ partners, logins }: { partners: { id: string; name: string; email: string; splitPct: number; userId: string | null; left: boolean }[]; logins: { id: string; name: string; email: string }[] }) {
  const [editing, setEditing] = useState<(typeof partners)[number] | null>(null);
  const [state, action, pending] = useActionState(savePartner, null);
  const [busy, start] = useTransition();
  const { toast } = useToast();
  useEffect(() => {
    if (state?.ok) {
      toast(state.message ?? "Saved");
      setEditing(null);
    }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="rounded-lg border border-line bg-white">
      <h2 className="border-b border-line px-5 py-4 text-sm font-medium">Partners</h2>
      <ul className="divide-y divide-line">
        {partners.map((p) => (
          <li key={p.id} className="flex items-center gap-2 px-5 py-2.5 text-sm">
            <span className="min-w-0 flex-1 truncate">
              {p.name} {p.left ? <span className="text-xs text-muted">left</span> : <span className="text-xs text-muted">{p.splitPct}%</span>}
              {p.userId && <span className="block truncate text-xs text-muted">Login: {logins.find((l) => l.id === p.userId)?.email ?? "removed"}</span>}
            </span>
            {!p.left && <button onClick={() => setEditing(p)} className="p-2 text-muted hover:text-ink" title="Edit"><Pencil size={13} /></button>}
            <button
              disabled={busy}
              onClick={async () => (await askConfirm(`Remove ${p.name}? Only partners with no money records can be removed.`, "Remove")) && start(async () => {
                const r = await deletePartner(p.id);
                toast(r?.error ?? "Partner removed", { tone: r?.error ? "error" : "info" });
              })}
              className="p-2 text-muted hover:text-wine"
              title="Remove"
            >
              <Trash2 size={13} />
            </button>
          </li>
        ))}
      </ul>
      <form key={editing?.id ?? "new"} action={action} data-keep={!!state?.error} className="space-y-3 border-t border-line p-5">
        <p className="text-xs font-medium">{editing ? `Edit ${editing.name}` : "Add partner"}</p>
        <input type="hidden" name="id" value={editing?.id ?? ""} />
        <input name="name" required defaultValue={editing?.name} placeholder="Name" maxLength={60} className="field h-10" />
        <input name="email" type="email" defaultValue={editing?.email} placeholder="Email (optional)" className="field h-10" />
        <Field label="Their admin login" hint="Optional. Shows which super admin account belongs to this partner.">
          <select name="userId" defaultValue={editing?.userId ?? ""} className="field h-10">
            <option value="">None</option>
            {logins.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.email})</option>)}
          </select>
        </Field>
        <Field label="Custom split %" hint="Used only with “Custom percentages”"><input name="splitPct" type="number" min={0} max={100} step="0.5" defaultValue={editing?.splitPct ?? 50} className="field h-10" /></Field>
        <Notice state={state?.error ? state : null} />
        <div className="flex gap-2">
          {editing && <button type="button" onClick={() => setEditing(null)} className="btn-light h-10 flex-1">Cancel</button>}
          <button disabled={pending} className="btn-dark h-10 flex-1">{editing ? "Save" : "Add partner"}</button>
        </div>
      </form>
    </div>
  );
}

export function SettleForm({ partner, products, accounts, currency }: { partner: { id: string; name: string; figure: number }; products: { id: string; name: string; stock: number; costPrice: number }[]; accounts: Acc[]; currency: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(settlePartner, null);
  const [lines, setLines] = useState<{ key: number; productId: string; quantity: string }[]>([]);
  const ref = useOk(state, () => setOpen(false));
  const p = (n: number) => formatPrice(n, currency);
  const worth = lines.reduce((sum, l) => sum + (products.find((x) => x.id === l.productId)?.costPrice ?? 0) * (Math.max(0, Math.round(Number(l.quantity))) || 0), 0);
  const cash = partner.figure - worth;
  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} disabled={partner.figure < 0} className="btn-light h-9 px-4 text-xs">Settle {partner.name}</button>;
  }
  return (
    <form ref={ref} action={action} data-keep={!!state?.error} className="mt-3 space-y-3 rounded-md border border-line bg-paper p-4 print:hidden">
      <input type="hidden" name="partnerId" value={partner.id} />
      <input type="hidden" name="stock" value={JSON.stringify(lines.map((l) => ({ productId: l.productId, quantity: l.quantity })))} />
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">Settle {partner.name}: {p(partner.figure)}</p>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close"><X size={15} /></button>
      </div>
      <p className="text-xs text-muted">They can take some suits instead of money. Suits count at what they cost you.</p>
      {lines.map((l) => (
        <div key={l.key} className="flex gap-2">
          <select value={l.productId} onChange={(e) => setLines((ls) => ls.map((x) => (x.key === l.key ? { ...x, productId: e.target.value } : x)))} required className="field h-10 min-w-0 flex-1">
            <option value="" disabled>Choose a suit…</option>
            {products.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.stock} in stock, {p(x.costPrice)} each)</option>)}
          </select>
          <input value={l.quantity} onChange={(e) => setLines((ls) => ls.map((x) => (x.key === l.key ? { ...x, quantity: e.target.value } : x)))} type="number" min={1} inputMode="numeric" className="field h-10 w-20" />
          <button type="button" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="p-2 text-muted hover:text-wine" aria-label="Remove"><X size={15} /></button>
        </div>
      ))}
      <button type="button" onClick={() => setLines((ls) => [...ls, { key: Date.now(), productId: "", quantity: "1" }])} className="btn-light h-9 w-full text-xs"><Plus size={14} /> Add suits they take</button>
      <dl className="space-y-1 text-sm">
        {worth > 0 && <div className="flex justify-between"><dt className="text-muted">Suits (at cost)</dt><dd>{p(worth)}</dd></div>}
        <div className={`flex justify-between font-medium ${cash < 0 ? "text-wine" : ""}`}><dt>Money to pay</dt><dd>{p(cash)}</dd></div>
      </dl>
      {cash > 0 && <AccountSelect accounts={accounts} currency={currency} label="Paid from" />}
      <Notice state={state?.error ? state : null} />
      <button
        disabled={pending || cash < 0}
        onClick={async (e) => {
          e.preventDefault();
          const form = e.currentTarget.form;
          if (form && (await askConfirm(`Settle ${partner.name}? This pays them out and marks them as left. It can't be undone.`, "Settle"))) form.requestSubmit();
        }}
        className="btn-dark h-10 w-full"
      >
        {pending ? "Settling…" : "Settle and mark as left"}
      </button>
    </form>
  );
}

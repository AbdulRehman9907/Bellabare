"use client";

import { askConfirm } from "@/components/admin/confirm";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { addInvestment, deleteInvestment, deletePartner, savePartner, setSplitModel } from "@/app/admin/finance-actions";
import { useToast } from "../toast";
import { Field, Notice } from "./form-bits";

export function SplitModelPicker({ model }: { model: string }) {
  const [busy, start] = useTransition();
  return (
    <select value={model} disabled={busy} onChange={(e) => start(() => setSplitModel(e.target.value))} className="field h-8 w-auto text-xs">
      <option value="CAPITAL">By capital invested</option>
      <option value="EQUAL">Equal split</option>
      <option value="CUSTOM">Custom percentages</option>
    </select>
  );
}

export function InvestmentForm({ partners }: { partners: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(addInvestment, null);
  const ref = useRef<HTMLFormElement>(null);
  const { toast } = useToast();
  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      toast(state.message ?? "Saved");
    }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <form ref={ref} action={action} data-keep={!!state?.error} className="rounded-lg border border-line bg-white">
      <h2 className="border-b border-line px-5 py-4 text-sm font-medium">Record capital</h2>
      <div className="space-y-3 p-5">
        <Field label="Partner"><select name="partnerId" required className="field h-9" defaultValue=""><option value="" disabled>Choose…</option>{partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount" hint="Negative = withdrawal"><input name="amount" type="number" required className="field h-9" /></Field>
          <Field label="Date"><input name="date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className="field h-9" /></Field>
        </div>
        <Field label="Source"><input name="source" defaultValue="Bank Transfer" maxLength={60} className="field h-9" /></Field>
        <Field label="Notes"><input name="notes" maxLength={200} className="field h-9" /></Field>
        <Notice state={state?.error ? state : null} />
        <button disabled={pending || partners.length === 0} className="btn-dark h-9 w-full">Save entry</button>
      </div>
    </form>
  );
}

export function InvestmentDelete({ id }: { id: string }) {
  const [busy, start] = useTransition();
  return (
    <button disabled={busy} onClick={async () => (await askConfirm("Delete this capital entry?")) && start(() => deleteInvestment(id))} className="p-1 text-muted hover:text-wine" title="Delete"><Trash2 size={13} /></button>
  );
}

export function PartnerForm({ partners }: { partners: { id: string; name: string; email: string; splitPct: number }[] }) {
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
            <span className="flex-1">{p.name} <span className="text-xs text-muted">{p.splitPct}%</span></span>
            <button onClick={() => setEditing(p)} className="p-1 text-muted hover:text-ink" title="Edit"><Pencil size={13} /></button>
            <button disabled={busy} onClick={async () => (await askConfirm(`Remove ${p.name} and their capital history?`, "Remove")) && start(() => deletePartner(p.id))} className="p-1 text-muted hover:text-wine" title="Delete"><Trash2 size={13} /></button>
          </li>
        ))}
      </ul>
      <form key={editing?.id ?? "new"} action={action} data-keep={!!state?.error} className="space-y-3 border-t border-line p-5">
        <p className="text-xs font-medium">{editing ? `Edit ${editing.name}` : "Add partner"}</p>
        <input type="hidden" name="id" value={editing?.id ?? ""} />
        <input name="name" required defaultValue={editing?.name} placeholder="Name" maxLength={60} className="field h-9" />
        <input name="email" type="email" defaultValue={editing?.email} placeholder="Email (optional)" className="field h-9" />
        <Field label="Custom split %" hint="Used only with “Custom percentages”"><input name="splitPct" type="number" min={0} max={100} step="0.5" defaultValue={editing?.splitPct ?? 50} className="field h-9" /></Field>
        <Notice state={state?.error ? state : null} />
        <div className="flex gap-2">
          {editing && <button type="button" onClick={() => setEditing(null)} className="btn-light h-9 flex-1">Cancel</button>}
          <button disabled={pending} className="btn-dark h-9 flex-1">{editing ? "Save" : "Add partner"}</button>
        </div>
      </form>
    </div>
  );
}

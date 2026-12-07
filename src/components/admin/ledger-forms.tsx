"use client";

import { askConfirm } from "@/components/admin/confirm";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { ArrowLeftRight, Banknote, Building2, Plus, Smartphone, Trash2, X } from "lucide-react";
import { adjustAccount, deleteAccount, deleteExpense, saveAccount, saveExpense, transferFunds, type FinState } from "@/app/admin/finance-actions";
import { formatPrice, todayInput } from "@/lib/utils";
import { useToast } from "../toast";
import { Field, Notice } from "./form-bits";

type Acc = { id: string; name: string; type: string; bankName: string; accountNumber: string; balance: number; isDefault: boolean };
const ICON: Record<string, typeof Banknote> = { CASH: Banknote, BANK: Building2, WALLET: Smartphone };

function useResetOnOk(state: FinState, onOk?: () => void) {
  const ref = useRef<HTMLFormElement>(null);
  const { toast } = useToast();
  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      if (state.message) toast(state.message);
      onOk?.();
    }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}

export function ExpenseForm({ accounts, categories, currency }: { accounts: { id: string; name: string; balance: number }[]; categories: string[]; currency: string }) {
  const [state, action, pending] = useActionState(saveExpense, null);
  const ref = useResetOnOk(state);
  return (
    <form ref={ref} action={action} data-keep={!!state?.error} className="rounded-lg border border-line bg-white">
      <h2 className="border-b border-line px-5 py-4 text-sm font-medium">Log an expense</h2>
      <div className="space-y-3 p-5">
        <p className="text-xs text-muted">Buying suits? Use <a href="/admin/purchases" className="underline">Purchases</a> instead, so the stock is added and profit stays right.</p>
        <Field label="What was it for?"><input name="title" required maxLength={120} className="field h-9" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount"><input name="amount" type="number" min={1} required className="field h-9" /></Field>
          <Field label="Date"><input name="date" type="date" defaultValue={todayInput()} className="field h-9" /></Field>
        </div>
        <Field label="Category"><select name="category" className="field h-9">{categories.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Paid to"><input name="recipient" maxLength={80} className="field h-9" /></Field>
        <Field label="Paid from" hint="The balance is deducted automatically.">
          <select name="accountId" className="field h-9">
            <option value="">Not tracked</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({formatPrice(a.balance, currency)})</option>)}
          </select>
        </Field>
        <Notice state={state?.error ? state : null} />
        <button disabled={pending} className="btn-dark h-9 w-full">{pending ? "Saving…" : "Log expense"}</button>
      </div>
    </form>
  );
}

export function ExpenseDelete({ id, title }: { id: string; title: string }) {
  const [busy, start] = useTransition();
  const { toast } = useToast();
  return (
    <button disabled={busy} title="Delete" onClick={async () => (await askConfirm(`Delete “${title}”? Its amount goes back to the account it was paid from.`)) && start(async () => { await deleteExpense(id); toast("Expense deleted", { tone: "info" }); })} className="p-1.5 text-muted hover:text-wine">
      <Trash2 size={14} />
    </button>
  );
}

export function AccountsPanel({ accounts, currency }: { accounts: Acc[]; currency: string }) {
  const [panel, setPanel] = useState<"none" | "new" | "transfer" | { adjust: Acc }>("none");
  const [aState, addAcc, adding] = useActionState(saveAccount, null);
  const [tState, transfer, transferring] = useActionState(transferFunds, null);
  const [jState, adjust, adjusting] = useActionState(adjustAccount, null);
  const close = () => setPanel("none");
  const aRef = useResetOnOk(aState, close);
  const tRef = useResetOnOk(tState, close);
  const jRef = useResetOnOk(jState, close);
  const [busy, start] = useTransition();
  const { toast } = useToast();
  const p = (n: number) => formatPrice(n, currency);

  return (
    <div className="rounded-lg border border-line bg-white">
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 className="text-sm font-medium">Payment accounts</h2>
        <div className="flex gap-1">
          <button onClick={() => setPanel("transfer")} title="Transfer" className="p-1.5 text-muted hover:text-ink"><ArrowLeftRight size={15} /></button>
          <button onClick={() => setPanel("new")} title="Add account" className="p-1.5 text-muted hover:text-ink"><Plus size={16} /></button>
        </div>
      </div>
      <ul className="divide-y divide-line">
        {accounts.map((a) => {
          const Icon = ICON[a.type] ?? Banknote;
          return (
            <li key={a.id} className="group flex items-center gap-3 px-5 py-3">
              <Icon size={16} strokeWidth={1.5} className="text-muted" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{a.name} {a.isDefault && <span className="text-[10px] text-muted">default</span>}</p>
                <p className="truncate text-xs text-muted">{[a.bankName, a.accountNumber].filter(Boolean).join(", ") || a.type.toLowerCase()}</p>
              </div>
              <button onClick={() => setPanel({ adjust: a })} className="text-sm font-medium hover:underline" title="Adjust balance">{p(a.balance)}</button>
              <button disabled={busy} onClick={async () => (await askConfirm(`Delete ${a.name}?`)) && start(async () => { const r = await deleteAccount(a.id); toast(r?.error ?? "Account deleted", { tone: r?.error ? "error" : "info" }); })} className="hidden p-1 text-muted hover:text-wine group-hover:block" title="Delete"><Trash2 size={13} /></button>
            </li>
          );
        })}
      </ul>

      {panel !== "none" && (
        <div className="border-t border-line bg-paper p-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-medium">{panel === "new" ? "New account" : panel === "transfer" ? "Move money between accounts" : `Adjust ${panel.adjust.name}`}</p>
            <button onClick={close} aria-label="Close"><X size={14} /></button>
          </div>
          {panel === "new" && (
            <form ref={aRef} action={addAcc} data-keep={!!aState?.error} className="space-y-3">
              <input name="name" required placeholder="Account name" className="field h-9" />
              <select name="type" className="field h-9"><option value="BANK">Bank</option><option value="CASH">Cash</option><option value="WALLET">Mobile wallet</option></select>
              <div className="grid grid-cols-2 gap-2">
                <input name="bankName" placeholder="Bank / provider" className="field h-9" />
                <input name="accountNumber" placeholder="Last digits only" maxLength={40} className="field h-9" />
              </div>
              <input name="balance" type="number" min={0} placeholder="Opening balance" className="field h-9" />
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="isDefault" className="accent-[#1c1a17]" /> Default account</label>
              <Notice state={aState?.error ? aState : null} />
              <button disabled={adding} className="btn-dark h-9 w-full">Add account</button>
            </form>
          )}
          {panel === "transfer" && (
            <form ref={tRef} action={transfer} data-keep={!!tState?.error} className="space-y-3">
              <select name="from" required className="field h-9" defaultValue=""><option value="" disabled>From…</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({p(a.balance)})</option>)}</select>
              <select name="to" required className="field h-9" defaultValue=""><option value="" disabled>To…</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
              <input name="amount" type="number" min={1} required placeholder="Amount" className="field h-9" />
              <Notice state={tState?.error ? tState : null} />
              <button disabled={transferring} className="btn-dark h-9 w-full">Transfer</button>
            </form>
          )}
          {typeof panel === "object" && (
            <form ref={jRef} action={adjust} data-keep={!!jState?.error} className="space-y-3">
              <input type="hidden" name="id" value={panel.adjust.id} />
              <input name="amount" type="number" required placeholder="+5000 deposit or -2000 withdrawal" className="field h-9" />
              <input name="reason" required maxLength={120} placeholder="Reason (e.g. COD collected from TCS)" className="field h-9" />
              <Notice state={jState?.error ? jState : null} />
              <button disabled={adjusting} className="btn-dark h-9 w-full">Update balance</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

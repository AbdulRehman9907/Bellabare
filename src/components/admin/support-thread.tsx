"use client";

import { askConfirm } from "@/components/admin/confirm";
import Link from "next/link";
import { useActionState, useEffect, useRef, useTransition } from "react";
import { Mail, Phone, Trash2 } from "lucide-react";
import { addSupportNote, deleteSupport, setSupportStatus } from "@/app/admin/ops-actions";
import { useToast } from "../toast";

type Msg = {
  id: string; name: string; email: string; phone: string; subject: string; message: string; orderRef: string; status: string; createdAt: string;
  notes: { id: string; author: string; note: string; createdAt: string }[];
};

export function SupportThread({ msg }: { msg: Msg }) {
  const [state, action, pending] = useActionState(addSupportNote, null);
  const [busy, start] = useTransition();
  const { toast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);
  const when = (d: string) => new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
  const orderNum = msg.orderRef.toUpperCase().replace(/^BB-?/, "");

  return (
    <div className="rounded-lg border border-line bg-white">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line p-5">
        <div>
          <h2 className="text-lg font-medium">{msg.subject}</h2>
          <p className="mt-1 text-sm">{msg.name}</p>
          <div className="mt-1 flex flex-wrap gap-4 text-xs text-muted">
            <a href={`mailto:${msg.email}?subject=${encodeURIComponent(`Re: ${msg.subject}`)}`} className="flex items-center gap-1 hover:text-ink"><Mail size={12} /> {msg.email}</a>
            {msg.phone && <a href={`tel:${msg.phone}`} className="flex items-center gap-1 hover:text-ink"><Phone size={12} /> {msg.phone}</a>}
            {msg.orderRef && /^\d+$/.test(orderNum) && <Link href={`/admin/orders?q=${orderNum}`} className="hover:text-ink">Order BB-{orderNum}</Link>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select value={msg.status} disabled={busy} onChange={(e) => start(async () => { await setSupportStatus(msg.id, e.target.value); toast("Status updated"); })} className="field h-9 w-36">
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>
          <button onClick={async () => (await askConfirm("Delete this message?")) && start(() => deleteSupport(msg.id))} className="p-2 text-muted hover:text-wine" title="Delete"><Trash2 size={15} /></button>
        </div>
      </div>
      <div className="space-y-4 p-5">
        <div className="bg-paper p-4">
          <p className="mb-2 text-[11px] text-muted">{when(msg.createdAt)}</p>
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.message}</p>
        </div>
        {msg.notes.map((n) => (
          <div key={n.id} className="ml-6 border-l-2 border-wine/40 pl-4">
            <p className="text-[11px] text-muted">{n.author}, {when(n.createdAt)}, internal</p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{n.note}</p>
          </div>
        ))}
        <form ref={formRef} action={action} className="space-y-2 border-t border-line pt-4">
          <input type="hidden" name="id" value={msg.id} />
          <textarea name="note" rows={3} maxLength={2000} placeholder="Add an internal note (not sent to the customer)…" className="field" />
          {state?.error && <p className="text-sm text-wine">{state.error}</p>}
          <div className="flex justify-between gap-2">
            <a href={`mailto:${msg.email}?subject=${encodeURIComponent(`Re: ${msg.subject}`)}`} className="btn-light h-9 px-4">Reply by email</a>
            <button disabled={pending} className="btn-dark h-9 px-4">{pending ? "Saving…" : "Add note"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

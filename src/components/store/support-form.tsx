"use client";

import { useActionState } from "react";
import { Check } from "lucide-react";
import { sendSupport } from "@/app/(store)/actions";
import { SUPPORT_TOPICS } from "@/lib/support-topics";
import { Trap } from "./trap";

export function SupportForm({ defaults }: { defaults: { name: string; email: string; phone: string } | null }) {
  const [state, action, pending] = useActionState(sendSupport, null);
  if (state?.ok) {
    return (
      <div className="rounded-lg border border-line bg-white p-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-olive text-paper"><Check size={22} /></div>
        <p className="mt-6 font-serif text-3xl">Thanks for writing in</p>
        <p className="mt-2 text-sm text-muted">{state.message}</p>
      </div>
    );
  }
  return (
    <form action={action} data-keep={state?.ok === false} className="grid gap-4 rounded-lg border border-line bg-white p-6 sm:grid-cols-2 md:p-8">
      <Trap />
      <p className="font-serif text-3xl sm:col-span-2">Send us a message</p>
      <label><span className="mb-1.5 block text-xs font-medium">Name *</span><input name="name" required maxLength={80} defaultValue={defaults?.name} className="field" /></label>
      <label><span className="mb-1.5 block text-xs font-medium">Email *</span><input name="email" type="email" required defaultValue={defaults?.email} className="field" /></label>
      <label><span className="mb-1.5 block text-xs font-medium">Phone</span><input name="phone" inputMode="tel" defaultValue={defaults?.phone} placeholder="03XXXXXXXXX" className="field" /></label>
      <label><span className="mb-1.5 block text-xs font-medium">Order number</span><input name="orderRef" maxLength={30} placeholder="BB-1024 (optional)" className="field" /></label>
      <label className="sm:col-span-2"><span className="mb-1.5 block text-xs font-medium">Topic *</span>
        <select name="subject" required className="field" defaultValue="">
          <option value="" disabled>Choose a topic…</option>
          {SUPPORT_TOPICS.map((s) => <option key={s}>{s}</option>)}
        </select>
      </label>
      <label className="sm:col-span-2"><span className="mb-1.5 block text-xs font-medium">Message *</span><textarea name="message" required minLength={10} maxLength={3000} rows={6} className="field" /></label>
      {state?.message && <p className="text-sm text-wine sm:col-span-2" role="alert">{state.message}</p>}
      <button disabled={pending} className="btn-dark sm:col-span-2">{pending ? "Sending…" : "Send message"}</button>
    </form>
  );
}

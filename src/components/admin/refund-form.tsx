"use client";

import { startTransition, useActionState } from "react";
import { recordRefund, type OpState } from "@/app/admin/ops-actions";
import { askConfirm } from "./confirm";
import { Field, Notice } from "./form-bits";
import { useToast } from "../toast";

export function RefundForm({ id, left }: { id: string; left: number }) {
  const { toast } = useToast();
  // The form is replaced once the refund is saved, so the message is shown from here
  const [state, action, pending] = useActionState(async (prev: OpState, f: FormData) => {
    const res = await recordRefund(prev, f);
    if (res?.ok) toast(res.message ?? "Saved");
    return res;
  }, null);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        if (await askConfirm(`Record a refund of ${data.get("amount")} and email the customer?`, "Record refund")) startTransition(() => action(data));
      }}
      className="rounded-lg border border-line bg-white print:hidden"
    >
      <h2 className="border-b border-line px-5 py-4 text-sm font-medium">Refund</h2>
      <div className="space-y-3 p-5">
        <input type="hidden" name="id" value={id} />
        <Field label="Amount returned" hint={`Up to ${left.toLocaleString("en-US")}. Send the money yourself first: this only records it and emails the customer.`}>
          <input name="amount" type="number" required min={1} max={left} className="field h-9" />
        </Field>
        <Notice state={state?.error ? state : null} />
        <button disabled={pending} className="btn-light h-9 w-full">{pending ? "Saving…" : "Record refund"}</button>
      </div>
    </form>
  );
}

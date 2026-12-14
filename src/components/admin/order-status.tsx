"use client";

import { askConfirm } from "@/components/admin/confirm";
import { useRef, useState, useTransition } from "react";
import { deleteOrder, updateOrderStatus } from "@/app/admin/actions";
import { CANCEL_REASONS, type CancelReason, ORDER_STATUSES, cn } from "@/lib/utils";
import { useToast } from "../toast";

export function OrderStatusSelect({ id, status, compact }: { id: string; status: string; compact?: boolean }) {
  const [pending, start] = useTransition();
  const { toast } = useToast();
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState<CancelReason | "">("");
  const [note, setNote] = useState("");

  const save = (next: string, cancel?: { reason: string; note: string }) =>
    start(async () => {
      const res = await updateOrderStatus(id, next, cancel);
      if (res?.error) toast(res.error, { tone: "error" });
      else if (next === "CANCELLED") {
        dialog.current?.close();
        toast("Order cancelled. The customer has been emailed the reason.");
      }
    });

  return (
    <>
      <select
        value={status}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value;
          if (next === "CANCELLED") {
            setReason("");
            setNote("");
            dialog.current?.showModal();
            return;
          }
          save(next);
        }}
        className={cn("field capitalize", compact ? "h-9 w-36 text-base md:h-8 md:w-32 md:text-xs" : "h-10")}
      >
        {ORDER_STATUSES.map((s) => (
          <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>
        ))}
      </select>

      <dialog
        ref={dialog}
        aria-labelledby={`cancel-${id}`}
        onClick={(e) => e.target === e.currentTarget && !pending && dialog.current?.close()}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-line bg-white p-0 text-left text-ink backdrop:bg-ink/50"
      >
        <form
          className="p-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason) save("CANCELLED", { reason, note });
          }}
        >
          <p id={`cancel-${id}`} className="font-medium">Why is this order cancelled?</p>
          <p className="mt-1 text-sm text-muted">We email the customer the reason. Its items go back into stock.</p>
          <div className="mt-4 space-y-2">
            {(Object.keys(CANCEL_REASONS) as CancelReason[]).map((k) => (
              <label key={k} className="flex cursor-pointer items-start gap-3 rounded border border-line p-3 text-sm has-[:checked]:border-ink">
                <input type="radio" name="reason" value={k} checked={reason === k} onChange={() => setReason(k)} className="mt-0.5" />
                <span>
                  {CANCEL_REASONS[k].label}
                  {CANCEL_REASONS[k].text && <span className="block text-xs text-muted">Customer reads: “{CANCEL_REASONS[k].text}”</span>}
                </span>
              </label>
            ))}
          </div>
          <label className="mt-4 block text-sm">
            {reason === "OTHER" ? "Note for the customer" : "Extra note for the customer (optional)"}
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={300}
              rows={2}
              required={reason === "OTHER"}
              placeholder="e.g. We can send the same suit in another colour if you'd like."
              className="field mt-1 w-full py-2 text-base md:text-sm"
            />
          </label>
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" onClick={() => dialog.current?.close()} disabled={pending} className="btn-light h-10">Go back</button>
            <button type="submit" disabled={!reason || pending} className="btn-wine h-10">{pending ? "Cancelling…" : "Cancel order"}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}

export function DeleteOrderButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      disabled={pending}
      onClick={async () => {
        if ((await askConfirm("Permanently delete this order? This cannot be undone and stock is not restored."))) start(() => deleteOrder(id));
      }}
      className="text-sm text-wine hover:underline"
    >
      Delete order
    </button>
  );
}

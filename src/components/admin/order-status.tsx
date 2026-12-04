"use client";

import { askConfirm } from "@/components/admin/confirm";
import { useTransition } from "react";
import { deleteOrder, updateOrderStatus } from "@/app/admin/actions";
import { ORDER_STATUSES, cn } from "@/lib/utils";
import { useToast } from "../toast";

export function OrderStatusSelect({ id, status, compact }: { id: string; status: string; compact?: boolean }) {
  const [pending, start] = useTransition();
  const { toast } = useToast();
  return (
    <select
      value={status}
      disabled={pending}
      onChange={async (e) => {
        const next = e.target.value;
        if (next === "CANCELLED" && !(await askConfirm("Cancel this order? Its items will be returned to stock.", "Cancel order"))) return;
        start(async () => {
          const res = await updateOrderStatus(id, next);
          if (res?.error) toast(res.error, { tone: "error" });
        });
      }}
      className={cn("field capitalize", compact ? "h-9 w-36 text-base md:h-8 md:w-32 md:text-xs" : "h-10")}
    >
      {ORDER_STATUSES.map((s) => (
        <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>
      ))}
    </select>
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

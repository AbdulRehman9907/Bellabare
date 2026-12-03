"use client";

import { askConfirm } from "@/components/admin/confirm";
import { useTransition } from "react";
import { Eye, EyeOff, Trash2 } from "lucide-react";
import { deleteReview, moderateReview } from "@/app/admin/ops-actions";
import { useToast } from "../toast";

export function ReviewActions({ id, approved }: { id: string; approved: boolean }) {
  const [busy, start] = useTransition();
  const { toast } = useToast();
  return (
    <div className="flex shrink-0 items-start gap-1">
      <button disabled={busy} title={approved ? "Hide" : "Show"} onClick={() => start(async () => { await moderateReview(id, !approved); toast(approved ? "Review hidden" : "Review visible"); })} className="p-2 text-muted hover:text-ink">
        {approved ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
      <button disabled={busy} title="Delete" onClick={async () => (await askConfirm("Delete this review permanently?")) && start(async () => { await deleteReview(id); toast("Review deleted", { tone: "info" }); })} className="p-2 text-muted hover:text-wine">
        <Trash2 size={15} />
      </button>
    </div>
  );
}

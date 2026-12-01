"use client";

import { useState, useTransition } from "react";
import { setUserActive } from "@/app/admin/ops-actions";
import { useToast } from "../toast";
import { Switch } from "./form-bits";

export function CustomerActive({ id, active }: { id: string; active: boolean }) {
  const [on, setOn] = useState(active);
  const [busy, start] = useTransition();
  const { toast } = useToast();
  return (
    <span className="flex items-center gap-2">
      <Switch
        on={on}
        disabled={busy}
        label="Account active"
        onChange={() => {
          if (on && !confirm("Deactivate this customer account? They'll be signed out and can't sign in.")) return;
          start(async () => {
            const r = await setUserActive(id, !on);
            if (r?.error) return toast(r.error, { tone: "error" });
            setOn(!on);
            toast(on ? "Account deactivated" : "Account reactivated");
          });
        }}
      />
      <span className="text-xs text-muted">{on ? "Active" : "Blocked"}</span>
    </span>
  );
}

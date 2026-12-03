"use client";

import { askConfirm } from "@/components/admin/confirm";
import { PasswordField } from "@/components/admin/password-field";
import { useActionState, useEffect, useState, useTransition } from "react";
import { Pencil, Plus, ShieldCheck, X } from "lucide-react";
import { createStaff, setUserActive, updateStaff } from "@/app/admin/ops-actions";
import { ROLE_LABEL } from "@/lib/permissions";
import { cn, formatDate } from "@/lib/utils";
import { useToast } from "../toast";
import { Field } from "./form-bits";

type Staff = { id: string; name: string; email: string; role: string; isActive: boolean; lastLoginAt: string | null; createdAt: string; manageable: boolean };

const ROLE_STYLE: Record<string, string> = { SUPERADMIN: "bg-ink text-paper", ADMIN: "bg-[#E1E7F0] text-[#2F4A73]", EMPLOYEE: "bg-sand text-ink" };

export function TeamManager({ staff, roles, meId }: { staff: Staff[]; roles: string[]; meId: string }) {
  const [mode, setMode] = useState<Staff | "new" | null>(null);
  const [cState, create, creating] = useActionState(createStaff, null);
  const [uState, update, updating] = useActionState(updateStaff, null);
  const [busy, start] = useTransition();
  const { toast } = useToast();
  const editing = mode && mode !== "new" ? mode : null;

  useEffect(() => {
    const s = mode === "new" ? cState : uState;
    if (s?.ok) {
      toast(s.message ?? "Saved");
      setMode(null);
    }
  }, [cState, uState]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="rounded-lg border border-line bg-white">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <p className="text-sm font-medium">{staff.filter((s) => s.isActive).length} active members</p>
          {roles.length > 0 && <button onClick={() => setMode("new")} className="btn-dark h-9 px-4"><Plus size={15} /> Add member</button>}
        </div>
        <ul className="divide-y divide-line">
          {staff.map((u) => (
            <li key={u.id} className={cn("flex flex-wrap items-center gap-4 px-5 py-4", !u.isActive && "opacity-55")}>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sand text-xs font-medium">{u.name.split(" ").map((s) => s[0]).join("").slice(0, 2)}</div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{u.name} {u.id === meId && <span className="font-normal text-muted">(you)</span>}</p>
                <p className="truncate text-xs text-muted">{u.email}, {u.lastLoginAt ? `last seen ${formatDate(u.lastLoginAt)}` : "never signed in"}</p>
              </div>
              <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-medium", ROLE_STYLE[u.role])}>{u.role === "SUPERADMIN" && <ShieldCheck size={11} className="-mt-0.5 mr-1 inline" />}{ROLE_LABEL[u.role]}</span>
              {!u.isActive && <span className="text-[11px] text-wine">Deactivated</span>}
              {u.manageable && (
                <div className="flex items-center gap-1">
                  <button onClick={() => setMode(u)} className="p-2 text-muted hover:text-ink" title="Edit"><Pencil size={15} /></button>
                  <button
                    disabled={busy}
                    onClick={async () => (u.isActive ? (await askConfirm(`Deactivate ${u.name}? They'll be signed out immediately.`, "Deactivate")) : true) && start(async () => {
                      const r = await setUserActive(u.id, !u.isActive);
                      toast(r?.error ?? (u.isActive ? `${u.name} deactivated` : `${u.name} reactivated`), { tone: r?.error ? "error" : "success" });
                    })}
                    className="px-2 py-1 text-xs text-muted hover:text-ink"
                  >
                    {u.isActive ? "Deactivate" : "Reactivate"}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      {mode ? (
        <form key={editing?.id ?? "new"} action={mode === "new" ? create : update} data-keep={!!(mode === "new" ? cState : uState)?.error} className="h-fit rounded-lg border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-sm font-medium">{editing ? `Edit ${editing.name}` : "Add a team member"}</h2>
            <button type="button" onClick={() => setMode(null)} aria-label="Close"><X size={16} /></button>
          </div>
          <div className="space-y-4 p-5">
            {editing && <input type="hidden" name="id" value={editing.id} />}
            <Field label="Name"><input name="name" required defaultValue={editing?.name} maxLength={80} className="field" /></Field>
            {!editing && <Field label="Email"><input name="email" type="email" required className="field" /></Field>}
            <Field label="Role">
              <select name="role" defaultValue={editing?.role ?? roles[roles.length - 1]} className="field">
                {roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
              </select>
            </Field>
            <Field label={editing ? "Reset password (optional)" : "Temporary password"} hint="12+ characters with upper, lower, number and symbol. Share it privately.">
              <PasswordField name="password" required={!editing} autoComplete="new-password" />
            </Field>
            {(mode === "new" ? cState : uState)?.error && <p className="text-sm text-wine">{(mode === "new" ? cState : uState)?.error}</p>}
            <button disabled={creating || updating} className="btn-dark h-10 w-full">{creating || updating ? "Saving…" : editing ? "Save" : "Add member"}</button>
            {editing && <p className="text-[11px] text-muted">Changing the role or password signs them out everywhere.</p>}
          </div>
        </form>
      ) : (
        <div className="h-fit space-y-3 border border-dashed border-line p-6 text-sm">
          <p className="font-medium">What each role can do</p>
          <p className="text-muted"><strong className="text-ink">Employee</strong> — orders, products, coupons, homepage, reviews and support.</p>
          <p className="text-muted"><strong className="text-ink">Admin</strong> — everything above plus deleting products & orders, categories, customers, team (employees), settings and the audit log.</p>
          <p className="text-muted"><strong className="text-ink">Super admin</strong> — everything, including the ledger, partner equity, profit figures and managing admins.</p>
        </div>
      )}
    </div>
  );
}

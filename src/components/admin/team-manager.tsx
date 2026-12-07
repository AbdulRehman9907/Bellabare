"use client";

import { askConfirm } from "@/components/admin/confirm";
import { PasswordField } from "@/components/admin/password-field";
import { useActionState, useEffect, useState, useTransition } from "react";
import { Pencil, Plus, ShieldCheck, X } from "lucide-react";
import { cancelInvite, createStaff, freezeOwner, setUserActive, updateStaff } from "@/app/admin/ops-actions";
import { ROLE_LABEL } from "@/lib/permissions";
import { cn, formatDate } from "@/lib/utils";
import { useToast } from "../toast";
import { Field } from "./form-bits";

type Staff = { id: string; name: string; email: string; role: string; isActive: boolean; lastLoginAt: string | null; createdAt: string; manageable: boolean; invited: boolean; frozen: boolean; canCancel: boolean; canFreeze: boolean };

const ROLE_STYLE: Record<string, string> = { SUPERADMIN: "bg-ink text-paper", ADMIN: "bg-[#E1E7F0] text-[#2F4A73]", EMPLOYEE: "bg-sand text-ink" };

export function TeamManager({ staff, roles, meId, partners }: { staff: Staff[]; roles: string[]; meId: string; partners: { id: string; name: string }[] }) {
  const [mode, setMode] = useState<Staff | "new" | null>(null);
  const [role, setRole] = useState("");
  const [cState, create, creating] = useActionState(createStaff, null);
  const [uState, update, updating] = useActionState(updateStaff, null);
  const [busy, start] = useTransition();
  const { toast } = useToast();
  const editing = mode && mode !== "new" ? mode : null;
  // Owners are only invited, never made by editing someone
  const roleChoices = editing ? roles.filter((r) => r !== "SUPERADMIN") : roles;
  const pickedRole = role || editing?.role || roleChoices[roleChoices.length - 1];
  const inviting = !editing && pickedRole === "SUPERADMIN";
  const run = (fn: () => Promise<{ error?: string; message?: string } | null | undefined>) => start(async () => {
    const r = await fn();
    toast(r?.error ?? r?.message ?? "Done", { tone: r?.error ? "error" : "success" });
  });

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
          {roles.length > 0 && <button onClick={() => { setRole(""); setMode("new"); }} className="btn-dark h-9 px-4"><Plus size={15} /> Add member</button>}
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
              {u.invited && <span className="text-[11px] text-muted">Invite sent</span>}
              {u.frozen && <span className="text-[11px] font-medium text-wine">Frozen</span>}
              {u.canCancel && (
                <button disabled={busy} onClick={async () => (await askConfirm(`Cancel the invite for ${u.name}? The link in their email will stop working.`, "Cancel invite")) && run(() => cancelInvite(u.id))} className="px-2 py-1 text-xs text-muted hover:text-ink">
                  Cancel invite
                </button>
              )}
              {u.canFreeze && (
                <button
                  disabled={busy}
                  onClick={async () => (await askConfirm(`Freeze ${u.name}'s account? Use this only if you think someone else got into it. They'll be signed out everywhere and can't sign in until they reset their password from their own email. Both of you will get an email.`, "Freeze account")) && run(() => freezeOwner(u.id))}
                  className="px-2 py-1 text-xs text-wine hover:underline"
                >
                  Emergency freeze
                </button>
              )}
              {u.manageable && (
                <div className="flex items-center gap-1">
                  <button onClick={() => { setRole(""); setMode(u); }} className="p-2 text-muted hover:text-ink" title="Edit"><Pencil size={15} /></button>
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
              <select name="role" value={pickedRole} onChange={(e) => setRole(e.target.value)} className="field">
                {roleChoices.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
              </select>
            </Field>
            {inviting ? (
              <>
                <div className="space-y-1.5 border border-wine/30 bg-[#F7EDEC] p-3 text-xs leading-relaxed text-ink">
                  <p className="font-medium">This makes them an owner, equal to you.</p>
                  <p>They&apos;ll get an email with a link to choose their own password. Until they use it, you can cancel the invite. After that, nobody (you included) can edit, restrict or remove their account. If you ever think someone else got into it, you can freeze it in an emergency.</p>
                </div>
                {partners.length > 0 && (
                  <Field label="Link to a partner (optional)" hint="Shows which partner this login belongs to.">
                    <select name="partnerId" defaultValue="" className="field">
                      <option value="">Not a partner</option>
                      {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </Field>
                )}
              </>
            ) : (
              <Field label={editing ? "Reset password (optional)" : "Temporary password"} hint="12+ characters with upper, lower, number and symbol. Share it privately.">
                <PasswordField name="password" required={!editing} autoComplete="new-password" />
              </Field>
            )}
            {(mode === "new" ? cState : uState)?.error && <p className="text-sm text-wine">{(mode === "new" ? cState : uState)?.error}</p>}
            <button disabled={creating || updating} className="btn-dark h-10 w-full">{creating || updating ? "Saving…" : editing ? "Save" : inviting ? "Send invite" : "Add member"}</button>
            {editing && <p className="text-[11px] text-muted">Changing the role or password signs them out everywhere.</p>}
          </div>
        </form>
      ) : (
        <div className="h-fit space-y-3 border border-dashed border-line p-6 text-sm">
          <p className="font-medium">What each role can do</p>
          <p className="text-muted"><strong className="text-ink">Employee</strong> — orders, products, coupons, homepage, reviews and support.</p>
          <p className="text-muted"><strong className="text-ink">Admin</strong> — everything above plus deleting products & orders, categories, customers, team (employees), settings and the audit log.</p>
          <p className="text-muted"><strong className="text-ink">Super admin</strong> — everything, including the ledger, partner equity, profit figures and managing admins. Only added by email invite, and after they accept, nobody else can change their account.</p>
        </div>
      )}
    </div>
  );
}

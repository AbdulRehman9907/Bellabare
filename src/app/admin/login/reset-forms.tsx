"use client";

import { useActionState } from "react";
import { forgotAdminPassword, resetAdminPassword } from "../actions";
import { PasswordField } from "@/components/admin/password-field";
import { Notice } from "@/components/admin/form-bits";

export function AdminForgotForm() {
  const [state, action, pending] = useActionState(forgotAdminPassword, null);
  return (
    <form action={action} data-keep={!!state?.error} className="mt-8 space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-xs font-medium">Email</span>
        <input name="email" type="email" required autoComplete="username" className="field" />
      </label>
      <Notice state={state} />
      <button disabled={pending} className="btn-dark w-full">{pending ? "Sending…" : "Send reset link"}</button>
    </form>
  );
}

export function AdminResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetAdminPassword, null);
  return (
    <form action={action} data-keep={!!state?.error} className="mt-8 space-y-4">
      <input type="hidden" name="token" value={token} />
      <label className="block">
        <span className="mb-1.5 block text-xs font-medium">New password</span>
        <PasswordField name="password" required maxLength={128} autoComplete="new-password" />
      </label>
      <Notice state={state} />
      <button disabled={pending} className="btn-dark w-full">{pending ? "Saving…" : "Set new password"}</button>
    </form>
  );
}

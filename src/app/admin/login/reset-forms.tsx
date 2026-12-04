"use client";

import { useActionState, useTransition, useState } from "react";
import { forgotAdminPassword, resendCode, resetAdminPassword, verifyAdminCode } from "../actions";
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

export function AdminCodeForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(verifyAdminCode, null);
  const [sent, setSent] = useState<{ ok?: boolean; error?: string; message?: string } | null>(null);
  const [sending, startSend] = useTransition();
  return (
    <form action={action} onSubmit={() => setSent(null)} data-keep={!!state?.error} className="mt-8 space-y-4">
      <input type="hidden" name="next" value={next} />
      <label className="block">
        <span className="mb-1.5 block text-xs font-medium">Sign-in code</span>
        <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus className="field text-center text-lg tracking-[0.4em]" />
      </label>
      <Notice state={sent ?? state} />
      <button disabled={pending} className="btn-dark w-full">{pending ? "Checking…" : "Sign in"}</button>
      <button type="button" disabled={sending} onClick={() => startSend(async () => setSent(await resendCode()))} className="text-sm link-underline">
        {sending ? "Sending…" : "Send a new code"}
      </button>
    </form>
  );
}

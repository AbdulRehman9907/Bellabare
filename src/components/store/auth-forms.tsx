"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import {
  changeCustomerPassword, forgotPassword, login, register, resendOtp, resetPassword, updateProfile, verifyOtp, type AuthState,
} from "@/app/(store)/account/actions";
import { cn } from "@/lib/utils";

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center justify-between text-xs font-medium">{label}{hint}</span>
      {children}
    </label>
  );
}

function PasswordInput({ name, autoComplete, showRules }: { name: string; autoComplete: string; showRules?: boolean }) {
  const [show, setShow] = useState(false);
  const [value, setValue] = useState("");
  const rules = [
    ["8+ characters", value.length >= 8],
    ["Upper & lowercase", /[A-Z]/.test(value) && /[a-z]/.test(value)],
    ["A number", /\d/.test(value)],
    ["A symbol", /[^A-Za-z0-9]/.test(value)],
  ] as const;
  return (
    <>
      <div className="relative">
        <input name={name} type={show ? "text" : "password"} required autoComplete={autoComplete} maxLength={128} value={value} onChange={(e) => setValue(e.target.value)} className="field pr-11" />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-muted hover:text-ink">
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      {showRules && (
        <ul className="mt-2 grid grid-cols-2 gap-1 text-[11px]">
          {rules.map(([label, ok]) => (
            <li key={label} className={cn("flex items-center gap-1.5", ok ? "text-olive" : "text-muted")}>
              <span className={cn("h-1.5 w-1.5 rounded-full", ok ? "bg-olive" : "bg-stone")} /> {label}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Msg({ state }: { state: AuthState }) {
  if (!state) return null;
  if (state.error) return <p role="alert" className="rounded-lg border border-wine/30 bg-wine/5 p-3 text-sm text-wine">{state.error}</p>;
  if (state.message) return <p role="status" className="border border-olive/30 bg-olive/10 p-3 text-sm text-olive">{state.message}</p>;
  return null;
}

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(login, null);
  return (
    <form action={action} data-keep={!!state?.error} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Msg state={state} />
      <Field label="Email"><input name="email" type="email" required autoComplete="email" className="field" /></Field>
      <Field label="Password" hint={<Link href="/account/forgot" className="font-normal text-muted link-underline">Forgot?</Link>}>
        <PasswordInput name="password" autoComplete="current-password" />
      </Field>
      <button disabled={pending} className="btn-dark w-full">{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

export function RegisterForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(register, null);
  return (
    <form action={action} data-keep={!!state?.error} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Msg state={state} />
      <Field label="Full name"><input name="name" required maxLength={80} autoComplete="name" className="field" /></Field>
      <Field label="Email"><input name="email" type="email" required autoComplete="email" className="field" /></Field>
      <Field label="Mobile number (optional)"><input name="phone" inputMode="tel" autoComplete="tel" placeholder="03XXXXXXXXX" className="field" /></Field>
      <Field label="Password"><PasswordInput name="password" autoComplete="new-password" showRules /></Field>
      <button disabled={pending} className="btn-dark w-full">{pending ? "Sending code…" : "Create account"}</button>
      <p className="text-center text-[11px] text-muted">We&apos;ll email you a 6-digit code to verify your address.</p>
    </form>
  );
}

export function VerifyForm({ email, next, recent }: { email: string; next: string; recent: boolean }) {
  const [state, action, pending] = useActionState(verifyOtp, null);
  const [rState, resend, resending] = useActionState(resendOtp, null);
  return (
    <div className="space-y-4">
      {recent && !state && !rState && <Msg state={{ message: "A code was sent less than a minute ago — check your inbox." }} />}
      <form action={action} className="space-y-4">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        <Msg state={state} />
        <Field label="Verification code">
          <input name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} placeholder="••••••" className="field h-14 text-center font-mono text-2xl tracking-[0.5em]" autoFocus />
        </Field>
        <button disabled={pending} className="btn-dark w-full">{pending ? "Verifying…" : "Verify & continue"}</button>
      </form>
      <form action={resend} className="text-center">
        <input type="hidden" name="email" value={email} />
        <Msg state={rState} />
        <button disabled={resending} className="mt-2 text-sm text-muted link-underline">{resending ? "Sending…" : "Didn't get it? Send a new code"}</button>
      </form>
    </div>
  );
}

export function ForgotForm() {
  const [state, action, pending] = useActionState(forgotPassword, null);
  return (
    <form action={action} data-keep={!!state?.error} className="space-y-4">
      <Msg state={state} />
      <Field label="Email"><input name="email" type="email" required autoComplete="email" className="field" /></Field>
      <button disabled={pending} className="btn-dark w-full">{pending ? "Sending…" : "Send reset link"}</button>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPassword, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <Msg state={state} />
      <Field label="New password"><PasswordInput name="password" autoComplete="new-password" showRules /></Field>
      <button disabled={pending} className="btn-dark w-full">{pending ? "Saving…" : "Set new password"}</button>
    </form>
  );
}

export function ProfileForm({ user }: { user: { name: string; email: string; phone: string; address: string; city: string; postalCode: string } }) {
  const [state, action, pending] = useActionState(updateProfile, null);
  return (
    <form action={action} data-keep={!!state?.error} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><Msg state={state} /></div>
      <Field label="Full name"><input name="name" required maxLength={80} defaultValue={user.name} className="field" /></Field>
      <Field label="Email"><input value={user.email} readOnly className="field bg-sand/40 text-muted" /></Field>
      <Field label="Mobile number"><input name="phone" inputMode="tel" defaultValue={user.phone} placeholder="03XXXXXXXXX" className="field" /></Field>
      <Field label="City"><input name="city" maxLength={60} defaultValue={user.city} className="field" /></Field>
      <div className="sm:col-span-2"><Field label="Default address"><input name="address" maxLength={300} defaultValue={user.address} className="field" /></Field></div>
      <Field label="Postal code"><input name="postalCode" maxLength={12} defaultValue={user.postalCode} className="field" /></Field>
      <div className="flex items-end"><button disabled={pending} className="btn-dark w-full">{pending ? "Saving…" : "Save details"}</button></div>
    </form>
  );
}

export function CustomerPasswordForm() {
  const [state, action, pending] = useActionState(changeCustomerPassword, null);
  return (
    <form action={action} className="space-y-4">
      <Msg state={state} />
      <Field label="Current password"><PasswordInput name="current" autoComplete="current-password" /></Field>
      <Field label="New password"><PasswordInput name="next" autoComplete="new-password" showRules /></Field>
      <button disabled={pending} className="btn-light w-full">{pending ? "Updating…" : "Update password"}</button>
    </form>
  );
}

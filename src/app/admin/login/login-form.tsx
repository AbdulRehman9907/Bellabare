"use client";

import { PasswordField } from "@/components/admin/password-field";
import { useActionState, useState } from "react";
import Link from "next/link";
import { login } from "../actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(login, null);
  const [email, setEmail] = useState(""); // kept after a failed sign-in
  return (
    <form action={action} className="mt-8 space-y-4">
      <input type="hidden" name="next" value={next} />
      <label className="block">
        <span className="mb-1.5 block text-xs font-medium">Email</span>
        <input name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" className="field" />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-xs font-medium">Password</span>
        <PasswordField name="password" required autoComplete="current-password" />
      </label>
      {state?.error && <p className="text-sm text-wine">{state.error}</p>}
      <button disabled={pending} className="btn-dark w-full">{pending ? "Signing in…" : "Sign in"}</button>
      <Link href="/admin/login/forgot" className="inline-block text-sm link-underline">Forgot password?</Link>
    </form>
  );
}

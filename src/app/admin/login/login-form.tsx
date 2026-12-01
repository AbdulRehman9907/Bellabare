"use client";

import { useActionState } from "react";
import { login } from "../actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="mt-8 space-y-4">
      <input type="hidden" name="next" value={next} />
      <label className="block">
        <span className="mb-1.5 block text-xs font-medium">Email</span>
        <input name="email" type="email" required autoComplete="username" className="field" />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-xs font-medium">Password</span>
        <input name="password" type="password" required autoComplete="current-password" className="field" />
      </label>
      {state?.error && <p className="text-sm text-wine">{state.error}</p>}
      <button disabled={pending} className="btn-dark w-full">{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

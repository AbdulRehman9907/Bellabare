"use client";

import { useActionState } from "react";
import { unsubscribe } from "@/app/(store)/actions";

export function UnsubscribeForm(link: { t: string; id: string; k: string }) {
  const [state, action, pending] = useActionState(unsubscribe, null);
  if (state?.ok) return <p role="status" className="mt-6 text-sm text-olive">{state.message}</p>;
  return (
    <form action={action} className="mt-6">
      {Object.entries(link).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <button disabled={pending} className="btn-dark">{pending ? "Saving…" : "Stop these emails"}</button>
      {state && <p role="alert" className="mt-3 text-sm text-wine">{state.message}</p>}
    </form>
  );
}

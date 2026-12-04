"use client";

import { useActionState } from "react";
import { subscribe } from "@/app/(store)/actions";
import { Trap } from "./trap";

export function NewsletterForm({ button }: { button: string }) {
  const [state, action, pending] = useActionState(subscribe, null);
  return (
    <form action={action} data-keep={state?.ok === false}>
      <Trap />
      <div className="flex border-b border-current">
        <input name="email" type="email" required placeholder="Email address" className="h-11 flex-1 bg-transparent text-base outline-none md:text-sm placeholder:text-current/50" />
        <button disabled={pending} className="px-2 text-sm font-medium hover:opacity-60">{pending ? "…" : button}</button>
      </div>
      {state && <p className={`mt-2 text-xs ${state.ok ? "opacity-80" : "text-[#ff9fb2]"}`}>{state.message}</p>}
    </form>
  );
}

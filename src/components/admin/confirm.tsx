"use client";

import { useEffect, useRef, useState } from "react";

type Ask = { message: string; action: string; resolve: (ok: boolean) => void };
let show: ((ask: Ask) => void) | null = null;

/** Asks before a risky step, in the store's own style. Resolves to true only when the person agrees. */
export function askConfirm(message: string, action = "Delete") {
  return new Promise<boolean>((resolve) => (show ? show({ message, action, resolve }) : resolve(window.confirm(message))));
}

/** Rendered once in the admin layout. */
export function ConfirmHost() {
  const ref = useRef<HTMLDialogElement>(null);
  const current = useRef<Ask | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);

  useEffect(() => {
    show = (next) => {
      current.current?.resolve(false);
      current.current = next;
      setAsk(next);
      if (!ref.current?.open) ref.current?.showModal();
    };
    return () => {
      show = null;
      current.current?.resolve(false);
      current.current = null;
    };
  }, []);

  const finish = (ok: boolean) => {
    current.current?.resolve(ok);
    current.current = null;
    ref.current?.close();
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-text"
      onClose={() => finish(false)}
      onClick={(e) => e.target === e.currentTarget && finish(false)}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg border border-line bg-white p-0 text-ink backdrop:bg-ink/50"
    >
      <div className="p-6">
        <p id="confirm-text" className="text-[15px] leading-relaxed">{ask?.message}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" autoFocus onClick={() => finish(false)} className="btn-light h-10">Go back</button>
          <button type="button" onClick={() => finish(true)} className="btn-wine h-10">{ask?.action}</button>
        </div>
      </div>
    </dialog>
  );
}

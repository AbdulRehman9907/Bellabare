"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { Check, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

type Toast = { id: number; message: string; tone: "success" | "error" | "info"; action?: { label: string; href: string } };
type Ctx = { toast: (message: string, opts?: { tone?: Toast["tone"]; action?: Toast["action"] }) => void };

const ToastCtx = createContext<Ctx>({ toast: () => {} });

/** Non-blocking notifications (replaces alert()), like Aura's ToastContext. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toast = useCallback<Ctx["toast"]>((message, opts) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, message, tone: opts?.tone ?? "success", action: opts?.action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  return (
    <ToastCtx.Provider value={{ toast }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:px-6">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              "pointer-events-auto flex w-full max-w-sm items-center gap-3 border bg-ink px-4 py-3 text-sm text-paper shadow-[0_8px_30px_rgba(0,0,0,0.12)] animate-[toast-in_.25s_ease-out]",
              t.tone === "error" ? "border-wine bg-wine" : "border-ink"
            )}
          >
            {t.tone === "error" ? <X size={16} /> : t.tone === "info" ? <Info size={16} /> : <Check size={16} />}
            <span className="flex-1">{t.message}</span>
            {t.action && (
              <a href={t.action.href} className="shrink-0 text-xs font-medium underline underline-offset-4">
                {t.action.label}
              </a>
            )}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

"use client";

import { useEffect, useState } from "react";

export function Countdown({ endsAt, className = "" }: { endsAt: string; className?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const end = new Date(endsAt).getTime();
  if (!endsAt || isNaN(end)) return null;
  const left = Math.max(0, end - (now ?? end));
  const parts = [Math.floor(left / 3600000), Math.floor((left % 3600000) / 60000), Math.floor((left % 60000) / 1000)];
  return (
    <div className={`flex gap-2 ${className}`} aria-label="Time left">
      {parts.map((v, i) => (
        <div key={i} className="min-w-16 border-l border-line pl-3 first:border-l-0 first:pl-0">
          <p className="font-serif text-3xl leading-none tabular-nums">{now === null ? "--" : String(v).padStart(2, "0")}</p>
          <p className="mt-1 text-xs text-muted">{["hours", "minutes", "seconds"][i]}</p>
        </div>
      ))}
    </div>
  );
}

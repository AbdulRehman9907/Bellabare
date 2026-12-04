"use client";

import { askConfirm } from "@/components/admin/confirm";
import Link from "next/link";
import { useState, useTransition } from "react";
import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import { adjustStock, deleteProduct, toggleProduct } from "@/app/admin/actions";
import { cn } from "@/lib/utils";
import { useToast } from "../toast";

export function ToggleSwitch({ id, field, on }: { id: string; field: "active" | "featured"; on: boolean }) {
  const [pending, start] = useTransition();
  const [value, setValue] = useState(on);
  return (
    <button
      role="switch"
      aria-checked={value}
      disabled={pending}
      onClick={() => {
        setValue((v) => !v);
        start(() => toggleProduct(id, field));
      }}
      className={cn("relative h-5 w-9 rounded-full transition-colors", value ? "bg-ink" : "bg-stone")}
    >
      <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all", value ? "left-[18px]" : "left-0.5")} />
    </button>
  );
}

export function StockInput({ id, stock, low }: { id: string; stock: number; low: number }) {
  const [value, setValue] = useState(String(stock));
  const [pending, start] = useTransition();
  const { toast } = useToast();
  const n = Number(value);
  return (
    <input
      type="number"
      min={0}
      value={value}
      disabled={pending}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => {
        if (Number(value) === stock || value === "") return;
        start(async () => {
          const res = await adjustStock(id, Number(value));
          if (!res?.error) return;
          toast(res.error, { tone: "error" });
          setValue(String(stock));
        });
      }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      className={cn(
        "h-9 w-20 rounded-md border bg-white px-2 text-base tabular-nums md:h-8 md:text-sm outline-none focus:border-ink",
        n === 0 ? "border-wine/40 text-wine" : n <= low ? "border-[#E0C88F] text-[#7A5A16]" : "border-line"
      )}
    />
  );
}

export function ProductRowActions({ id, slug, name, canDelete, labels = false }: { id: string; slug: string; name: string; canDelete: boolean; labels?: boolean }) {
  const [pending, start] = useTransition();
  const remove = async () => {
    if (await askConfirm(`Delete “${name}”? Past orders keep their line items.`)) start(() => deleteProduct(id));
  };
  // Phones get bigger buttons with words, since there is no hover to explain the icons
  if (labels) {
    return (
      <div className="flex flex-wrap gap-2">
        <Link href={`/admin/products/${id}`} className="btn-light h-9 px-4 text-xs"><Pencil size={13} /> Edit</Link>
        <Link href={`/product/${slug}`} target="_blank" className="btn-light h-9 px-4 text-xs"><ExternalLink size={13} /> View</Link>
        {canDelete && <button type="button" disabled={pending} onClick={remove} className="btn-light h-9 px-4 text-xs text-wine"><Trash2 size={13} /> {pending ? "Deleting…" : "Delete"}</button>}
      </div>
    );
  }
  return (
    <div className="flex items-center justify-end gap-1">
      <Link href={`/product/${slug}`} target="_blank" title="View in store" className="p-2 text-muted hover:text-ink">
        <ExternalLink size={15} />
      </Link>
      <Link href={`/admin/products/${id}`} title="Edit" className="p-2 text-muted hover:text-ink">
        <Pencil size={15} />
      </Link>
      {canDelete && <button
        title="Delete"
        disabled={pending}
        onClick={remove}
        className="p-2 text-muted hover:text-wine"
      >
        <Trash2 size={15} />
      </button>}
    </div>
  );
}

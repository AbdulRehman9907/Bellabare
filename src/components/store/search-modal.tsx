"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Search, X } from "lucide-react";
import { searchProducts, type SearchHit } from "@/app/(store)/search-actions";
import { useStoreInfo } from "./store-context";
import { thumbUrl } from "@/lib/utils";


export function SearchModal({ open, onClose, categories, hint, ideas }: { open: boolean; onClose: () => void; categories: { name: string; slug: string }[]; hint: string; ideas: string }) {
  const suggestions = ideas.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 8);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [pending, start] = useTransition();
  const router = useRouter();
  const { price } = useStoreInfo();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => inputRef.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setHits([]);
      return;
    }
    const t = setTimeout(() => start(async () => setHits(await searchProducts(term))), 220);
    return () => clearTimeout(t);
  }, [q]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Search">
      <div className="absolute inset-0 bg-ink/40 animate-[fade-in_.2s_ease-out]" onClick={onClose} />
      <div className="relative mx-auto mt-0 max-w-2xl bg-paper animate-[drop-in_.25s_ease-out] md:mt-20">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) {
              router.push(`/shop?q=${encodeURIComponent(q.trim())}`);
              onClose();
            }
          }}
          className="flex items-center gap-3 border-b border-line px-5"
        >
          <Search size={18} strokeWidth={1.5} className="text-muted" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={hint}
            className="h-16 flex-1 bg-transparent text-lg outline-none placeholder:text-muted"
          />
          {pending && <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-ink" />}
          <button type="button" onClick={onClose} aria-label="Close search" className="p-1"><X size={20} strokeWidth={1.5} /></button>
        </form>

        <div className="max-h-[70vh] overflow-y-auto p-5">
          {q.trim().length < 2 ? (
            <div className="grid gap-8 sm:grid-cols-2">
              {suggestions.length > 0 && <div>
                <p className="label mb-3 text-muted">Popular</p>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((s) => (
                    <button key={s} onClick={() => setQ(s)} className="rounded-full border border-line bg-white px-3.5 py-1.5 text-sm hover:border-ink">{s}</button>
                  ))}
                </div>
              </div>}
              <div>
                <p className="label mb-3 text-muted">Categories</p>
                <ul className="grid grid-cols-2 gap-y-2 text-sm">
                  {categories.map((c) => (
                    <li key={c.slug}><Link href={`/shop?category=${c.slug}`} onClick={onClose} className="hover:text-wine">{c.name}</Link></li>
                  ))}
                </ul>
              </div>
            </div>
          ) : hits.length === 0 && !pending ? (
            <p className="py-8 text-center text-sm text-muted">No products match “{q}”.</p>
          ) : (
            <>
              <ul className="divide-y divide-line">
                {hits.map((h) => (
                  <li key={h.id}>
                    <Link href={`/product/${h.slug}`} onClick={onClose} className="flex items-center gap-4 py-3 hover:bg-white">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={thumbUrl(h.image)} alt="" className="h-16 w-12 bg-sand object-cover" />
                      <div className="flex-1">
                        <p className="text-sm font-medium">{h.name}</p>
                        <p className="text-xs text-muted">{h.category}</p>
                      </div>
                      <p className="text-sm">{price(h.price)}</p>
                    </Link>
                  </li>
                ))}
              </ul>
              {hits.length > 0 && (
                <Link href={`/shop?q=${encodeURIComponent(q.trim())}`} onClick={onClose} className="mt-4 flex items-center justify-center gap-2 border-t border-line pt-4 text-sm underline-offset-4 hover:underline">
                  See all results for “{q.trim()}”
                </Link>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Heart, X } from "lucide-react";
import { cn, thumbUrl } from "@/lib/utils";
import { useStoreInfo } from "./store-context";
import { useToast } from "../toast";

export type WishItem = { productId: string; slug: string; name: string; image: string; price: number };

type Ctx = {
  items: WishItem[];
  has: (id: string) => boolean;
  toggle: (item: WishItem) => void;
  remove: (id: string) => void;
  open: boolean;
  setOpen: (v: boolean) => void;
  ready: boolean;
};

const WishCtx = createContext<Ctx | null>(null);
const KEY = "bellabare-wishlist";

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<WishItem[]>([]);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setItems(JSON.parse(raw));
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(items.slice(0, 60)));
    } catch {}
  }, [items, ready]);

  const has = useCallback((id: string) => items.some((i) => i.productId === id), [items]);
  const toggle = useCallback(
    (item: WishItem) => {
      setItems((prev) => {
        const exists = prev.some((i) => i.productId === item.productId);
        toast(exists ? "Removed from wishlist" : "Saved to wishlist", { tone: exists ? "info" : "success" });
        return exists ? prev.filter((i) => i.productId !== item.productId) : [item, ...prev];
      });
    },
    [toast]
  );
  const remove = useCallback((id: string) => setItems((p) => p.filter((i) => i.productId !== id)), []);

  const value = useMemo(() => ({ items, has, toggle, remove, open, setOpen, ready }), [items, has, toggle, remove, open, ready]);
  return <WishCtx.Provider value={value}>{children}</WishCtx.Provider>;
}

export function useWishlist() {
  const ctx = useContext(WishCtx);
  if (!ctx) throw new Error("useWishlist must be used inside WishlistProvider");
  return ctx;
}

export function WishButton({ item, className }: { item: WishItem; className?: string }) {
  const { has, toggle, ready } = useWishlist();
  const on = ready && has(item.productId);
  return (
    <button
      type="button"
      aria-label={on ? "Remove from wishlist" : "Save to wishlist"}
      aria-pressed={on}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(item);
      }}
      className={cn("flex items-center justify-center transition-colors", className)}
    >
      <Heart size={17} strokeWidth={1.6} className={cn(on ? "fill-wine text-wine" : "text-ink")} />
    </button>
  );
}

export function WishlistDrawer() {
  const { items, open, setOpen, remove } = useWishlist();
  const { price } = useStoreInfo();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-ink/40 animate-[fade-in_.2s_ease-out]" onClick={() => setOpen(false)} />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-paper animate-[slide-in_.25s_ease-out]">
        <div className="flex h-16 items-center justify-between border-b border-line px-6">
          <p className="font-serif text-2xl">Wishlist <span className="text-base text-muted">({items.length})</span></p>
          <button onClick={() => setOpen(false)} aria-label="Close wishlist"><X size={22} strokeWidth={1.5} /></button>
        </div>
        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <Heart size={28} strokeWidth={1.2} className="text-muted" />
            <p className="font-serif text-3xl">Nothing saved yet</p>
            <p className="text-sm text-muted">Tap the heart on any product to keep it here for later.</p>
          </div>
        ) : (
          <ul className="flex-1 divide-y divide-line overflow-y-auto px-6">
            {items.map((i) => (
              <li key={i.productId} className="flex items-center gap-4 py-4">
                <Link href={`/product/${i.slug}`} onClick={() => setOpen(false)} className="w-16 shrink-0 bg-sand">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumbUrl(i.image)} alt="" className="aspect-[4/5] w-full object-cover" />
                </Link>
                <div className="flex-1">
                  <Link href={`/product/${i.slug}`} onClick={() => setOpen(false)} className="text-sm font-medium">{i.name}</Link>
                  <p className="mt-0.5 text-sm text-muted">{price(i.price)}</p>
                </div>
                <button onClick={() => remove(i.productId)} aria-label="Remove" className="p-1 text-muted hover:text-ink"><X size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

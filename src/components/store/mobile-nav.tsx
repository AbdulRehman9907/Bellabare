"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, Home, Search, ShoppingBag, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCart } from "./cart";
import { useWishlist } from "./wishlist";

/** App-style bottom bar on phones, like Aura's MobileBottomNav. */
export function MobileNav({ onSearch }: { onSearch: () => void }) {
  const pathname = usePathname();
  const { count, setOpen, ready } = useCart();
  const wish = useWishlist();
  const item = "flex flex-1 flex-col items-center gap-1 py-2 text-[10px]";
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(60px+env(safe-area-inset-bottom))] border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] md:hidden">
      <Link href="/" className={cn(item, pathname === "/" ? "text-ink" : "text-muted")}><Home size={19} strokeWidth={1.6} />Home</Link>
      <button onClick={onSearch} className={cn(item, "text-muted")}><Search size={19} strokeWidth={1.6} />Search</button>
      <button onClick={() => wish.setOpen(true)} className={cn(item, "relative text-muted")}>
        <Heart size={19} strokeWidth={1.6} />
        Saved
        {wish.ready && wish.items.length > 0 && <span className="absolute right-[calc(50%-18px)] top-1 h-2 w-2 rounded-full bg-wine" />}
      </button>
      <button onClick={() => setOpen(true)} className={cn(item, "relative text-muted")}>
        <ShoppingBag size={19} strokeWidth={1.6} />
        Bag
        {ready && count > 0 && <span className="absolute right-[calc(50%-20px)] top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-wine px-1 text-[9px] text-paper">{count}</span>}
      </button>
      <Link href="/account" className={cn(item, pathname.startsWith("/account") ? "text-ink" : "text-muted")}><User size={19} strokeWidth={1.6} />Account</Link>
    </nav>
  );
}

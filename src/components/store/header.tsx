"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Heart, Menu, Search, ShoppingBag, User, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCart } from "./cart";
import { useWishlist } from "./wishlist";
import { SearchModal } from "./search-modal";
import { MobileNav } from "./mobile-nav";
import { useToast } from "../toast";
import { Logo } from "@/components/logo";

type NavCategory = { name: string; slug: string; showInMenu?: boolean };
type Promo = { show: boolean; text: string; code: string };
export type MenuText = { shopAll: string; sale: string; account: string; track: string; help: string; searchHint: string; searchIdeas: string };

export function Header({ categories, promo, userName, menuText }: { categories: NavCategory[]; promo: Promo; userName: string | null; menuText: MenuText }) {
  const { count, setOpen, ready } = useCart();
  const wish = useWishlist();
  const { toast } = useToast();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const closeSearch = useCallback(() => setSearch(false), []);

  useEffect(() => {
    setMenu(false);
    setSearch(false);
  }, [pathname]);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [menu]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const primary = categories.filter((c) => c.showInMenu !== false);

  return (
    <>
      {promo.show && promo.text && (
        <div className="flex items-center justify-center gap-3 bg-ink px-4 py-2 text-center text-[12px] leading-snug text-paper/90 sm:text-[13px]">
          <span>{promo.text}</span>
          {promo.code && (
            <button
              onClick={() => {
                navigator.clipboard?.writeText(promo.code).then(() => toast(`Code ${promo.code} copied`)).catch(() => {});
              }}
              className="hidden rounded-full border border-paper/30 px-2.5 py-0.5 font-medium hover:border-paper sm:inline"
              title="Copy code"
            >
              {promo.code}
            </button>
          )}
        </div>
      )}
      <header className={cn("sticky top-0 z-40 border-b bg-paper transition-colors", scrolled ? "border-line" : "border-transparent")}>
        <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-6 px-4 md:px-8">
          <button className="-ml-2.5 p-2.5 xl:hidden" onClick={() => setMenu(true)} aria-label="Open menu">
            <Menu size={22} strokeWidth={1.5} />
          </button>

          <Link href="/" aria-label="Bellabare home"><Logo className="h-6" /></Link>

          <nav className="ml-4 hidden items-center gap-6 whitespace-nowrap xl:flex">
            <Link href="/shop" className={cn("relative py-5 text-sm hover:text-ink/60", pathname === "/shop" && "after:absolute after:inset-x-0 after:bottom-3 after:h-px after:bg-ink")}>{menuText.shopAll}</Link>
            {primary.map((c) => (
              <Link key={c.slug} href={`/shop?category=${c.slug}`} className="text-sm hover:text-ink/60">{c.name}</Link>
            ))}
            {menuText.sale && <Link href="/shop?sale=1" className="text-sm text-wine">{menuText.sale}</Link>}
          </nav>

          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <button onClick={() => setSearch(true)} aria-label="Search" className="hidden items-center gap-2 whitespace-nowrap rounded-full border border-line bg-white px-4 py-1.5 text-sm text-muted hover:border-ink lg:flex">
              <Search size={15} strokeWidth={1.6} /> Search <kbd className="ml-4 text-[10px] text-muted">Ctrl K</kbd>
            </button>
            <button onClick={() => setSearch(true)} aria-label="Search" className="p-2 lg:hidden"><Search size={20} strokeWidth={1.5} /></button>
            <Link href="/account" aria-label={userName ? `Account: ${userName}` : "Sign in"} className="hidden items-center gap-2 p-2 text-sm md:flex">
              <User size={20} strokeWidth={1.5} />
              {userName && <span className="max-w-24 truncate">{userName.split(" ")[0]}</span>}
            </Link>
            <button onClick={() => wish.setOpen(true)} aria-label="Wishlist" className="relative hidden p-2 md:block">
              <Heart size={20} strokeWidth={1.5} />
              {wish.ready && wish.items.length > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-wine" />}
            </button>
            <button onClick={() => setOpen(true)} aria-label="Open bag" className="relative p-2">
              <ShoppingBag size={20} strokeWidth={1.5} />
              {ready && count > 0 && (
                <span className="absolute right-0 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-wine px-1 text-[10px] font-medium text-paper">{count}</span>
              )}
            </button>
          </div>
        </div>
      </header>

      <SearchModal open={search} onClose={closeSearch} categories={categories} hint={menuText.searchHint} ideas={menuText.searchIdeas} />
      <MobileNav onSearch={() => setSearch(true)} />

      {menu && (
        <div className="fixed inset-0 z-50 xl:hidden">
          <div className="absolute inset-0 bg-ink/40 animate-[fade-in_.2s_ease-out]" onClick={() => setMenu(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[86%] max-w-sm flex-col bg-paper animate-[slide-in-left_.25s_ease-out]">
            <div className="flex h-16 items-center justify-between border-b border-line px-5">
              <Logo className="h-6" />
              <button onClick={() => setMenu(false)} className="-mr-2 p-2" aria-label="Close menu"><X size={22} strokeWidth={1.5} /></button>
            </div>
            {/* Close on tap: categories share the /shop path, so a path change alone can't be relied on */}
            <nav onClick={(e) => (e.target as Element).closest("a") && setMenu(false)} className="flex flex-col overflow-y-auto px-5 py-4">
              <Link href="/shop" className="border-b border-line py-3.5 text-[15px]">{menuText.shopAll}</Link>
              {primary.map((c) => (
                <Link key={c.slug} href={`/shop?category=${c.slug}`} className="border-b border-line py-3.5 text-[15px]">{c.name}</Link>
              ))}
              {menuText.sale && <Link href="/shop?sale=1" className="border-b border-line py-3.5 text-[15px] text-wine">{menuText.sale}</Link>}
              <div className="mt-6 space-y-3 text-sm text-muted">
                <Link href="/account" className="block">{userName ? `My account (${userName.split(" ")[0]})` : menuText.account}</Link>
                {menuText.track && <Link href="/track" className="block">{menuText.track}</Link>}
                {menuText.help && <Link href="/support" className="block">{menuText.help}</Link>}
              </div>
            </nav>
          </div>
        </div>
      )}
    </>
  );
}

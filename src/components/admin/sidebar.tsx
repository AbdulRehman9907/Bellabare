"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BookOpen, ExternalLink, FileText, FolderTree, Handshake, LayoutGrid, LifeBuoy, LogOut, Menu, MessageSquareQuote, MoreHorizontal, Package,
  PanelsTopLeft, ScrollText, Settings, ShoppingCart, Tag, UserCog, Users, Wallet, X,
  PackagePlus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { can, ROLE_LABEL, type Permission } from "@/lib/permissions";
import { logout } from "@/app/admin/actions";
import { Logo } from "@/components/logo";

type Item = { href: string; label: string; icon: typeof LayoutGrid; perm: Permission; exact?: boolean; badge?: "orders" | "support" };

const SECTIONS: { title: string; items: Item[] }[] = [
  {
    title: "Overview",
    items: [{ href: "/admin", label: "Dashboard", icon: LayoutGrid, perm: "dashboard", exact: true }],
  },
  {
    title: "Sales",
    items: [
      { href: "/admin/orders", label: "Orders", icon: ShoppingCart, perm: "orders", badge: "orders" },
      { href: "/admin/customers", label: "Customers", icon: Users, perm: "customers" },
      { href: "/admin/support", label: "Support", icon: LifeBuoy, perm: "support", badge: "support" },
    ],
  },
  {
    title: "Catalogue",
    items: [
      { href: "/admin/products", label: "Products", icon: Package, perm: "products" },
      { href: "/admin/categories", label: "Categories", icon: FolderTree, perm: "categories" },
      { href: "/admin/reviews", label: "Reviews", icon: MessageSquareQuote, perm: "reviews" },
    ],
  },
  {
    title: "Marketing",
    items: [
      { href: "/admin/storefront", label: "Homepage", icon: PanelsTopLeft, perm: "storefront" },
      { href: "/admin/pages", label: "Pages", icon: FileText, perm: "storefront" },
      { href: "/admin/coupons", label: "Coupons", icon: Tag, perm: "coupons" },
    ],
  },
  {
    title: "Finance",
    items: [
      { href: "/admin/ledger", label: "Ledger", icon: Wallet, perm: "ledger" },
      { href: "/admin/purchases", label: "Purchases", icon: PackagePlus, perm: "ledger" },
      { href: "/admin/partners", label: "Partners", icon: Handshake, perm: "partners" },
    ],
  },
  {
    title: "Admin",
    items: [
      { href: "/admin/team", label: "Team", icon: UserCog, perm: "team" },
      { href: "/admin/audit", label: "Audit log", icon: ScrollText, perm: "audit" },
      { href: "/admin/settings", label: "Settings", icon: Settings, perm: "settings" },
    ],
  },
];

/** Phone tab bar: the four screens staff open most, plus "More" for the full menu. */
const TABS: Item[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutGrid, perm: "dashboard", exact: true },
  { href: "/admin/orders", label: "Orders", icon: ShoppingCart, perm: "orders", badge: "orders" },
  { href: "/admin/products", label: "Products", icon: Package, perm: "products" },
  { href: "/admin/support", label: "Support", icon: LifeBuoy, perm: "support", badge: "support" },
];

export function Sidebar({ name, email, role, counts }: { name: string; email: string; role: string; counts: { orders: number; support: number } }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const content = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center justify-between px-5">
        <Link href="/admin" className="flex items-center gap-2.5">
          <Logo className="h-5" />
          <span className="text-xs text-paper/50">Admin</span>
        </Link>
        <button className="lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X size={20} /></button>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-2 [scrollbar-color:rgb(246_244_243/0.2)_transparent] [scrollbar-width:thin]">
        {SECTIONS.map((sec) => {
          const items = sec.items.filter((i) => can(role, i.perm));
          if (!items.length) return null;
          return (
            <div key={sec.title} className="mb-3">
              <p className="mb-1 px-3 text-xs text-paper/60">{sec.title}</p>
              {items.map((item) => {
                const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
                const Icon = item.icon;
                const badge = item.badge ? counts[item.badge] : 0;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn("flex items-center gap-3 rounded-md px-3 py-1.5 text-sm transition-colors", active ? "bg-paper text-ink" : "text-paper/75 hover:bg-paper/10 hover:text-paper")}
                  >
                    <Icon size={16} strokeWidth={1.6} />
                    {item.label}
                    {badge > 0 && (
                      <span className="ml-auto rounded-full bg-wine px-1.5 text-[11px] font-medium tabular-nums text-paper">{badge}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>
      <div className="shrink-0 border-t border-paper/15 p-3">
        <Link href="/" target="_blank" className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-paper/75 hover:bg-paper/10 hover:text-paper">
          <ExternalLink size={16} strokeWidth={1.6} /> View store
        </Link>
        <Link href="/admin/help" className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-paper/75 hover:bg-paper/10 hover:text-paper">
          <BookOpen size={16} strokeWidth={1.6} /> Roles & permissions
        </Link>
        <div className="mt-2 flex items-center gap-3 px-3 py-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-paper/15 text-xs font-medium">
            {name.split(" ").map((s) => s[0]).join("").slice(0, 2)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{name}</p>
            <p className="truncate text-xs text-paper/50" title={email}>{ROLE_LABEL[role]}</p>
          </div>
          <form action={logout}><button title="Sign out" aria-label="Sign out" className="p-1 text-paper/50 hover:text-paper"><LogOut size={16} /></button></form>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="sticky top-0 z-30 flex h-14 items-center gap-2 bg-ink px-4 text-paper lg:hidden print:hidden">
        <Link href="/admin" className="flex items-center gap-2.5" aria-label="Admin dashboard">
          <Logo className="h-[18px]" />
          <span className="text-xs text-paper/50">Admin</span>
        </Link>
        <Link href="/" target="_blank" className="ml-auto flex items-center gap-1.5 rounded-full border border-paper/25 px-3 py-1.5 text-xs text-paper/80">
          <ExternalLink size={13} /> Store
        </Link>
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="-mr-1 p-1.5"><Menu size={20} /></button>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden" aria-label="Quick links">
        {TABS.filter((t) => can(role, t.perm)).map((t) => {
          const active = t.exact ? pathname === t.href : pathname.startsWith(t.href);
          const badge = t.badge ? counts[t.badge] : 0;
          const Icon = t.icon;
          return (
            <Link key={t.href} href={t.href} className={cn("relative flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px]", active ? "font-medium text-ink" : "text-muted")}>
              <Icon size={20} strokeWidth={active ? 2 : 1.6} />
              {t.label}
              {badge > 0 && <span className="absolute left-1/2 top-1.5 ml-2 rounded-full bg-wine px-1.5 text-[10px] font-medium leading-4 text-paper">{badge}</span>}
            </Link>
          );
        })}
        <button onClick={() => setOpen(true)} className="flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] text-muted">
          <MoreHorizontal size={20} strokeWidth={1.6} />
          More
        </button>
      </nav>
      <aside className="fixed inset-y-0 left-0 hidden w-60 bg-ink text-paper lg:block">{content}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[82%] max-w-72 bg-ink text-paper animate-[slide-in-left_.2s_ease-out]">{content}</aside>
        </div>
      )}
    </>
  );
}

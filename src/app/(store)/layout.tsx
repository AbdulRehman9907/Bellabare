import { db } from "@/lib/db";
import { getCustomer } from "@/lib/auth";
import { getSettings, getStorefront } from "@/lib/settings";
import { CartProvider } from "@/components/store/cart";
import { CartDrawer } from "@/components/store/cart-drawer";
import { Header } from "@/components/store/header";
import { Footer } from "@/components/store/footer";
import { StoreInfoProvider } from "@/components/store/store-context";
import { WishlistDrawer, WishlistProvider } from "@/components/store/wishlist";
import { ToastProvider } from "@/components/toast";

export const dynamic = "force-dynamic";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [categories, settings, storefront, user] = await Promise.all([
    db.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { name: true, slug: true, showInMenu: true } }),
    getSettings(),
    getStorefront(),
    getCustomer(),
  ]);

  return (
    <StoreInfoProvider value={{ currency: settings.currency, shippingFee: settings.shippingFee, freeShippingOver: settings.freeShippingOver }}>
      <ToastProvider>
        <CartProvider>
          <WishlistProvider>
            <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">
              Skip to content
            </a>
            <Header categories={categories} promo={storefront.promoBar} userName={user?.name ?? null} />
            <main id="main" className="pb-16 md:pb-0">{children}</main>
            <Footer categories={categories} settings={settings} />
            <CartDrawer />
            <WishlistDrawer />
          </WishlistProvider>
        </CartProvider>
      </ToastProvider>
    </StoreInfoProvider>
  );
}

import { Suspense } from "react";
import { getCustomer } from "@/lib/auth";
import { cachedCategories, cachedSettings, cachedStorefront } from "@/lib/store-data";
import { NavProgress } from "@/components/store/nav-progress";
import { CartProvider } from "@/components/store/cart";
import { CartDrawer } from "@/components/store/cart-drawer";
import { Header } from "@/components/store/header";
import { Footer } from "@/components/store/footer";
import { StoreInfoProvider } from "@/components/store/store-context";
import { WishlistDrawer, WishlistProvider } from "@/components/store/wishlist";
import { ToastProvider } from "@/components/toast";

export const dynamic = "force-dynamic";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [allCategories, settings, storefront, user] = await Promise.all([
    cachedCategories(),
    cachedSettings(),
    cachedStorefront(),
    getCustomer(),
  ]);
  const categories = allCategories.map(({ name, slug, showInMenu }) => ({ name, slug, showInMenu }));

  return (
    <StoreInfoProvider value={{ currency: settings.currency, shippingFee: settings.shippingFee, freeShippingOver: settings.freeShippingOver }}>
      <ToastProvider>
        <CartProvider>
          <WishlistProvider>
            <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">
              Skip to content
            </a>
            <Suspense><NavProgress /></Suspense>
            <Header categories={categories} promo={storefront.promoBar} userName={user?.name ?? null} />
            <main id="main">{children}</main>
            <Footer categories={categories} settings={settings} />
            <CartDrawer />
            <WishlistDrawer />
          </WishlistProvider>
        </CartProvider>
      </ToastProvider>
    </StoreInfoProvider>
  );
}

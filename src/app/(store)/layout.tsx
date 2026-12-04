import { Suspense } from "react";
import { getCustomer } from "@/lib/auth";
import { cachedCategories, cachedSettings, cachedStorefront } from "@/lib/store-data";
import { linkFreeDelivery } from "@/lib/pricing";
import { formatPrice } from "@/lib/utils";
import { NavProgress } from "@/components/store/nav-progress";
import { CartProvider } from "@/components/store/cart";
import { CartDrawer } from "@/components/store/cart-drawer";
import { Header } from "@/components/store/header";
import { Footer } from "@/components/store/footer";
import { StoreInfoProvider } from "@/components/store/store-context";
import { WishlistDrawer, WishlistProvider } from "@/components/store/wishlist";
import { ToastProvider } from "@/components/toast";
import { WhatsAppButton } from "@/components/store/whatsapp-button";

export const dynamic = "force-dynamic";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [allCategories, settings, storefront, user] = await Promise.all([
    cachedCategories(),
    cachedSettings(),
    cachedStorefront(),
    getCustomer(),
  ]);
  const categories = allCategories.map(({ name, slug, showInMenu }) => ({ name, slug, showInMenu }));

  const promo = settings.freeShippingOver > 0
    ? { ...storefront.promoBar, text: linkFreeDelivery(storefront.promoBar.text, formatPrice(settings.freeShippingOver, settings.currency)) }
    : storefront.promoBar;

  return (
    <StoreInfoProvider value={{ currency: settings.currency, shippingFee: settings.shippingFee, freeShippingOver: settings.freeShippingOver }}>
      <ToastProvider>
        <CartProvider signedIn={!!user}>
          <WishlistProvider>
            <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">
              Skip to content
            </a>
            <Suspense><NavProgress /></Suspense>
            <Header categories={categories} promo={promo} userName={user?.name ?? null} menuText={{ shopAll: storefront.text.menuShopAll, sale: storefront.text.menuSale, account: storefront.text.menuAccount, track: storefront.text.menuTrack, help: storefront.text.menuHelp, searchHint: storefront.text.searchHint, searchIdeas: storefront.text.searchIdeas }} />
            <main id="main">{children}</main>
            <Footer categories={categories} settings={settings} text={storefront.text} />
            {storefront.whatsapp.show && <WhatsAppButton number={storefront.whatsapp.number} message={storefront.whatsapp.message} />}
            <CartDrawer />
            <WishlistDrawer />
          </WishlistProvider>
        </CartProvider>
      </ToastProvider>
    </StoreInfoProvider>
  );
}

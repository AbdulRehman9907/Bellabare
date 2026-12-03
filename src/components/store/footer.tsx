import Link from "next/link";
import { NewsletterForm } from "./newsletter-form";
import type { StoreSettings } from "@/lib/settings";
import { Logo } from "@/components/logo";

export function Footer({ categories, settings }: { categories: { name: string; slug: string }[]; settings: StoreSettings }) {
  return (
    <footer className="mt-12 bg-ink pb-[calc(60px+env(safe-area-inset-bottom))] text-paper md:pb-0">
      <div className="mx-auto grid max-w-[1400px] gap-12 px-4 py-16 md:grid-cols-12 md:px-8">
        <div className="md:col-span-4">
          <Logo className="h-11" />
          <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-paper/70">
            Intimates, sleepwear and everyday basics in soft, honest fabrics, sized for real bodies.
          </p>
          <div className="mt-8 max-w-sm">
            <p className="mb-3 text-sm font-medium">Get new arrivals and private sales by email</p>
            <NewsletterForm />
            <p className="mt-2 text-xs text-paper/65">One or two emails a month. Unsubscribe anytime.</p>
          </div>
        </div>
        <div className="md:col-span-3">
          <p className="mb-4 text-sm text-paper/65">Shop</p>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm md:grid-cols-1">
            {categories.map((c) => (
              <li key={c.slug}><Link href={`/shop?category=${c.slug}`} className="hover:text-paper/60">{c.name}</Link></li>
            ))}
          </ul>
        </div>
        <div className="md:col-span-2">
          <p className="mb-4 text-sm text-paper/65">Help</p>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/track" className="hover:text-paper">Track your order</Link></li>
            <li><Link href="/size-guide" className="hover:text-paper">Size guide</Link></li>
            <li><Link href="/policies/shipping" className="hover:text-paper">Delivery</Link></li>
            <li><Link href="/policies/returns" className="hover:text-paper">Returns & exchanges</Link></li>
            <li><Link href="/support" className="hover:text-paper">Contact us</Link></li>
          </ul>
        </div>
        <div className="md:col-span-3">
          <p className="mb-4 text-sm text-paper/65">Contact</p>
          <ul className="space-y-2.5 text-sm">
            <li><a href={`mailto:${settings.contactEmail}`} className="hover:text-paper">{settings.contactEmail}</a></li>
            <li><a href={`tel:${settings.contactPhone.replace(/\s/g, "")}`} className="hover:text-paper">{settings.contactPhone}</a></li>
            <li>{settings.businessAddress}</li>
            <li className="text-paper/65">Mon to Sat, 10am to 7pm</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-paper/15">
        <div className="mx-auto flex max-w-[1400px] flex-col justify-between gap-3 px-4 py-5 text-xs text-paper/65 md:flex-row md:px-8">
          <p>© {new Date().getFullYear()} {settings.storeName}. All rights reserved.</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/policies/privacy" className="hover:text-paper">Privacy</Link>
            <Link href="/policies/terms" className="hover:text-paper">Terms</Link>
            <span>Cash on delivery nationwide</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

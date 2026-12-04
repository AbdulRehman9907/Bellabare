import Link from "next/link";
import { NewsletterForm } from "./newsletter-form";
import type { StoreSettings } from "@/lib/settings";
import type { HomeText, TextKey } from "@/lib/home-text";
import { Logo } from "@/components/logo";
import { isLocalPath, isWebUrl } from "@/lib/utils";

type FooterLink = { label: string; href: string };

// Reads numbered link slots (help1/help1Href, ...) and keeps the ones with text and a safe address
function links(text: HomeText, prefix: string, count: number): FooterLink[] {
  return Array.from({ length: count }, (_, i) => ({
    label: text[`${prefix}${i + 1}` as TextKey],
    href: text[`${prefix}${i + 1}Href` as TextKey],
  })).filter((l) => l.label && (isLocalPath(l.href) || isWebUrl(l.href)));
}

function FooterAnchor({ link, className }: { link: FooterLink; className: string }) {
  return isLocalPath(link.href)
    ? <Link href={link.href} className={className}>{link.label}</Link>
    : <a href={link.href} target="_blank" rel="noopener noreferrer" className={className}>{link.label}</a>;
}

export function Footer({ categories, settings, text }: { categories: { name: string; slug: string }[]; settings: StoreSettings; text: HomeText }) {
  const help = links(text, "help", 6);
  const social = links(text, "social", 4);
  const legal = links(text, "legal", 3);
  const wide = social.length > 0;
  return (
    <footer className="mt-12 bg-ink pb-[calc(60px+env(safe-area-inset-bottom))] text-paper md:pb-0">
      <div className="mx-auto grid max-w-[1400px] gap-12 px-4 py-16 md:grid-cols-12 md:px-8">
        <div className={wide ? "md:col-span-12 lg:col-span-3" : "md:col-span-4"}>
          <Logo className="h-11" />
          {text.footerText && (
            <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-paper/70">
              {text.footerText}
            </p>
          )}
          <div className="mt-8 max-w-sm">
            <p className="mb-3 text-sm font-medium">{text.newsTitle}</p>
            <NewsletterForm button={text.newsButton} />
            {text.newsNote && <p className="mt-2 text-xs text-paper/65">{text.newsNote}</p>}
          </div>
        </div>
        <div className={wide ? "md:col-span-3 lg:col-span-2" : "md:col-span-3"}>
          <p className="mb-4 text-sm text-paper/65">{text.footerShopTitle}</p>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm md:grid-cols-1">
            {categories.map((c) => (
              <li key={c.slug}><Link href={`/shop?category=${c.slug}`} className="hover:text-paper/60">{c.name}</Link></li>
            ))}
          </ul>
        </div>
        {help.length > 0 && (
          <div className={wide ? "md:col-span-3 lg:col-span-2" : "md:col-span-2"}>
            <p className="mb-4 text-sm text-paper/65">{text.footerHelpTitle}</p>
            <ul className="space-y-2.5 text-sm">
              {help.map((l, i) => <li key={i}><FooterAnchor link={l} className="hover:text-paper/60" /></li>)}
            </ul>
          </div>
        )}
        <div className="md:col-span-3">
          <p className="mb-4 text-sm text-paper/65">{text.footerContactTitle}</p>
          <ul className="space-y-2.5 text-sm">
            <li><a href={`mailto:${settings.contactEmail}`} className="break-words hover:text-paper/60">{settings.contactEmail}</a></li>
            <li><a href={`tel:${settings.contactPhone.replace(/\s/g, "")}`} className="hover:text-paper/60">{settings.contactPhone}</a></li>
            <li>{settings.businessAddress}</li>
            {text.footerHours && <li className="text-paper/65">{text.footerHours}</li>}
          </ul>
        </div>
        {wide && (
          <div className="md:col-span-3 lg:col-span-2">
            <p className="mb-4 text-sm text-paper/65">{text.socialTitle}</p>
            <ul className="space-y-2.5 text-sm">
              {social.map((l, i) => <li key={i}><FooterAnchor link={l} className="hover:text-paper/60" /></li>)}
            </ul>
          </div>
        )}
      </div>
      <div className="border-t border-paper/15">
        <div className="mx-auto flex max-w-[1400px] flex-col justify-between gap-3 px-4 py-5 text-xs text-paper/65 md:flex-row md:px-8">
          <p>© {new Date().getFullYear()} {settings.storeName}.{text.footerCopyright ? ` ${text.footerCopyright}` : ""}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {legal.map((l, i) => <FooterAnchor key={i} link={l} className="hover:text-paper" />)}
            {text.footerNote && <span>{text.footerNote}</span>}
          </div>
        </div>
      </div>
    </footer>
  );
}

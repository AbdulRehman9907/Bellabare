import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { getCustomer } from "@/lib/auth";
import { fillIn, getPages } from "@/lib/pages";
import { isLocalPath } from "@/lib/utils";
import { SupportForm } from "@/components/store/support-form";

export const metadata = { title: "Help & contact", description: "Questions about sizing, delivery, exchanges or an order? Find answers or send Bellabare a message." };

// The words here are edited under Admin > Pages; contact details come from Settings
export default async function SupportPage() {
  const [s, user, pages] = await Promise.all([getSettings(), getCustomer(), getPages()]);
  const h = pages.help;
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-14 md:px-8">
      <h1 className="font-serif text-5xl md:text-6xl">{h.title}</h1>
      {h.intro && <p className="mt-4 max-w-xl whitespace-pre-line text-[15px] leading-relaxed text-muted">{fillIn(h.intro, s)}</p>}

      <div className="mt-12 grid gap-12 md:grid-cols-12">
        <div className="md:col-span-5">
          <ul className="space-y-4 text-sm">
            <li className="flex gap-3"><Mail size={18} strokeWidth={1.5} className="mt-0.5 text-wine" /><a href={`mailto:${s.contactEmail}`} className="link-underline">{s.contactEmail}</a></li>
            <li className="flex gap-3"><Phone size={18} strokeWidth={1.5} className="mt-0.5 text-wine" /><span><a href={`tel:${s.contactPhone.replace(/\s/g, "")}`}>{s.contactPhone}</a>{h.hours && `, ${h.hours}`}</span></li>
            <li className="flex gap-3"><MapPin size={18} strokeWidth={1.5} className="mt-0.5 text-wine" />{s.businessAddress}</li>
          </ul>
          {h.links.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2 text-sm">
              {h.links.map((l, i) =>
                isLocalPath(l.href)
                  ? <Link key={i} href={l.href} className="rounded-full border border-line bg-white px-3.5 py-2 hover:border-ink">{l.label}</Link>
                  : <a key={i} href={l.href} target="_blank" rel="noopener noreferrer" className="rounded-full border border-line bg-white px-3.5 py-2 hover:border-ink">{l.label}</a>
              )}
            </div>
          )}
          {h.faq.length > 0 && (
            <>
              <h2 className="mt-12 font-serif text-3xl">{h.faqTitle}</h2>
              <div className="mt-4 divide-y divide-line border-y border-line">
                {h.faq.map((f, i) => (
                  <details key={i} className="group py-4">
                    <summary className="flex cursor-pointer items-center justify-between gap-4 text-sm font-medium">{f.q}<span className="text-muted transition-transform group-open:rotate-45">+</span></summary>
                    {f.a && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted">{fillIn(f.a, s)}</p>}
                  </details>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="md:col-span-7">
          <SupportForm defaults={user ? { name: user.name, email: user.email, phone: user.phone } : null} topics={h.topics} />
        </div>
      </div>
    </div>
  );
}

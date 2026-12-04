import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { getCustomer } from "@/lib/auth";
import { SupportForm } from "@/components/store/support-form";

export const metadata = { title: "Help & contact", description: "Questions about sizing, delivery, exchanges or an order? Find answers or send Bellabare a message." };

const FAQ = [
  ["How discreet is the packaging?", "Every order ships in a plain grey mailer. The label shows only your name and address — no brand name, no product names."],
  ["Can I exchange underwear?", "Bras, nightwear and loungewear can be exchanged if unworn with tags. For hygiene, briefs can only be exchanged with the hygiene seal intact."],
  ["How do I find my bra size?", "Use our size guide: measure under your bust and around the fullest part. Still unsure? Message us with both numbers and we'll help."],
  ["Do you deliver everywhere in Pakistan?", "Yes, nationwide with cash on delivery. Major cities usually receive orders in 2–3 working days."],
];

export default async function SupportPage() {
  const [s, user] = await Promise.all([getSettings(), getCustomer()]);
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-14 md:px-8">
      <p className="label text-muted">Help centre</p>
      <h1 className="mt-3 font-serif text-5xl md:text-6xl">How can we help?</h1>

      <div className="mt-12 grid gap-12 md:grid-cols-12">
        <div className="md:col-span-5">
          <ul className="space-y-4 text-sm">
            <li className="flex gap-3"><Mail size={18} strokeWidth={1.5} className="mt-0.5 text-wine" /><a href={`mailto:${s.contactEmail}`} className="link-underline">{s.contactEmail}</a></li>
            <li className="flex gap-3"><Phone size={18} strokeWidth={1.5} className="mt-0.5 text-wine" />{s.contactPhone}, Mon to Sat, 10am to 7pm</li>
            <li className="flex gap-3"><MapPin size={18} strokeWidth={1.5} className="mt-0.5 text-wine" />{s.businessAddress}</li>
          </ul>
          <div className="mt-6 flex flex-wrap gap-2 text-sm">
            <Link href="/track" className="rounded-full border border-line bg-white px-3.5 py-2 hover:border-ink">Track an order</Link>
            <Link href="/size-guide" className="rounded-full border border-line bg-white px-3.5 py-2 hover:border-ink">Size guide</Link>
            <Link href="/policies/returns" className="rounded-full border border-line bg-white px-3.5 py-2 hover:border-ink">Returns</Link>
          </div>
          <h2 className="mt-12 font-serif text-3xl">Common questions</h2>
          <div className="mt-4 divide-y divide-line border-y border-line">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-4">
                <summary className="flex cursor-pointer items-center justify-between gap-4 text-sm font-medium">{q}<span className="text-muted transition-transform group-open:rotate-45">+</span></summary>
                <p className="mt-3 text-sm leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </div>
        <div className="md:col-span-7">
          <SupportForm defaults={user ? { name: user.name, email: user.email, phone: user.phone } : null} />
        </div>
      </div>
    </div>
  );
}

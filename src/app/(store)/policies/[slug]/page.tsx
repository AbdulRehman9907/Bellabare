import Link from "next/link";
import { notFound } from "next/navigation";
import { getSettings, type StoreSettings } from "@/lib/settings";
import { formatPrice } from "@/lib/utils";

type Policy = { title: string; sections: [string, string][] };

function policies(s: StoreSettings): Record<string, Policy> {
  const fee = formatPrice(s.shippingFee, s.currency);
  const charges = !s.shippingFee ? "Delivery is free on every order." : `Delivery is ${fee} per order${s.freeShippingOver ? ` and free on orders over ${formatPrice(s.freeShippingOver, s.currency)}` : ""}.`;
  return {
    shipping: {
      title: "Delivery",
      sections: [
        ["Delivery times", `Orders are delivered in ${s.deliveryTime} across Pakistan. Remote areas may take a little longer.`],
        ["Delivery charges", charges],
        ["Discreet packaging", "Every order ships in plain outer packaging. The label shows only your name and address."],
        ["Cash on delivery", "Pay in cash when your parcel arrives. We call to confirm every order before dispatch."],
        ["Tracking", "You'll receive an email with tracking details when your order ships. You can also track it anytime on our tracking page."],
      ],
    },
    returns: {
      title: "Returns & exchanges",
      sections: [
        ["Exchange window", `Unworn items with tags attached can be exchanged within ${s.returnDays} days of delivery.`],
        ["Hygiene rule", "For hygiene reasons, briefs, thongs and bodies can only be exchanged if the hygiene seal is intact."],
        ["How to exchange", `Contact us at ${s.contactEmail} or ${s.contactPhone} with your order number. We'll arrange collection or share a return address.`],
        ["Faulty items", "If something arrives damaged or faulty, tell us within 48 hours and we'll replace it at no cost."],
        ["Refunds", "Where an exchange isn't possible, we refund to your bank account or mobile wallet within 7 working days of receiving the item."],
      ],
    },
    privacy: {
      title: "Privacy policy",
      sections: [
        ["What we collect", "Your name, contact details and delivery address when you order or create an account, plus your order history."],
        ["Why we use it", "Only to process and deliver orders, provide support, and — if you opt in — send you news about new arrivals."],
        ["Review requests and bag reminders", "After a delivery we may ask for a review. If you're signed in and leave something in your bag, we may remind you. We only store that your bag isn't empty, not what's in it. Every one of these emails has a link to stop them."],
        ["Visit statistics", "We count page visits with Vercel Web Analytics to see which products people look at. It uses no cookies and doesn't identify you, and your account, order and tracking pages are never counted."],
        ["What we never do", "We never sell your data. Product names never appear on delivery labels."],
        ["Security", "Passwords are hashed, sessions use secure HTTP-only cookies, and admin access is role-restricted and logged."],
        ["Your rights", `Email ${s.contactEmail} to access, correct or delete your personal data.`],
      ],
    },
    terms: {
      title: "Terms of service",
      sections: [
        ["Orders", "An order is confirmed once we verify it by phone. We may cancel orders we can't confirm or that appear fraudulent."],
        ["Pricing", "Prices are in Pakistani Rupees and include applicable taxes. If a price is shown in error, we'll contact you before dispatch."],
        ["Discount codes", "Codes have their own conditions (minimum order, expiry, one use per customer) and can't be exchanged for cash."],
        ["Accounts", "Keep your password private. We may suspend accounts that misuse the store or our staff."],
        ["Contact", `${s.storeName}, ${s.businessAddress}. ${s.contactEmail}.`],
      ],
    },
  };
}

/** Own names only: every object also has hidden ones such as "constructor". */
const find = (all: Record<string, Policy>, slug: string) => (Object.hasOwn(all, slug) ? all[slug] : undefined);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = find(policies(await getSettings()), slug);
  return p ? { title: p.title } : {};
}

export default async function PolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const all = policies(await getSettings());
  const p = find(all, slug);
  if (!p) notFound();
  return (
    <div className="mx-auto grid max-w-[1100px] gap-12 px-4 py-14 md:grid-cols-[200px_1fr] md:px-8">
      <nav className="flex gap-4 overflow-x-auto text-sm md:flex-col md:gap-2">
        {Object.entries(all).map(([k, v]) => (
          <Link key={k} href={`/policies/${k}`} className={k === slug ? "font-medium" : "text-muted hover:text-ink"}>{v.title}</Link>
        ))}
      </nav>
      <div>
        <h1 className="font-serif text-5xl md:text-6xl">{p.title}</h1>
        <div className="mt-10 divide-y divide-line border-y border-line">
          {p.sections.map(([t, d]) => (
            <div key={t} className="grid gap-2 py-6 md:grid-cols-[200px_1fr]">
              <p className="font-medium">{t}</p>
              <p className="text-[15px] leading-relaxed text-muted">{d}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

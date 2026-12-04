// The help page and the four policy pages, editable under Admin > Pages.
// Words in {curly brackets} are filled in from Settings, so a new phone number shows up everywhere.

import { db } from "./db";
import { formatPrice, isLocalPath, isWebUrl, parseJSON } from "./utils";
import type { StoreSettings } from "./settings";

export type QA = { q: string; a: string };
export type QuickLink = { label: string; href: string };
export type PolicySection = { title: string; text: string };
export type Policy = { title: string; sections: PolicySection[] };
export const POLICY_KEYS = ["shipping", "returns", "privacy", "terms"] as const;
export type PolicyKey = (typeof POLICY_KEYS)[number];

export type Pages = {
  help: { title: string; intro: string; hours: string; links: QuickLink[]; faqTitle: string; faq: QA[] };
  policies: Record<PolicyKey, Policy>;
};

export const LIMITS = { title: 80, intro: 300, hours: 80, q: 150, a: 1000, label: 30, href: 200, sectionTitle: 80, text: 1500, items: 15, links: 6 };

export const PLACEHOLDERS: [string, string][] = [
  ["{storeName}", "your store name"],
  ["{email}", "your contact email"],
  ["{phone}", "your phone number"],
  ["{address}", "your address"],
  ["{deliveryTime}", "your delivery time"],
  ["{deliveryCharges}", "your delivery charges sentence"],
  ["{returnDays}", "your exchange days"],
];

const sec = (title: string, text: string): PolicySection => ({ title, text });

export const DEFAULT_PAGES: Pages = {
  help: {
    title: "How can we help?",
    intro: "",
    hours: "Mon to Sat, 10am to 7pm",
    links: [
      { label: "Track an order", href: "/track" },
      { label: "Size guide", href: "/size-guide" },
      { label: "Returns", href: "/policies/returns" },
    ],
    faqTitle: "Common questions",
    faq: [
      { q: "How discreet is the packaging?", a: "Every order ships in a plain grey mailer. The label shows only your name and address, with no brand name and no product names." },
      { q: "Can I exchange underwear?", a: "Bras, nightwear and loungewear can be exchanged if unworn with tags. For hygiene, briefs can only be exchanged with the hygiene seal intact." },
      { q: "How do I find my bra size?", a: "Use our size guide: measure under your bust and around the fullest part. Still unsure? Message us with both numbers and we'll help." },
      { q: "Do you deliver everywhere in Pakistan?", a: "Yes, nationwide with cash on delivery. Major cities usually receive orders in 2–3 working days." },
    ],
  },
  policies: {
    shipping: {
      title: "Delivery",
      sections: [
        sec("Delivery times", "Orders are delivered in {deliveryTime} across Pakistan. Remote areas may take a little longer."),
        sec("Delivery charges", "{deliveryCharges}"),
        sec("Discreet packaging", "Every order ships in plain outer packaging. The label shows only your name and address."),
        sec("Cash on delivery", "Pay in cash when your parcel arrives. We call to confirm every order before dispatch."),
        sec("Tracking", "You'll receive an email with tracking details when your order ships. You can also track it anytime on our tracking page."),
      ],
    },
    returns: {
      title: "Returns & exchanges",
      sections: [
        sec("Exchange window", "Unworn items with tags attached can be exchanged within {returnDays} days of delivery."),
        sec("Hygiene rule", "For hygiene reasons, briefs, thongs and bodies can only be exchanged if the hygiene seal is intact."),
        sec("How to exchange", "Contact us at {email} or {phone} with your order number. We'll arrange collection or share a return address."),
        sec("Faulty items", "If something arrives damaged or faulty, tell us within 48 hours and we'll replace it at no cost."),
        sec("Refunds", "Where an exchange isn't possible, we refund to your bank account or mobile wallet within 7 working days of receiving the item."),
      ],
    },
    privacy: {
      title: "Privacy policy",
      sections: [
        sec("What we collect", "Your name, contact details and delivery address when you order or create an account, plus your order history."),
        sec("Why we use it", "Only to process and deliver orders, provide support, and, if you opt in, send you news about new arrivals."),
        sec("Review requests and bag reminders", "After a delivery we may ask for a review. If you're signed in and leave something in your bag, we may remind you. We only store that your bag isn't empty, not what's in it. Every one of these emails has a link to stop them."),
        sec("Visit statistics", "We count page visits with Vercel Web Analytics to see which products people look at. It uses no cookies and doesn't identify you, and your account, order and tracking pages are never counted."),
        sec("What we never do", "We never sell your data. Product names never appear on delivery labels."),
        sec("Security", "Passwords are hashed, sessions use secure HTTP-only cookies, and admin access is role-restricted and logged."),
        sec("Your rights", "Email {email} to access, correct or delete your personal data."),
      ],
    },
    terms: {
      title: "Terms of service",
      sections: [
        sec("Orders", "An order is confirmed once we verify it by phone. We may cancel orders we can't confirm or that appear fraudulent."),
        sec("Pricing", "Prices are in Pakistani Rupees and include applicable taxes. If a price is shown in error, we'll contact you before dispatch."),
        sec("Discount codes", "Codes have their own conditions (minimum order, expiry, one use per customer) and can't be exchanged for cash."),
        sec("Accounts", "Keep your password private. We may suspend accounts that misuse the store or our staff."),
        sec("Contact", "{storeName}, {address}. {email}."),
      ],
    },
  },
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "");
const list = <T>(v: unknown, max: number, each: (x: Record<string, unknown>) => T | null): T[] =>
  (Array.isArray(v) ? v : []).slice(0, max).map((x) => (x && typeof x === "object" ? each(x as Record<string, unknown>) : null)).filter((x): x is T => x !== null);

/** Turns anything saved (or sent from the admin form) into safe, size-limited page content. */
export function cleanPages(raw: unknown): Pages {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof Pages, Record<string, unknown>>>;
  const h = r.help ?? {};
  const d = DEFAULT_PAGES;
  const help: Pages["help"] = {
    title: str(h.title, LIMITS.title) || d.help.title,
    intro: str(h.intro, LIMITS.intro),
    hours: "hours" in h ? str(h.hours, LIMITS.hours) : d.help.hours,
    faqTitle: str(h.faqTitle, LIMITS.title) || d.help.faqTitle,
    links: "links" in h ? list(h.links, LIMITS.links, (x) => {
      const label = str(x.label, LIMITS.label);
      const href = str(x.href, LIMITS.href);
      return label && (isLocalPath(href) || isWebUrl(href)) ? { label, href } : null;
    }) : d.help.links,
    faq: "faq" in h ? list(h.faq, LIMITS.items, (x) => {
      const q = str(x.q, LIMITS.q);
      return q ? { q, a: str(x.a, LIMITS.a) } : null;
    }) : d.help.faq,
  };
  const saved = (r.policies ?? {}) as Record<string, Record<string, unknown> | undefined>;
  const policies = Object.fromEntries(POLICY_KEYS.map((k) => {
    const p = saved[k];
    if (!p || typeof p !== "object") return [k, d.policies[k]];
    return [k, {
      title: str(p.title, LIMITS.title) || d.policies[k].title,
      sections: list(p.sections, LIMITS.items, (x) => {
        const title = str(x.title, LIMITS.sectionTitle);
        const text = str(x.text, LIMITS.text);
        return title || text ? { title, text } : null;
      }),
    }];
  })) as Record<PolicyKey, Policy>;
  return { help, policies };
}

export async function getPages(): Promise<Pages> {
  const row = await db.setting.findUnique({ where: { key: "pages" } });
  return cleanPages(parseJSON(row?.value, {}));
}

/** Swaps {email} and friends for the real values from Settings. */
export function fillIn(text: string, s: StoreSettings): string {
  const charges = !s.shippingFee
    ? "Delivery is free on every order."
    : `Delivery is ${formatPrice(s.shippingFee, s.currency)} per order${s.freeShippingOver ? ` and free on orders over ${formatPrice(s.freeShippingOver, s.currency)}` : ""}.`;
  const values: Record<string, string> = {
    "{storeName}": s.storeName,
    "{email}": s.contactEmail,
    "{phone}": s.contactPhone,
    "{address}": s.businessAddress,
    "{deliveryTime}": s.deliveryTime,
    "{deliveryCharges}": charges,
    "{returnDays}": String(s.returnDays),
  };
  return text.replace(/\{[a-zA-Z]+\}/g, (m) => values[m] ?? m);
}

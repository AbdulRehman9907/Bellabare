// Every fixed line of text on the homepage and in the footer, editable under Admin > Homepage.
// Shared by the store, the admin form and the save action, so the three can't drift apart.

type Line = { label: string; text: string; max: number; long?: boolean; /** May be left empty to hide it */ optional?: boolean; /** A page on this site */ link?: boolean; /** May also be a full https:// web address */ web?: boolean };

const line = (label: string, text: string, max = 80, extra: Partial<Line> = {}): Line => ({ label, text, max, ...extra });

const sections = [
  {
    title: "Menu",
    desc: "The words in the top menu and the phone menu. Your categories are listed automatically: hide or reorder them under Categories.",
    lines: {
      menuShopAll: line("Shop everything link", "Shop all", 30),
      menuSale: line("Sale link", "Sale", 30, { optional: true }),
      menuAccount: line("Sign in link (phone menu)", "Sign in / Register", 40),
      menuTrack: line("Track order link (phone menu)", "Track an order", 40, { optional: true }),
      menuHelp: line("Help link (phone menu)", "Help & contact", 40, { optional: true }),
    },
  },
  {
    title: "Size section",
    desc: "The dark block where visitors pick a size.",
    lines: {
      sizeTitle: line("Heading", "Start with your size"),
      sizeText: line("Text", "Tap a size to see everything in stock that fits. Unsure?", 200, { long: true, optional: true }),
      sizeLink: line("Link text", "Measure in two minutes", 40, { optional: true }),
      sizeLinkHref: line("Link goes to", "/size-guide", 200, { link: true }),
      sizeBras: line("Bra sizes label", "Bras", 40),
      sizeLetters: line("Other sizes label", "Briefs, sleep and lounge", 40),
    },
  },
  {
    title: "Categories",
    desc: "The row of category pictures.",
    lines: {
      catTitle: line("Heading", "Shop by category"),
      catLink: line("Link text", "View everything", 40, { optional: true }),
      catLinkHref: line("Link goes to", "/shop", 200, { link: true }),
    },
  },
  {
    title: "Featured products",
    desc: "The heading and link above your featured products.",
    lines: {
      bestTitle: line("Heading", "The everyday edit"),
      bestLink: line("Link text", "Shop bestsellers", 40, { optional: true }),
      bestLinkHref: line("Link goes to", "/shop?sort=featured", 200, { link: true }),
    },
  },
  {
    title: "Story",
    desc: "The heading with three short points.",
    lines: {
      storyTitle: line("Heading", "The pieces nobody sees deserve the most care.", 120),
      story1Title: line("Point 1 title", "Fabric first", 60, { optional: true }),
      story1Text: line("Point 1 text", "Combed cottons, micro modal and stretch lace, chosen for how they feel after the fiftieth wash.", 240, { long: true, optional: true }),
      story2Title: line("Point 2 title", "Fit for real bodies", 60, { optional: true }),
      story2Text: line("Point 2 text", "Bras from 32B to 40D and briefs up to XXL, with a size guide that actually helps.", 240, { long: true, optional: true }),
      story3Title: line("Point 3 title", "Quietly delivered", 60, { optional: true }),
      story3Text: line("Point 3 text", "Plain, unbranded packaging on every order, with cash on delivery across the country.", 240, { long: true, optional: true }),
    },
  },
  {
    title: "Reviews and new products",
    desc: "Headings near the bottom of the page.",
    lines: {
      reviewTitle: line("Reviews heading", "From people who wear it"),
      newTitle: line("New products heading", "Just arrived"),
      newLink: line("Link text", "See what's new", 40, { optional: true }),
      newLinkHref: line("Link goes to", "/shop?sort=new", 200, { link: true }),
    },
  },
  {
    title: "Footer",
    desc: "The dark area at the bottom of every page. Your phone, email and address are in Settings.",
    lines: {
      footerText: line("About text", "Intimates, sleepwear and everyday basics in soft, honest fabrics, sized for real bodies.", 200, { long: true, optional: true }),
      newsTitle: line("Newsletter heading", "Get new arrivals and private sales by email", 100),
      newsButton: line("Newsletter button", "Subscribe", 30),
      newsNote: line("Newsletter small text", "One or two emails a month. Unsubscribe anytime.", 120, { optional: true }),
      footerShopTitle: line("Shop column heading", "Shop", 40),
      footerHelpTitle: line("Help column heading", "Help", 40),
      footerContactTitle: line("Contact column heading", "Contact", 40),
      footerHours: line("Opening hours", "Mon to Sat, 10am to 7pm", 60, { optional: true }),
      footerCopyright: line("Copyright text", "All rights reserved.", 80, { optional: true }),
      footerNote: line("Bottom note", "Cash on delivery nationwide", 60, { optional: true }),
    },
  },
  {
    title: "Footer help links",
    desc: "The links under the Help heading. Leave a link's text empty to hide it. The Shop column always lists your categories.",
    lines: {
      help1: line("Link 1 text", "Track your order", 40, { optional: true }),
      help1Href: line("Link 1 goes to", "/track", 200, { link: true, web: true }),
      help2: line("Link 2 text", "Size guide", 40, { optional: true }),
      help2Href: line("Link 2 goes to", "/size-guide", 200, { link: true, web: true }),
      help3: line("Link 3 text", "Delivery", 40, { optional: true }),
      help3Href: line("Link 3 goes to", "/policies/shipping", 200, { link: true, web: true }),
      help4: line("Link 4 text", "Returns & exchanges", 40, { optional: true }),
      help4Href: line("Link 4 goes to", "/policies/returns", 200, { link: true, web: true }),
      help5: line("Link 5 text", "Contact us", 40, { optional: true }),
      help5Href: line("Link 5 goes to", "/support", 200, { link: true, web: true }),
      help6: line("Link 6 text", "", 40, { optional: true }),
      help6Href: line("Link 6 goes to", "/shop", 200, { link: true, web: true }),
    },
  },
  {
    title: "Footer social links",
    desc: "An extra column for Instagram, Facebook, TikTok or WhatsApp. It only shows once at least one link has text.",
    lines: {
      socialTitle: line("Column heading", "Follow us", 40),
      social1: line("Link 1 text", "", 40, { optional: true }),
      social1Href: line("Link 1 goes to", "/", 200, { link: true, web: true }),
      social2: line("Link 2 text", "", 40, { optional: true }),
      social2Href: line("Link 2 goes to", "/", 200, { link: true, web: true }),
      social3: line("Link 3 text", "", 40, { optional: true }),
      social3Href: line("Link 3 goes to", "/", 200, { link: true, web: true }),
      social4: line("Link 4 text", "", 40, { optional: true }),
      social4Href: line("Link 4 goes to", "/", 200, { link: true, web: true }),
    },
  },
  {
    title: "Footer bottom links",
    desc: "The small links in the very bottom row. Leave a link's text empty to hide it.",
    lines: {
      legal1: line("Link 1 text", "Privacy", 40, { optional: true }),
      legal1Href: line("Link 1 goes to", "/policies/privacy", 200, { link: true, web: true }),
      legal2: line("Link 2 text", "Terms", 40, { optional: true }),
      legal2Href: line("Link 2 goes to", "/policies/terms", 200, { link: true, web: true }),
      legal3: line("Link 3 text", "", 40, { optional: true }),
      legal3Href: line("Link 3 goes to", "/shop", 200, { link: true, web: true }),
    },
  },
] satisfies { title: string; desc: string; lines: Record<string, Line> }[];

export const TEXT_SECTIONS = sections as unknown as { title: string; desc: string; lines: Record<string, Line> }[];

export const TEXT_LINES: [string, Line][] = TEXT_SECTIONS.flatMap((s) => Object.entries(s.lines));

type KeysOf<T> = T extends { lines: infer L } ? keyof L : never;
export type TextKey = KeysOf<(typeof sections)[number]>;
export type HomeText = Record<TextKey, string>;

/** Saved text over the defaults. Lines that can't be empty fall back to the default. */
export function homeText(saved: Partial<Record<string, string>> = {}): HomeText {
  return Object.fromEntries(
    TEXT_LINES.map(([key, l]) => {
      const v = saved[key];
      return [key, typeof v === "string" && (v || l.optional) ? v : l.text];
    })
  ) as HomeText;
}

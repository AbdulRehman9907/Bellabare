// Every fixed line of text on the homepage and in the footer, editable under Admin > Homepage.
// Shared by the store, the admin form and the save action, so the three can't drift apart.

type Line = { label: string; text: string; max: number; long?: boolean; /** May be left empty to hide it */ optional?: boolean; /** A page on this site */ link?: boolean };

const line = (label: string, text: string, max = 80, extra: Partial<Line> = {}): Line => ({ label, text, max, ...extra });

const sections = [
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
      footerHours: line("Opening hours", "Mon to Sat, 10am to 7pm", 60, { optional: true }),
      footerNote: line("Bottom note", "Cash on delivery nationwide", 60, { optional: true }),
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

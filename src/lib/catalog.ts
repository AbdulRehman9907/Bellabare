import type { Prisma } from "@prisma/client";
import { isDealLive, type Deal } from "./pricing";
import type { CardProduct } from "@/components/store/product-card";

/** A product shoppers can see and buy: switched on, in a category that is switched on. */
export const forSale = { active: true, category: { isActive: true } } satisfies Prisma.ProductWhereInput;

/** Only public fields ever reach the browser (no costPrice, SKU, etc.). */
export const cardSelect = {
  id: true, name: true, slug: true, price: true, compareAt: true, images: true, colors: true, sizes: true,
  description: true, stock: true, rating: true, numReviews: true, category: { select: { name: true } },
} satisfies Prisma.ProductSelect;

type CardRow = Prisma.ProductGetPayload<{ select: typeof cardSelect }>;

export function toCard(p: CardRow, deal?: Deal | null): CardProduct {
  const dealPrice = deal && isDealLive(deal) && deal.productId === p.id && deal.price < p.price ? deal.price : null;
  return { ...p, description: p.description.slice(0, 220), dealPrice };
}

const LETTER_SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL", "5XL"];

/** Every size used by these products, once each, in a sensible order: XS to XXL, then numbers (32B, 34, 36), then the rest A to Z. */
export function sizesIn(rows: { sizes: string }[]): string[] {
  const all = new Set(rows.flatMap((r) => r.sizes.split(",").map((s) => s.trim()).filter(Boolean)));
  const letters = LETTER_SIZES.filter((s) => all.has(s));
  const rest = [...all].filter((s) => !LETTER_SIZES.includes(s));
  const num = (s: string) => Number(/^\d+/.exec(s)?.[0]);
  const numbered = rest.filter((s) => /^\d/.test(s)).sort((a, b) => num(a) - num(b) || a.localeCompare(b));
  const other = rest.filter((s) => !/^\d/.test(s)).sort((a, b) => a.localeCompare(b));
  return [...letters, ...numbered, ...other];
}

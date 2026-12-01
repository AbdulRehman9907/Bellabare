import type { Prisma } from "@prisma/client";
import { isDealLive, type Deal } from "./pricing";
import type { CardProduct } from "@/components/store/product-card";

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

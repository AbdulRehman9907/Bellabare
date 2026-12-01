"use server";

import { db } from "@/lib/db";
import { getStorefront } from "@/lib/settings";
import { unitPrice } from "@/lib/pricing";
import { productImages } from "@/lib/utils";

export type SearchHit = { id: string; slug: string; name: string; category: string; price: number; image: string };

export async function searchProducts(q: string): Promise<SearchHit[]> {
  const term = String(q || "").trim().slice(0, 60);
  if (term.length < 2) return [];
  const [rows, sf] = await Promise.all([
    db.product.findMany({
      where: { active: true, OR: [{ name: { contains: term, mode: "insensitive" } }, { description: { contains: term, mode: "insensitive" } }, { category: { name: { contains: term, mode: "insensitive" } } }] },
      include: { category: { select: { name: true } } },
      take: 6,
      orderBy: [{ featured: "desc" }, { numReviews: "desc" }],
    }),
    getStorefront(),
  ]);
  return rows.map((p) => ({ id: p.id, slug: p.slug, name: p.name, category: p.category.name, price: unitPrice(p, sf.deal), image: productImages(p.images)[0] ?? "" }));
}

import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { forSale } from "@/lib/catalog";
import { siteUrl } from "@/lib/email";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const [products, categories] = await Promise.all([
    db.product.findMany({ where: forSale, select: { slug: true, updatedAt: true } }),
    db.category.findMany({ where: { isActive: true }, select: { slug: true } }),
  ]);
  return [
    ...["", "/shop", "/size-guide", "/support", "/policies/shipping", "/policies/returns", "/policies/privacy", "/policies/terms"].map((p) => ({ url: base + p })),
    ...categories.map((c) => ({ url: `${base}/shop?category=${c.slug}` })),
    ...products.map((p) => ({ url: `${base}/product/${p.slug}`, lastModified: p.updatedAt })),
  ];
}

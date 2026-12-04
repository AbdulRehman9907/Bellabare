import "server-only";
import type { Prisma } from "@prisma/client";
import { unstable_cache } from "next/cache";
import { db } from "./db";
import { cardSelect, forSale } from "./catalog";
import { getSettings, getStorefront } from "./settings";
import { STORE_TAG } from "./store-tag";

// Cached reads for public store pages. Cleared by revalidateTag(STORE_TAG) after admin changes, orders and reviews.
// Checkout and admin never use these: they read the database directly.
// Cached values pass through JSON, so dates come back as strings (formatDate accepts both).
const opts = { tags: [STORE_TAG], revalidate: 300 };

export const cachedSettings = unstable_cache(getSettings, ["store-v1", "settings"], opts);
export const cachedStorefront = unstable_cache(getStorefront, ["store-v2", "storefront"], opts);

export const cachedCategories = unstable_cache(
  () => db.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, include: { _count: { select: { products: { where: { active: true } } } } } }),
  ["store-v1", "categories"],
  opts
);

export const cachedHome = unstable_cache(
  async () => {
    const [featured, latest, reviews, sizeRows] = await Promise.all([
      db.product.findMany({ where: { ...forSale, featured: true }, select: { ...cardSelect, category: { select: { name: true, slug: true } } }, take: 8, orderBy: { updatedAt: "desc" } }),
      db.product.findMany({ where: forSale, select: cardSelect, take: 4, orderBy: { createdAt: "desc" } }),
      db.review.findMany({ where: { approved: true, rating: 5, product: forSale }, orderBy: { createdAt: "desc" }, take: 3, include: { product: { select: { name: true, slug: true } } } }),
      db.product.findMany({ where: { ...forSale, stock: { gt: 0 } }, select: { sizes: true } }),
    ]);
    return { featured, latest, reviews, sizeRows };
  },
  ["store-v1", "home"],
  opts
);

export const cachedCard = unstable_cache(
  (id: string) => db.product.findFirst({ where: { id, ...forSale }, select: cardSelect }),
  ["store-v1", "card"],
  opts
);

const listProducts = (where: Prisma.ProductWhereInput, orderBy: Prisma.ProductOrderByWithRelationInput[]) =>
  db.product.findMany({ where, orderBy, select: cardSelect });
const cachedList = unstable_cache(listProducts, ["store-v1", "list"], opts);

/** Free-text searches skip the cache: there is no limit to how many different ones there can be. */
export const shopProducts = (where: Prisma.ProductWhereInput, orderBy: Prisma.ProductOrderByWithRelationInput[], cache: boolean) =>
  (cache ? cachedList : listProducts)(where, orderBy);

/** Sizes of everything for sale, with its category, for the shop's size filter */
export const cachedSizeRows = unstable_cache(
  () => db.product.findMany({ where: forSale, select: { sizes: true, categoryId: true } }),
  ["store-v1", "size-rows"],
  opts
);

const cachedSlugs = unstable_cache(
  async () => (await db.product.findMany({ where: forSale, select: { slug: true } })).map((p) => p.slug),
  ["store-v1", "slugs"],
  opts
);

const loadProduct = unstable_cache(
  async (slug: string) => {
    const product = await db.product.findUnique({ where: { slug }, include: { category: true } });
    if (!product || !product.active || !product.category.isActive) return null;
    const [related, reviews, dist] = await Promise.all([
      db.product.findMany({ where: { ...forSale, categoryId: product.categoryId, id: { not: product.id } }, select: cardSelect, take: 4 }),
      db.review.findMany({ where: { productId: product.id, approved: true }, orderBy: { createdAt: "desc" }, take: 20 }),
      db.review.groupBy({ by: ["rating"], where: { productId: product.id, approved: true }, _count: true }),
    ]);
    return { product, related, reviews, dist };
  },
  ["store-v1", "product"],
  opts
);

/** Only looks up products that exist, so made-up addresses can't fill the cache. */
export const cachedProduct = async (slug: string) => ((await cachedSlugs()).includes(slug) ? loadProduct(slug) : null);

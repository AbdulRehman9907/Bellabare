import "server-only";
import { db } from "./db";

export async function recomputeRating(productId: string) {
  const agg = await db.review.aggregate({ where: { productId, approved: true }, _avg: { rating: true }, _count: true });
  await db.product.update({ where: { id: productId }, data: { rating: Math.round((agg._avg.rating ?? 0) * 10) / 10, numReviews: agg._count } });
}

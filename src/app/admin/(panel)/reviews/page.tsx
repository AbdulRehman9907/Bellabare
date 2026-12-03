import Link from "next/link";
import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { cn, formatDate } from "@/lib/utils";
import { Card, Empty, PageHeader } from "@/components/admin/ui";
import { Stars } from "@/components/store/stars";
import { ReviewActions } from "@/components/admin/review-actions";

export const metadata = { title: "Reviews" };

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  await requirePage("reviews");
  const { filter } = await searchParams;
  const where = filter === "hidden" ? { approved: false } : filter === "low" ? { rating: { lte: 3 } } : {};
  const [reviews, total, hidden, avg] = await Promise.all([
    db.review.findMany({ where, orderBy: { createdAt: "desc" }, take: 200, include: { product: { select: { name: true, slug: true } } } }),
    db.review.count(),
    db.review.count({ where: { approved: false } }),
    db.review.aggregate({ where: { approved: true }, _avg: { rating: true } }),
  ]);
  const tabs = [{ k: undefined, l: "All" }, { k: "low", l: "3★ and below" }, { k: "hidden", l: `Hidden (${hidden})` }];
  return (
    <>
      <PageHeader title="Reviews" description={`${total} reviews, average ${(avg._avg.rating ?? 0).toFixed(1)}★. New reviews stay hidden until you show them.`} />
      <Card className="overflow-hidden">
        <div className="flex gap-1 border-b border-line p-4">
          {tabs.map((t) => (
            <Link key={t.l} href={t.k ? `/admin/reviews?filter=${t.k}` : "/admin/reviews"} className={cn("px-3 py-1.5 text-[13px]", filter === t.k ? "bg-ink text-paper" : "text-muted hover:bg-sand")}>{t.l}</Link>
          ))}
        </div>
        {reviews.length === 0 ? <Empty title="No reviews here" /> : (
          <ul className="divide-y divide-line">
            {reviews.map((r) => (
              <li key={r.id} className={cn("flex gap-4 px-5 py-4", !r.approved && "bg-paper opacity-70")}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <Stars value={r.rating} />
                    <Link href={`/product/${r.product.slug}#reviews`} target="_blank" className="text-xs text-muted hover:text-ink">{r.product.name}</Link>
                    {r.verified && <span className="text-[11px] text-olive">Verified buyer</span>}
                    {!r.approved && <span className="text-[11px] text-wine">Hidden</span>}
                  </div>
                  {r.title && <p className="mt-2 text-sm font-medium">{r.title}</p>}
                  <p className="mt-1 text-sm text-ink/85">{r.comment}</p>
                  <p className="mt-2 text-xs text-muted">{r.name}, {formatDate(r.createdAt)}</p>
                </div>
                <ReviewActions id={r.id} approved={r.approved} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

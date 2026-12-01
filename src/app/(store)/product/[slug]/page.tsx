import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCustomer } from "@/lib/auth";
import { getSettings, getStorefront } from "@/lib/settings";
import { cardSelect, toCard } from "@/lib/catalog";
import { isDealLive, unitPrice } from "@/lib/pricing";
import { ProductCard } from "@/components/store/product-card";
import { ProductBuy } from "@/components/store/product-buy";
import { ProductGallery } from "@/components/store/product-gallery";
import { ReviewForm } from "@/components/store/review-form";
import { Stars } from "@/components/store/stars";
import { Countdown } from "@/components/store/deal-countdown";
import { formatDate, productColors, productImages, productSizes } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await db.product.findUnique({ where: { slug }, select: { name: true, description: true, images: true } });
  if (!p) return {};
  const img = productImages(p.images)[0];
  return { title: p.name, description: p.description.slice(0, 160), openGraph: img && (img.startsWith("/uploads") || img.startsWith("https://")) ? { images: [img] } : undefined };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await db.product.findUnique({ where: { slug }, include: { category: true } });
  if (!product || !product.active) notFound();

  const [settings, sf, related, reviews, user, dist] = await Promise.all([
    getSettings(),
    getStorefront(),
    db.product.findMany({ where: { categoryId: product.categoryId, active: true, id: { not: product.id } }, select: cardSelect, take: 4 }),
    db.review.findMany({ where: { productId: product.id, approved: true }, orderBy: { createdAt: "desc" }, take: 20 }),
    getCustomer(),
    db.review.groupBy({ by: ["rating"], where: { productId: product.id, approved: true }, _count: true }),
  ]);

  const images = productImages(product.images);
  const details = product.details.split("\n").filter(Boolean);
  const price = unitPrice(product, sf.deal);
  const isDeal = price < product.price;
  const was = isDeal ? product.price : product.compareAt && product.compareAt > product.price ? product.compareAt : null;
  const alreadyReviewed = user ? reviews.some((r) => r.userId === user.id) : false;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    sku: product.sku || undefined,
    offers: { "@type": "Offer", priceCurrency: "PKR", price, availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" },
    ...(product.numReviews > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: product.rating, reviewCount: product.numReviews } } : {}),
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 md:px-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <nav className="py-5 text-xs text-muted">
        <Link href="/" className="hover:text-ink">Home</Link> /{" "}
        <Link href={`/shop?category=${product.category.slug}`} className="hover:text-ink">{product.category.name}</Link> /{" "}
        <span className="text-ink">{product.name}</span>
      </nav>

      <div className="grid gap-10 md:grid-cols-12">
        <div className="md:col-span-7">
          <ProductGallery images={images.length ? images : ["/ph/tee"]} name={product.name} />
        </div>

        <div className="md:col-span-5">
          <div className="md:sticky md:top-24">
            <p className="label text-muted">{product.category.name}</p>
            <h1 className="mt-3 font-serif text-4xl leading-tight md:text-5xl">{product.name}</h1>
            {product.numReviews > 0 && (
              <a href="#reviews" className="mt-3 inline-flex items-center gap-2 text-xs text-muted hover:text-ink">
                <Stars value={product.rating} /> {product.rating.toFixed(1)} · {product.numReviews} review{product.numReviews === 1 ? "" : "s"}
              </a>
            )}

            {isDeal && isDealLive(sf.deal) && sf.deal.endsAt && (
              <div className="mt-5 flex items-center justify-between gap-4 bg-wine p-4 text-paper">
                <p className="label">{sf.deal.title || "Deal of the day"} ends in</p>
                <Countdown endsAt={sf.deal.endsAt} className="scale-75 origin-right" />
              </div>
            )}

            <ProductBuy
              product={{
                id: product.id,
                slug: product.slug,
                name: product.name,
                price,
                was,
                stock: product.stock,
                image: images[0] ?? "",
                sizes: productSizes(product.sizes),
                colors: productColors(product.colors),
              }}
              lowStock={settings.lowStockThreshold}
            />

            <p className="mt-8 text-[15px] leading-relaxed text-ink/85">{product.description}</p>

            <div className="mt-8 divide-y divide-line border-y border-line">
              {details.length > 0 && (
                <details open className="group py-4">
                  <summary className="flex cursor-pointer items-center justify-between text-sm font-medium">
                    Details & fabric <span className="text-muted transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-muted">{details.map((d) => <li key={d}>{d}</li>)}</ul>
                </details>
              )}
              <details className="group py-4">
                <summary className="flex cursor-pointer items-center justify-between text-sm font-medium">
                  Size & fit <span className="text-muted transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm text-muted">
                  True to size. Between sizes? Size up for briefs and loungewear. See our <Link href="/size-guide" className="link-underline text-ink">size guide</Link>.
                </p>
              </details>
              <details className="group py-4">
                <summary className="flex cursor-pointer items-center justify-between text-sm font-medium">
                  Delivery & exchange <span className="text-muted transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm text-muted">
                  Delivered in {settings.deliveryTime} in discreet packaging. Cash on delivery available. Unworn items with tags can be exchanged within {settings.returnDays} days;
                  briefs must have the hygiene seal intact. <Link href="/policies/returns" className="link-underline text-ink">Full policy</Link>
                </p>
              </details>
            </div>
            {product.sku && <p className="mt-4 text-xs text-muted">SKU {product.sku}</p>}
          </div>
        </div>
      </div>

      {/* Reviews */}
      <section id="reviews" className="mt-24 scroll-mt-24 border-t border-line pt-12">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-4">
            <h2 className="font-serif text-4xl">Reviews</h2>
            {product.numReviews > 0 ? (
              <>
                <p className="mt-4 flex items-center gap-3">
                  <span className="font-serif text-5xl">{product.rating.toFixed(1)}</span>
                  <span><Stars value={product.rating} size={16} /><span className="mt-1 block text-xs text-muted">{product.numReviews} review{product.numReviews === 1 ? "" : "s"}</span></span>
                </p>
                <ul className="mt-6 space-y-2">
                  {[5, 4, 3, 2, 1].map((n) => {
                    const count = dist.find((d) => d.rating === n)?._count ?? 0;
                    return (
                      <li key={n} className="flex items-center gap-3 text-xs">
                        <span className="w-3 text-muted">{n}</span>
                        <span className="h-1.5 flex-1 bg-stone"><span className="block h-full bg-ink" style={{ width: `${(count / product.numReviews) * 100}%` }} /></span>
                        <span className="w-5 text-right text-muted">{count}</span>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <p className="mt-4 text-sm text-muted">No reviews yet. Be the first to share how it fits.</p>
            )}
            <div className="mt-8">
              {alreadyReviewed ? (
                <p className="rounded-lg border border-line bg-white p-4 text-sm text-muted">Thanks — you&apos;ve already reviewed this product.</p>
              ) : (
                <ReviewForm productId={product.id} userName={user?.name ?? null} />
              )}
            </div>
          </div>
          <ul className="divide-y divide-line md:col-span-8">
            {reviews.map((r) => (
              <li key={r.id} className="py-6 first:pt-0">
                <div className="flex items-center justify-between gap-4">
                  <Stars value={r.rating} />
                  <span className="text-xs text-muted">{formatDate(r.createdAt)}</span>
                </div>
                {r.title && <p className="mt-3 font-medium">{r.title}</p>}
                <p className="mt-2 text-[15px] leading-relaxed text-ink/85">{r.comment}</p>
                <p className="mt-3 text-xs text-muted">{r.name}{r.verified && <span className="ml-2 text-olive">✓ Verified buyer</span>}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {related.length > 0 && (
        <section className="mt-24">
          <h2 className="font-serif text-4xl">You may also like</h2>
          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4">
            {related.map((p) => <ProductCard key={p.id} product={toCard(p, sf.deal)} currency={settings.currency} />)}
          </div>
        </section>
      )}
    </div>
  );
}

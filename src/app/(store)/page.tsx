import Link from "next/link";
import { db } from "@/lib/db";
import { getSettings, getStorefront } from "@/lib/settings";
import { cardSelect, toCard } from "@/lib/catalog";
import { isDealLive } from "@/lib/pricing";
import { ProductCard } from "@/components/store/product-card";
import { Countdown } from "@/components/store/deal-countdown";
import { Stars } from "@/components/store/stars";
import { formatPrice, productImages } from "@/lib/utils";

const LETTER_ORDER = ["XS", "S", "M", "L", "XL", "XXL"];

/** Every size currently on sale, bra sizes first (band, then cup), then letter sizes. */
function sizeRun(rows: { sizes: string }[]) {
  const all = new Set(rows.flatMap((r) => r.sizes.split(",").map((s) => s.trim()).filter(Boolean)));
  const bra = [...all].filter((s) => /^\d{2}[A-H]{1,2}$/.test(s)).sort((a, b) => a.slice(0, 2).localeCompare(b.slice(0, 2)) || a.slice(2).localeCompare(b.slice(2)));
  const letter = LETTER_ORDER.filter((s) => all.has(s));
  return { bra, letter };
}

export default async function HomePage() {
  const [settings, sf, categories, featured, latest, reviews, sizeRows] = await Promise.all([
    getSettings(),
    getStorefront(),
    db.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, include: { _count: { select: { products: { where: { active: true } } } } } }),
    db.product.findMany({ where: { active: true, featured: true }, select: { ...cardSelect, category: { select: { name: true, slug: true } } }, take: 8, orderBy: { updatedAt: "desc" } }),
    db.product.findMany({ where: { active: true }, select: cardSelect, take: 4, orderBy: { createdAt: "desc" } }),
    db.review.findMany({ where: { approved: true, rating: 5 }, orderBy: { createdAt: "desc" }, take: 3, include: { product: { select: { name: true, slug: true } } } }),
    db.product.findMany({ where: { active: true, stock: { gt: 0 } }, select: { sizes: true } }),
  ]);

  const heroProduct = featured.find((p) => p.category.slug === "sets") ?? featured[0];
  const second = featured.find((p) => p.category.slug === "nightwear" && p.id !== heroProduct?.id) ?? featured[1];
  const heroA = sf.hero.image || productImages(heroProduct?.images ?? "[]")[0];
  const heroB = productImages(second?.images ?? "[]")[0];
  const sizes = sizeRun(sizeRows);

  const dealLive = isDealLive(sf.deal);
  const dealProduct = dealLive ? await db.product.findFirst({ where: { id: sf.deal.productId, active: true }, select: cardSelect }) : null;
  const c = settings.currency;
  const headline = [sf.hero.title, sf.hero.highlight].filter(Boolean).join(" ");

  return (
    <>
      {/* Hero: headline spans the page, two photographs sit beneath it like a lookbook spread */}
      <section className="mx-auto max-w-[1400px] px-4 pt-10 md:px-8 md:pt-16">
        <div className="grid gap-8 md:grid-cols-12 md:items-end">
          <h1 className="font-serif text-[56px] font-normal leading-[0.92] sm:text-[80px] md:col-span-8 md:text-[120px] lg:text-[136px]">
            {headline} to you.
          </h1>
          <div className="md:col-span-4 md:pb-4">
            <p className="max-w-sm text-[16px] leading-relaxed text-muted">{sf.hero.desc}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={sf.hero.ctaHref || "/shop"} className="btn-dark">{sf.hero.ctaText}</Link>
              {sf.hero.secondaryText && <Link href={sf.hero.secondaryHref || "/shop"} className="btn-light">{sf.hero.secondaryText}</Link>}
            </div>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-12 gap-3 md:mt-14 md:gap-5">
          <figure className="col-span-12 sm:col-span-7">
            <Link href={heroProduct ? `/product/${heroProduct.slug}` : "/shop"} className="block overflow-hidden bg-sand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {heroA && <img src={heroA} alt={sf.hero.imageAlt || heroProduct?.name || ""} className="aspect-[4/3] w-full object-cover" />}
            </Link>
            {heroProduct && (
              <figcaption className="mt-3 flex justify-between text-sm">
                <Link href={`/product/${heroProduct.slug}`} className="link-underline">{heroProduct.name}</Link>
                <span className="text-muted">{formatPrice(heroProduct.price, c)}</span>
              </figcaption>
            )}
          </figure>
          <figure className="col-span-12 sm:col-span-5 sm:mt-24">
            <Link href={second ? `/product/${second.slug}` : "/shop"} className="block overflow-hidden bg-sand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {heroB && <img src={heroB} alt={second?.name ?? ""} className="aspect-[4/5] w-full object-cover" />}
            </Link>
            {second && (
              <figcaption className="mt-3 flex justify-between text-sm">
                <Link href={`/product/${second.slug}`} className="link-underline">{second.name}</Link>
                <span className="text-muted">{formatPrice(second.price, c)}</span>
              </figcaption>
            )}
          </figure>
        </div>
      </section>

      {/* Size run: every size in stock, set like the printed size scale on a care label */}
      {(sizes.bra.length > 0 || sizes.letter.length > 0) && (
        <section className="mt-20 bg-ink text-paper md:mt-28" aria-labelledby="size-run">
          <div className="mx-auto max-w-[1400px] px-4 py-14 md:px-8 md:py-20">
            <div className="flex flex-col gap-4 md:flex-row md:items-baseline md:justify-between">
              <h2 id="size-run" className="font-serif text-[34px] leading-tight md:text-5xl">Start with your size</h2>
              <p className="max-w-md text-[15px] leading-relaxed text-paper/70">
                Tap a size to see everything in stock that fits. Unsure?{" "}
                <Link href="/size-guide" className="text-paper underline decoration-paper/40 underline-offset-4 hover:decoration-paper">Measure in two minutes</Link>.
              </p>
            </div>
            {sizes.bra.length > 0 && (
              <div className="mt-10">
                <p className="text-sm text-paper/60">Bras</p>
                <ul className="no-scrollbar mt-3 flex overflow-x-auto border-l border-t border-paper/20">
                  {sizes.bra.map((s) => (
                    <li key={s} className="min-w-[5.5rem] flex-1 border-b border-r border-paper/20 md:min-w-0">
                      <Link href={`/shop?size=${s}`} className="block px-4 py-4 font-serif text-3xl tabular-nums transition-colors hover:bg-paper hover:text-ink md:px-5 md:py-6 md:text-[44px]">{s}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {sizes.letter.length > 0 && (
              <div className="mt-8">
                <p className="text-sm text-paper/60">Briefs, sleep and lounge</p>
                <ul className="no-scrollbar mt-3 flex overflow-x-auto border-l border-t border-paper/20">
                  {sizes.letter.map((s) => (
                    <li key={s} className="min-w-[5.5rem] flex-1 border-b border-r border-paper/20 md:min-w-0">
                      <Link href={`/shop?size=${s}`} className="block px-4 py-4 font-serif text-3xl transition-colors hover:bg-paper hover:text-ink md:px-5 md:py-6 md:text-[44px]">{s}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {sf.trust.length > 0 && (
              <ul className="mt-12 flex flex-wrap gap-x-8 gap-y-2 text-sm text-paper/70">
                {sf.trust.slice(0, 4).map((t) => <li key={t}>{t}</li>)}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* Categories */}
      <section className="mx-auto max-w-[1400px] px-4 py-14 md:px-8 md:py-20">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <h2 className="font-serif text-[34px] leading-tight md:text-5xl">Shop by category</h2>
          <Link href="/shop" className="hidden text-sm link-underline md:block">View everything</Link>
        </div>
        <div className="no-scrollbar -mx-4 mt-8 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 md:mt-10 md:mx-0 md:grid md:grid-cols-4 md:gap-5 md:overflow-visible md:px-0">
          {categories.map((cat) => (
            <Link key={cat.id} href={`/shop?category=${cat.slug}`} className="group w-[58%] shrink-0 snap-start md:w-auto">
              <div className="overflow-hidden bg-sand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={cat.image || "/ph/tee"} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
              </div>
              <div className="mt-3 flex items-baseline justify-between border-b border-transparent pb-1 group-hover:border-ink">
                <p className="font-serif text-xl md:text-2xl">{cat.name}</p>
                <p className="text-sm text-muted">{cat._count.products}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Deal of the day */}
      {dealProduct && (
        <section className="mx-auto max-w-[1400px] px-4 md:px-8">
          <div className="grid rounded-lg border border-line bg-white md:grid-cols-2">
            <Link href={`/product/${dealProduct.slug}`} className="bg-sand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={productImages(dealProduct.images)[0]} alt={dealProduct.name} className="aspect-[4/3] h-full w-full object-cover md:aspect-auto" />
            </Link>
            <div className="flex flex-col justify-center gap-6 p-8 md:p-14">
              <p className="text-sm text-wine">{sf.deal.title || "Deal of the day"}</p>
              <h2 className="font-serif text-4xl leading-tight md:text-5xl">{dealProduct.name}</h2>
              <p className="flex items-baseline gap-3">
                <span className="font-serif text-4xl">{formatPrice(sf.deal.price, c)}</span>
                <span className="text-muted line-through">{formatPrice(dealProduct.price, c)}</span>
                <span className="text-sm text-wine">{Math.round((1 - sf.deal.price / dealProduct.price) * 100)}% off</span>
              </p>
              {sf.deal.endsAt && <Countdown endsAt={sf.deal.endsAt} />}
              <div className="flex flex-wrap items-center gap-4">
                <Link href={`/product/${dealProduct.slug}`} className="btn-wine">Shop the deal</Link>
                <span className="text-sm text-muted">{dealProduct.stock} left</span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Bestsellers */}
      <section className="mx-auto max-w-[1400px] px-4 py-14 md:px-8 md:py-20">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <h2 className="font-serif text-[34px] leading-tight md:text-5xl">The everyday edit</h2>
          <Link href="/shop?sort=featured" className="text-sm link-underline">Shop bestsellers</Link>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-10 md:mt-10 md:grid-cols-4 md:gap-x-5 md:gap-y-12">
          {featured.slice(0, 8).map((p, i) => (
            <ProductCard key={p.id} product={toCard(p, sf.deal)} currency={c} priority={i < 4} />
          ))}
        </div>
      </section>

      {/* Promo banners */}
      {sf.showBanners && sf.banners.length > 0 && (
        <section className="mx-auto grid max-w-[1400px] gap-5 px-4 md:grid-cols-2 md:px-8">
          {sf.banners.slice(0, 2).map((b, i) => (
            <Link key={i} href={b.href || "/shop"} className="group grid min-h-[300px] grid-cols-5 bg-sand">
              <div className="col-span-3 flex flex-col justify-end p-8">
                {b.eyebrow && <p className="text-sm text-muted">{b.eyebrow}</p>}
                <p className="mt-2 font-serif text-3xl leading-tight md:text-[40px]">{b.title}</p>
                {b.desc && <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">{b.desc}</p>}
                <span className="mt-6 self-start text-sm font-medium underline decoration-ink/30 underline-offset-4 group-hover:decoration-ink">{b.button || "Shop now"}</span>
              </div>
              <div className="col-span-2 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {b.image && <img src={b.image} alt="" loading="lazy" className="h-full w-full object-cover" />}
              </div>
            </Link>
          ))}
        </section>
      )}

      {/* Story */}
      <section className="mx-auto max-w-[1400px] px-4 py-24 md:px-8">
        <div className="grid gap-12 border-t border-ink pt-10 md:grid-cols-12">
          <h2 className="font-serif text-4xl leading-[1.05] md:col-span-5 md:text-[52px]">The pieces nobody sees deserve the most care.</h2>
          <div className="grid gap-10 sm:grid-cols-3 md:col-span-7">
            {[
              ["Fabric first", "Combed cottons, micro modal and stretch lace, chosen for how they feel after the fiftieth wash."],
              ["Fit for real bodies", "Bras from 32B to 40D and briefs up to XXL, with a size guide that actually helps."],
              ["Quietly delivered", "Plain, unbranded packaging on every order, with cash on delivery across the country."],
            ].map(([t, d]) => (
              <div key={t}>
                <p className="font-medium">{t}</p>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Reviews */}
      {reviews.length > 0 && (
        <section className="bg-sand">
          <div className="mx-auto max-w-[1400px] px-4 py-14 md:px-8 md:py-20">
            <h2 className="font-serif text-[34px] leading-tight md:text-5xl">From people who wear it</h2>
            <div className="mt-12 grid gap-12 md:grid-cols-3 md:gap-10">
              {reviews.map((r) => (
                <figure key={r.id} className="flex flex-col">
                  <Stars value={r.rating} />
                  <blockquote className="mt-4 flex-1 font-serif text-[22px] leading-snug">“{r.comment}”</blockquote>
                  <figcaption className="mt-6 text-sm text-muted">
                    {r.name}{r.verified && ", verified buyer"}, on the{" "}
                    <Link href={`/product/${r.product.slug}`} className="link-underline text-ink">{r.product.name}</Link>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* New in */}
      <section className="mx-auto max-w-[1400px] px-4 py-14 md:px-8 md:py-20">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <h2 className="font-serif text-[34px] leading-tight md:text-5xl">Just arrived</h2>
          <Link href="/shop?sort=new" className="text-sm link-underline">See what&apos;s new</Link>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-10 md:mt-10 md:grid-cols-4 md:gap-x-5 md:gap-y-12">
          {latest.map((p) => <ProductCard key={p.id} product={toCard(p, sf.deal)} currency={c} />)}
        </div>
      </section>
    </>
  );
}

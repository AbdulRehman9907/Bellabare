import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { Suspense } from "react";
import { cachedCategories, cachedSettings, cachedSizeRows, cachedStorefront, shopProducts } from "@/lib/store-data";
import { PageSkeleton } from "@/components/store/skeletons";
import { forSale, sizesIn, toCard } from "@/lib/catalog";
import { ProductCard } from "@/components/store/product-card";
import { SortSelect } from "@/components/store/sort-select";
import { cn } from "@/lib/utils";
import { param, sizeLabel } from "@/lib/input";
import { limitSoft } from "@/lib/rate-limit";

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  const slug = param((await searchParams).category);
  const current = slug ? (await cachedCategories()).find((c) => c.slug === slug) : undefined;
  const { text } = await cachedStorefront();
  return current
    ? { title: current.name, description: current.description || `Shop ${current.name} online. ${text.shopDescription}`.slice(0, 300), alternates: { canonical: `/shop?category=${current.slug}` } }
    : { title: text.menuShopAll, description: text.shopDescription, alternates: { canonical: "/shop" } };
}

type SP = { category?: string; q?: string; sort?: string; sale?: string; size?: string };

const SORTS = ["price-asc", "price-desc", "featured", "rating"];

export default async function ShopPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  const raw = await searchParams;
  const known = (list: string[], v: unknown) => list.find((x) => x === param(v));
  const sp: SP = { category: param(raw.category) || undefined, q: param(raw.q, 60) || undefined, sort: known(SORTS, raw.sort), sale: raw.sale ? "1" : undefined, size: sizeLabel(param(raw.size, 12)) || undefined };
  // Keyed by filters, so switching category shows the placeholder instead of the old products
  return (
    <Suspense key={JSON.stringify(sp)} fallback={<PageSkeleton />}>
      <ShopContent sp={sp} />
    </Suspense>
  );
}

async function ShopContent({ sp }: { sp: SP }) {
  const [settings, sf, categories, sizeRows] = await Promise.all([
    cachedSettings(),
    cachedStorefront(),
    cachedCategories(),
    cachedSizeRows(),
  ]);
  const current = categories.find((c) => c.slug === sp.category);
  // Only sizes your products actually come in (inside the chosen category, if there is one)
  const sizes = sizesIn(current ? sizeRows.filter((r) => r.categoryId === current.id) : sizeRows);
  if (sp.size && !sizes.includes(sp.size)) sizes.push(sp.size);

  const where: Prisma.ProductWhereInput = { ...forSale };
  if (current) where.categoryId = current.id;
  if (sp.q) where.OR = [{ name: { contains: sp.q, mode: "insensitive" } }, { description: { contains: sp.q, mode: "insensitive" } }];
  // Saved as "XS,S,M", so "S" must not match the end of "XS"
  if (sp.size) where.AND = { OR: [{ sizes: sp.size }, { sizes: { startsWith: `${sp.size},` } }, { sizes: { endsWith: `,${sp.size}` } }, { sizes: { contains: `,${sp.size},` } }] };
  if (sp.sale) where.compareAt = { not: null };

  const orderBy: Prisma.ProductOrderByWithRelationInput[] =
    sp.sort === "price-asc"
      ? [{ price: "asc" }]
      : sp.sort === "price-desc"
        ? [{ price: "desc" }]
        : sp.sort === "featured"
          ? [{ featured: "desc" }, { createdAt: "desc" }]
          : sp.sort === "rating"
            ? [{ rating: "desc" }, { numReviews: "desc" }]
          : [{ createdAt: "desc" }];

  const busy = !!sp.q && (await limitSoft("search"));
  const products = busy ? [] : await shopProducts(where, orderBy, !sp.q);

  const href = (patch: Partial<SP>) => {
    const next = { ...sp, ...patch };
    const params = new URLSearchParams();
    Object.entries(next).forEach(([k, v]) => v && params.set(k, v));
    const s = params.toString();
    return `/shop${s ? `?${s}` : ""}`;
  };

  const title = sp.q ? `“${sp.q}”` : sp.sale ? "Sale" : current?.name ?? "Shop all";

  return (
    <div className="mx-auto max-w-[1400px] px-4 md:px-8">
      <div className="border-b border-line pb-8 pt-10">
        <nav className="text-xs text-muted">
          <Link href="/" className="hover:text-ink">Home</Link> / <Link href="/shop" className="hover:text-ink">Shop</Link>
          {current && <> / <span className="text-ink">{current.name}</span></>}
        </nav>
        <h1 className="mt-4 font-serif text-5xl md:text-6xl">{title}</h1>
        {current?.description && <p className="mt-3 max-w-xl text-[15px] text-muted">{current.description}</p>}
      </div>

      {/* Category pills */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto border-b border-line px-4 py-4 md:mx-0 md:px-0">
        <Link href={href({ category: undefined })} className={cn("shrink-0 rounded-full border px-4 py-2 text-[13px]", !current ? "border-ink bg-ink text-paper" : "border-line hover:border-ink")}>
          All
        </Link>
        {categories.map((c) => (
          <Link
            key={c.id}
            href={href({ category: c.slug })}
            className={cn("shrink-0 rounded-full border px-4 py-2 text-[13px]", current?.id === c.id ? "border-ink bg-ink text-paper" : "border-line hover:border-ink")}
          >
            {c.name}
          </Link>
        ))}
      </div>

      <div className="grid gap-10 py-8 md:grid-cols-[200px_1fr]">
        <details className="group rounded-lg border border-line bg-white p-4 md:hidden">
          <summary className="flex cursor-pointer items-center justify-between text-sm font-medium">
            Filters {(sp.size || sp.sale) && <span className="text-xs text-wine">Active</span>}
            <span className="text-muted transition-transform group-open:rotate-45">+</span>
          </summary>
          <div className="mt-4 space-y-6">
            <FilterBody sp={sp} href={href} sizes={sizes} />
          </div>
        </details>
        <aside className="hidden space-y-8 md:block">
          <FilterBody sp={sp} href={href} sizes={sizes} />
        </aside>


        <div>
          <div className="mb-6 flex items-center justify-between">
            <p className="text-sm text-muted">{products.length} {products.length === 1 ? "style" : "styles"}</p>
            <SortSelect value={sp.sort ?? "new"} />
          </div>
          {products.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line py-24 text-center">
              <p className="font-serif text-3xl">{busy ? "Just a moment" : "No matches"}</p>
              <p className="mt-2 text-sm text-muted">{busy ? "That was a lot of searches. Please wait a minute and try again." : "Try removing a filter or searching for something else."}</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-3 gap-y-10 md:gap-x-4 lg:grid-cols-3">
              {products.map((p) => (
                <ProductCard key={p.id} product={toCard(p, sf.deal)} currency={settings.currency} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function FilterBody({ sp, href, sizes }: { sp: SP; href: (patch: Partial<SP>) => string; sizes: string[] }) {
  return (
    <>
      {sizes.length > 0 && <div>
        <p className="label mb-3">Size</p>
        <div className="flex flex-wrap gap-1.5">
          {sizes.map((s) => (
            <Link
              key={s}
              href={href({ size: sp.size === s ? undefined : s })}
              className={cn("min-w-11 rounded-md border px-2.5 py-1.5 text-center text-xs", sp.size === s ? "border-ink bg-ink text-paper" : "border-line bg-white hover:border-ink")}
            >
              {s}
            </Link>
          ))}
        </div>
      </div>}
      <div>
        <p className="label mb-3">Offers</p>
        <Link href={href({ sale: sp.sale ? undefined : "1" })} className="flex items-center gap-2 text-sm">
          <span className={cn("h-4 w-4 rounded-sm border", sp.sale ? "border-ink bg-ink" : "border-line bg-white")} />
          On sale
        </Link>
      </div>
      {(sp.size || sp.sale || sp.q) && (
        <Link href={href({ size: undefined, sale: undefined, q: undefined })} className="block text-sm link-underline">Clear filters</Link>
      )}
    </>
  );
}

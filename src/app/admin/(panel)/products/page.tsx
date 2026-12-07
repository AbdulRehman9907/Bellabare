import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { Plus } from "lucide-react";
import { db } from "@/lib/db";
import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { cn, formatPrice, productImages, thumbUrl } from "@/lib/utils";
import { param } from "@/lib/input";
import { Card, Empty, PageHeader, Td, Th } from "@/components/admin/ui";
import { ProductRowActions, StockInput, ToggleSwitch } from "@/components/admin/product-row";

export const metadata = { title: "Products" };

type SP = { q?: string; category?: string; filter?: string; saved?: string };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  const me = await requirePage("products");
  const raw = await searchParams;
  const sp: SP = { q: param(raw.q) || undefined, category: param(raw.category, 40) || undefined, filter: param(raw.filter, 20) || undefined, saved: raw.saved ? "1" : undefined };
  const settings = await getSettings();
  const where: Prisma.ProductWhereInput = {};
  if (sp.q) where.OR = [{ name: { contains: sp.q, mode: "insensitive" } }, { sku: { contains: sp.q, mode: "insensitive" } }];
  if (sp.category) where.categoryId = sp.category;
  if (sp.filter === "draft") where.active = false;
  if (sp.filter === "low") where.stock = { lte: settings.lowStockThreshold };
  if (sp.filter === "featured") where.featured = true;

  const [products, categories, total] = await Promise.all([
    db.product.findMany({ where, include: { category: true }, orderBy: { createdAt: "desc" } }),
    db.category.findMany({ orderBy: { sortOrder: "asc" } }),
    db.product.count(),
  ]);

  const filters = [
    { key: undefined, label: "All" },
    { key: "featured", label: "Featured" },
    { key: "low", label: "Low stock" },
    { key: "draft", label: "Hidden" },
  ];
  const q = (patch: Partial<SP>) => {
    const params = new URLSearchParams();
    Object.entries({ ...sp, saved: undefined, ...patch }).forEach(([k, v]) => v && params.set(k, v));
    return `/admin/products?${params}`;
  };

  return (
    <>
      <PageHeader title="Products" description={`${total} products in your catalogue`}>
        <Link href="/admin/products/new" className="btn-dark h-10"><Plus size={16} /> Add product</Link>
      </PageHeader>

      {sp.saved && <p className="mb-4 rounded-lg border border-olive/30 bg-olive/10 px-4 py-3 text-sm text-olive">Product saved.</p>}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 md:flex-row md:items-center">
          <div className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:px-0">
            {filters.map((f) => (
              <Link
                key={f.label}
                href={q({ filter: f.key })}
                className={cn("shrink-0 rounded-full px-3 py-1.5 text-[13px]", sp.filter === f.key ? "bg-ink text-paper" : "text-muted hover:bg-sand hover:text-ink")}
              >
                {f.label}
              </Link>
            ))}
          </div>
          <form className="grid flex-1 grid-cols-[1fr_auto] gap-2 md:flex md:justify-end">
            {sp.filter && <input type="hidden" name="filter" value={sp.filter} />}
            <select name="category" defaultValue={sp.category ?? ""} className="field col-span-2 h-10 md:h-9 md:w-auto">
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input name="q" type="search" defaultValue={sp.q} placeholder="Search name or SKU" className="field h-10 min-w-0 md:h-9 md:w-56" />
            <button className="btn-light h-10 px-4 md:h-9">Filter</button>
          </form>
        </div>

        {products.length === 0 ? (
          <Empty title="No products found">Try a different search or filter.</Empty>
        ) : (
          <>
          {/* Phones: stacked rows with stock and visibility editable in place */}
          <ul className="divide-y divide-line md:hidden">
            {products.map((p) => (
              <li key={p.id} className="px-4 py-4">
                <div className="flex gap-3">
                  <Link href={`/admin/products/${p.id}`} className="shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={thumbUrl(productImages(p.images)[0]) ?? "/ph/tee"} alt="" className="h-16 w-13 rounded-sm bg-sand object-cover" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/admin/products/${p.id}`} className="min-w-0">
                        <p className="text-sm font-medium leading-snug">{p.name}</p>
                        <p className="truncate text-xs text-muted">{p.category.name}, {p.sku || "no SKU"}</p>
                      </Link>
                      <p className="shrink-0 text-right text-sm tabular-nums">
                        {formatPrice(p.price, settings.currency)}
                        {p.compareAt && <span className="block text-xs text-muted line-through">{formatPrice(p.compareAt, settings.currency)}</span>}
                      </p>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
                      <label className="flex items-center gap-2">Stock <StockInput id={p.id} stock={p.stock} low={settings.lowStockThreshold} /></label>
                      <span className="flex items-center gap-2"><ToggleSwitch id={p.id} field="active" on={p.active} /> Visible</span>
                      <span className="flex items-center gap-2"><ToggleSwitch id={p.id} field="featured" on={p.featured} /> Featured</span>
                    </div>
                    <div className="mt-3"><ProductRowActions id={p.id} slug={p.slug} name={p.name} canDelete={can(me.role, "products.delete")} labels /></div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="border-b border-line">
                <tr><Th>Product</Th><Th>Category</Th><Th>Price</Th><Th>Stock</Th><Th>Featured</Th><Th>Visible</Th><Th className="text-right">Actions</Th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-paper">
                    <Td>
                      <Link href={`/admin/products/${p.id}`} className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={thumbUrl(productImages(p.images)[0]) ?? "/ph/tee"} alt="" className="h-12 w-10 shrink-0 bg-sand object-cover" />
                        <span>
                          <span className="font-medium hover:underline">{p.name}</span>
                          <span className="block text-xs text-muted">{p.sku || "No SKU"}</span>
                        </span>
                      </Link>
                    </Td>
                    <Td className="text-muted">{p.category.name}</Td>
                    <Td className="whitespace-nowrap">
                      {formatPrice(p.price, settings.currency)}
                      {p.compareAt && <span className="block text-xs text-muted line-through">{formatPrice(p.compareAt, settings.currency)}</span>}
                    </Td>
                    <Td><StockInput id={p.id} stock={p.stock} low={settings.lowStockThreshold} /></Td>
                    <Td><ToggleSwitch id={p.id} field="featured" on={p.featured} /></Td>
                    <Td><ToggleSwitch id={p.id} field="active" on={p.active} /></Td>
                    <Td className="text-right"><ProductRowActions id={p.id} slug={p.slug} name={p.name} canDelete={can(me.role, "products.delete")} /></Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Card>
    </>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { formatPrice, productColors, productImages, productSizes, thumbUrl } from "@/lib/utils";
import { WishButton } from "./wishlist";
import { QuickView } from "./quick-view";
import { Stars } from "./stars";

export type CardProduct = {
  id: string;
  name: string;
  slug: string;
  price: number;
  compareAt: number | null;
  images: string;
  colors: string;
  sizes: string;
  description: string;
  stock: number;
  rating: number;
  numReviews: number;
  dealPrice?: number | null;
  category?: { name: string } | null;
};

export function ProductCard({ product, currency, priority }: { product: CardProduct; currency: string; priority?: boolean }) {
  const [quick, setQuick] = useState(false);
  const images = productImages(product.images);
  const colors = productColors(product.colors);
  const price = product.dealPrice ?? product.price;
  const was = product.dealPrice ? product.price : product.compareAt;
  const onSale = !!was && was > price;
  const lowStock = product.stock > 0 && product.stock <= 5;

  return (
    <div className="reveal group relative">
      <div className="relative overflow-hidden bg-sand">
        <Link href={`/product/${product.slug}`} className="block" tabIndex={-1} aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={thumbUrl(images[0]) ?? "/ph/tee"}
            alt={product.name}
            loading={priority ? "eager" : "lazy"}
            className="aspect-[4/5] w-full object-cover"
          />
          {images[1] && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumbUrl(images[1])} alt="" loading="lazy" className="absolute inset-0 aspect-[4/5] w-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
          )}
        </Link>
        <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1 text-xs font-medium">
          {product.dealPrice && <span className="rounded-full bg-wine px-2.5 py-1 text-paper">Deal</span>}
          {onSale && !product.dealPrice && <span className="rounded-full bg-paper px-2.5 py-1 text-wine">{Math.round((1 - price / was!) * 100)}% off</span>}
          {product.stock === 0 && <span className="rounded-full bg-paper px-2.5 py-1 text-muted">Sold out</span>}
          {lowStock && <span className="rounded-full bg-paper px-2.5 py-1">Only {product.stock} left</span>}
        </div>
        <WishButton
          item={{ productId: product.id, slug: product.slug, name: product.name, image: images[0] ?? "", price }}
          className="absolute right-3 top-3 h-9 w-9 rounded-full bg-paper"
        />
        <button
          onClick={() => setQuick(true)}
          className="absolute bottom-3 left-3 hidden rounded-full bg-paper px-4 py-2 text-xs font-medium opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100 md:block"
          aria-label={`Quick view ${product.name}`}
        >
          Quick view
        </button>
      </div>

      <Link href={`/product/${product.slug}`} className="mt-3 block">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0">
            <p className="text-[14px] leading-snug decoration-ink/40 sm:text-[15px] underline-offset-4 group-hover:underline">{product.name}</p>
            {product.category && <p className="mt-0.5 text-[13px] text-muted sm:text-sm">{product.category.name}</p>}
          </div>
          <div className="flex shrink-0 items-baseline gap-2 text-[14px] tabular-nums sm:block sm:text-right sm:text-[15px]">
            <p className={onSale ? "text-wine" : ""}>{formatPrice(price, currency)}</p>
            {onSale && <p className="text-xs text-muted line-through">{formatPrice(was!, currency)}</p>}
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          {colors.length > 1 ? (
            <div className="flex items-center gap-1.5">
              {colors.slice(0, 5).map((c) => (
                <span key={c.name} title={c.name} className="h-3 w-3 rounded-full border border-ink/15" style={{ background: c.hex }} />
              ))}
            </div>
          ) : <span />}
          {product.numReviews > 0 && (
            <span className="flex items-center gap-1 text-xs text-muted">
              <Stars value={product.rating} size={11} /> {product.numReviews}
            </span>
          )}
        </div>
      </Link>

      {quick && (
        <QuickView
          onClose={() => setQuick(false)}
          product={{
            id: product.id,
            slug: product.slug,
            name: product.name,
            description: product.description,
            price,
            was: onSale ? was! : null,
            stock: product.stock,
            images,
            sizes: productSizes(product.sizes),
            colors,
            rating: product.rating,
            numReviews: product.numReviews,
          }}
        />
      )}
    </div>
  );
}

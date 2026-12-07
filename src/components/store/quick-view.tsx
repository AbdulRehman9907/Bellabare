"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { cn, type Color, thumbUrl } from "@/lib/utils";
import { useCart } from "./cart";
import { useStoreInfo } from "./store-context";
import { Stars } from "./stars";

type QV = {
  id: string; slug: string; name: string; description: string; price: number; was: number | null; stock: number;
  images: string[]; sizes: string[]; colors: Color[]; rating: number; numReviews: number;
};

export function QuickView({ product, onClose }: { product: QV; onClose: () => void }) {
  const { add } = useCart();
  const { price } = useStoreInfo();
  const [img, setImg] = useState(0);
  const [color, setColor] = useState(product.colors[0]?.name ?? "");
  const [size, setSize] = useState(product.sizes.length === 1 ? product.sizes[0] : "");
  const [err, setErr] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={product.name}>
      <div className="absolute inset-0 bg-ink/40 animate-[fade-in_.2s_ease-out]" onClick={onClose} />
      <div className="relative grid max-h-[92vh] w-full max-w-4xl overflow-y-auto bg-paper animate-[rise-in_.25s_ease-out] md:grid-cols-2">
        <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 z-10 rounded-full bg-paper/90 p-2"><X size={18} /></button>
        <div className="bg-sand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={product.images[img] ?? "/ph/tee"} alt={product.name} className="aspect-[4/5] w-full object-cover" />
          {product.images.length > 1 && (
            <div className="flex gap-2 p-3">
              {product.images.map((src, i) => (
                <button key={src + i} onClick={() => setImg(i)} className={cn("w-12 border", i === img ? "border-ink" : "border-transparent")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumbUrl(src)} alt="" className="aspect-[4/5] w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-col p-6 md:p-8">
          <h2 className="font-serif text-3xl leading-tight">{product.name}</h2>
          {product.numReviews > 0 && (
            <p className="mt-2 flex items-center gap-2 text-xs text-muted"><Stars value={product.rating} /> {product.rating.toFixed(1)} · {product.numReviews} reviews</p>
          )}
          <p className="mt-3 flex items-baseline gap-2">
            <span className={cn("text-lg", !!product.was && "text-wine")}>{price(product.price)}</span>
            {product.was && <span className="text-sm text-muted line-through">{price(product.was)}</span>}
          </p>
          <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-muted">{product.description}</p>

          {product.colors.length > 0 && (
            <div className="mt-6">
              <p className="text-sm">Colour: <span className="text-muted">{color}</span></p>
              <div className="mt-2 flex gap-2">
                {product.colors.map((c) => (
                  <button key={c.name} title={c.name} onClick={() => setColor(c.name)} className={cn("rounded-full p-[3px] ring-1", color === c.name ? "ring-ink" : "ring-transparent")}>
                    <span className="block h-6 w-6 rounded-full border border-ink/10" style={{ background: c.hex }} />
                  </button>
                ))}
              </div>
            </div>
          )}
          {product.sizes.length > 0 && (
            <div className="mt-5">
              <p className="text-sm">Size</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {product.sizes.map((s) => (
                  <button key={s} onClick={() => { setSize(s); setErr(""); }} className={cn("h-10 min-w-12 border px-3 text-sm", size === s ? "border-ink bg-ink text-paper" : "border-line bg-white hover:border-ink")}>
                    {s}
                  </button>
                ))}
              </div>
              {err && <p className="mt-2 text-xs text-wine">{err}</p>}
            </div>
          )}
          <div className="mt-auto pt-8">
            <button
              disabled={product.stock <= 0}
              onClick={() => {
                if (product.sizes.length && !size) return setErr("Please select a size");
                add({ productId: product.id, slug: product.slug, name: product.name, image: product.images[0] ?? "", price: product.price, size, color });
                onClose();
              }}
              className="btn-dark h-12 w-full"
            >
              {product.stock <= 0 ? "Sold out" : "Add to bag"}
            </button>
            <Link href={`/product/${product.slug}`} onClick={onClose} className="mt-3 block text-center text-sm link-underline">View full details</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

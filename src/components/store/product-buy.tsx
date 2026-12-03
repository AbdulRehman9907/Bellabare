"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Plus, Truck } from "lucide-react";
import { cn, type Color } from "@/lib/utils";
import { useCart } from "./cart";
import { useStoreInfo } from "./store-context";
import { WishButton } from "./wishlist";

type Props = {
  product: { id: string; slug: string; name: string; price: number; was: number | null; stock: number; image: string; sizes: string[]; colors: Color[] };
  lowStock: number;
};

export function ProductBuy({ product, lowStock }: Props) {
  const { add } = useCart();
  const { price, shippingFee, freeShippingOver } = useStoreInfo();
  const [color, setColor] = useState(product.colors[0]?.name ?? "");
  const [size, setSize] = useState(product.sizes.length === 1 ? product.sizes[0] : "");
  const [qty, setQty] = useState(1);
  const [error, setError] = useState("");
  const [showBar, setShowBar] = useState(false);
  const buttonRef = useRef<HTMLDivElement>(null);
  const soldOut = product.stock <= 0;

  // Sticky mobile bar appears once the main button scrolls out of view
  useEffect(() => {
    const el = buttonRef.current;
    if (!el) return;
    // It hides again at the footer so it never covers the links there
    const onScroll = () => {
      const footer = document.querySelector("footer");
      const atFooter = !!footer && footer.getBoundingClientRect().top < window.innerHeight;
      setShowBar(el.getBoundingClientRect().bottom < 0 && !atFooter);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function handleAdd() {
    if (product.sizes.length && !size) {
      setError("Please select a size");
      buttonRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setError("");
    add({ productId: product.id, slug: product.slug, name: product.name, image: product.image, price: product.price, size, color }, qty);
  }

  return (
    <div>
      <div className="mt-4 flex items-baseline gap-3">
        <p className={cn("text-xl", !!product.was && "text-wine")}>{price(product.price)}</p>
        {product.was && (
          <>
            <p className="text-sm text-muted line-through">{price(product.was)}</p>
            <p className="text-sm text-wine">Save {Math.round((1 - product.price / product.was) * 100)}%</p>
          </>
        )}
      </div>

      {product.colors.length > 0 && (
        <div className="mt-8">
          <p className="text-sm">Colour: <span className="text-muted">{color}</span></p>
          <div className="mt-3 flex gap-2">
            {product.colors.map((c) => (
              <button key={c.name} title={c.name} aria-label={c.name} aria-pressed={color === c.name} onClick={() => setColor(c.name)}
                className={cn("rounded-full p-[3px] ring-1 transition-shadow", color === c.name ? "ring-ink" : "ring-transparent hover:ring-line")}>
                <span className="block h-7 w-7 rounded-full border border-ink/10" style={{ background: c.hex }} />
              </button>
            ))}
          </div>
        </div>
      )}

      {product.sizes.length > 0 && (
        <div className="mt-7">
          <div className="flex items-center justify-between text-sm">
            <p>Size{size && <span className="text-muted">: {size}</span>}</p>
            <a href="/size-guide" className="text-xs link-underline">Size guide</a>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-5">
            {product.sizes.map((s) => (
              <button key={s} aria-pressed={size === s} onClick={() => { setSize(s); setError(""); }}
                className={cn("h-11 rounded-md border text-sm tabular-nums transition-colors", size === s ? "border-ink bg-ink text-paper" : "border-line bg-white hover:border-ink", error && !size && "border-wine/50")}>
                {s}
              </button>
            ))}
          </div>
          {error && <p className="mt-2 text-xs text-wine" role="alert">{error}</p>}
        </div>
      )}

      <div ref={buttonRef} className="mt-7 flex gap-2">
        <div className="flex items-center rounded-full border border-line bg-white px-1">
          <button className="h-12 px-3" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease quantity"><Minus size={14} /></button>
          <span className="w-8 text-center text-sm" aria-live="polite">{qty}</span>
          <button className="h-12 px-3" onClick={() => setQty((q) => Math.min(Math.min(10, Math.max(product.stock, 1)), q + 1))} aria-label="Increase quantity"><Plus size={14} /></button>
        </div>
        <button onClick={handleAdd} disabled={soldOut} className="btn-dark h-12 flex-1">{soldOut ? "Sold out" : "Add to bag"}</button>
        <WishButton item={{ productId: product.id, slug: product.slug, name: product.name, image: product.image, price: product.price }} className="h-12 w-12 rounded-full border border-line bg-white hover:border-ink" />
      </div>
      {!soldOut && product.stock <= lowStock && <p className="mt-3 text-xs text-wine">Only {product.stock} left in stock.</p>}
      <p className="mt-4 flex items-center gap-2 text-xs text-muted">
        <Truck size={14} strokeWidth={1.5} /> {!shippingFee ? "Free delivery, cash on delivery" : freeShippingOver > 0 ? `Free delivery over ${price(freeShippingOver)}, cash on delivery` : "Cash on delivery"}
      </p>

      {/* Mobile sticky add bar (sits above the bottom nav) */}
      <div className={cn("fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom))] z-30 flex items-center gap-3 border-t border-line bg-paper px-4 py-3 transition-transform md:hidden", showBar ? "translate-y-0" : "translate-y-[150%]")}>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{product.name}</p>
          <p className="text-xs text-muted">{price(product.price)}{size && `, size ${size}`}</p>
        </div>
        <button onClick={handleAdd} disabled={soldOut} className="btn-dark h-11 px-5">{soldOut ? "Sold out" : "Add to bag"}</button>
      </div>
    </div>
  );
}

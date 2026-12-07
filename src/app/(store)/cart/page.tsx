"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Minus, Plus, X } from "lucide-react";
import { useCart } from "@/components/store/cart";
import { useStoreInfo } from "@/components/store/store-context";
import { shippingFee as deliveryFee } from "@/lib/pricing";
import { thumbUrl } from "@/lib/utils";

export default function CartPage() {
  const { items, update, remove, subtotal, ready, refreshPrices } = useCart();
  useEffect(() => {
    if (ready) refreshPrices();
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const { price, shippingFee, freeShippingOver } = useStoreInfo();
  const shipping = subtotal === 0 ? 0 : deliveryFee(subtotal, shippingFee, freeShippingOver);

  if (!ready) return <div className="min-h-[50vh]" />;

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-12 md:px-8">
      <h1 className="font-serif text-5xl">Your bag</h1>
      {items.length === 0 ? (
        <div className="mt-10 rounded-lg border border-dashed border-line py-24 text-center">
          <p className="font-serif text-3xl">Your bag is empty</p>
          <Link href="/shop" className="btn-dark mt-6">Continue shopping</Link>
        </div>
      ) : (
        <div className="mt-10 grid gap-12 md:grid-cols-[1fr_360px]">
          <ul className="divide-y divide-line border-y border-line">
            {items.map((item) => (
              <li key={item.key} className="flex gap-5 py-6">
                <Link href={`/product/${item.slug}`} className="w-24 shrink-0 bg-sand md:w-28">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumbUrl(item.image)} alt={item.name} className="aspect-[4/5] w-full object-cover" />
                </Link>
                <div className="flex flex-1 flex-col">
                  <div className="flex justify-between gap-4">
                    <div>
                      <Link href={`/product/${item.slug}`} className="font-medium">{item.name}</Link>
                      <p className="mt-1 text-sm text-muted">{[item.color, item.size].filter(Boolean).join(" / ")}</p>
                    </div>
                    <p>{price(item.price * item.quantity)}</p>
                  </div>
                  <div className="mt-auto flex items-center justify-between pt-4">
                    <div className="flex items-center rounded-lg border border-line bg-white">
                      <button className="p-2.5" onClick={() => update(item.key, item.quantity - 1)} aria-label="Decrease"><Minus size={12} /></button>
                      <span className="w-7 text-center text-sm">{item.quantity}</span>
                      <button className="p-2.5" onClick={() => update(item.key, item.quantity + 1)} aria-label="Increase"><Plus size={12} /></button>
                    </div>
                    <button onClick={() => remove(item.key)} className="flex items-center gap-1 text-sm text-muted hover:text-ink">
                      <X size={14} /> Remove
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <aside className="h-fit rounded-lg border border-line bg-white p-6">
            <p className="font-serif text-2xl">Summary</p>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{price(subtotal)}</dd></div>
              <div className="flex justify-between"><dt>Delivery</dt><dd>{shipping === 0 ? "Free" : price(shipping)}</dd></div>
              <div className="flex justify-between border-t border-line pt-3 text-base font-medium"><dt>Total</dt><dd>{price(subtotal + shipping)}</dd></div>
            </dl>
            <Link href="/checkout" className="btn-dark mt-6 w-full">Checkout</Link>
            <p className="mt-4 text-center text-xs text-muted">Cash on delivery across Pakistan</p>
          </aside>
        </div>
      )}
    </div>
  );
}

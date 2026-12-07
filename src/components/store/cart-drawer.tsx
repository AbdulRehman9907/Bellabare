"use client";

import Link from "next/link";
import { Minus, Plus, X } from "lucide-react";
import { useEffect } from "react";
import { useCart } from "./cart";
import { useStoreInfo } from "./store-context";
import { thumbUrl } from "@/lib/utils";

export function CartDrawer() {
  const { items, open, setOpen, update, remove, subtotal } = useCart();
  const { price, shippingFee, freeShippingOver } = useStoreInfo();

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  if (!open) return null;
  const remaining = Math.max(freeShippingOver - subtotal, 0);
  const progress = Math.min(subtotal / freeShippingOver, 1) * 100;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-paper">
        <div className="flex h-16 items-center justify-between border-b border-line px-6">
          <p className="font-serif text-2xl">Your bag</p>
          <button onClick={() => setOpen(false)} aria-label="Close bag">
            <X size={22} strokeWidth={1.5} />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="font-serif text-3xl">Nothing here yet</p>
            <p className="text-sm text-muted">Your bag is empty. Start with our everyday favourites.</p>
            <Link href="/shop" onClick={() => setOpen(false)} className="btn-dark mt-2">
              Shop now
            </Link>
          </div>
        ) : (
          <>
            {/* Nothing to unlock when delivery is always charged or always free */}
            {shippingFee > 0 && freeShippingOver > 0 && <div className="border-b border-line px-6 py-4">
              <p className="text-[13px]">
                {remaining > 0 ? (
                  <>
                    You&apos;re <strong>{price(remaining)}</strong> away from free delivery
                  </>
                ) : (
                  <>You&apos;ve unlocked free delivery</>
                )}
              </p>
              <div className="mt-2 h-[3px] bg-stone">
                <div className="h-full bg-wine transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>}

            <ul className="flex-1 divide-y divide-line overflow-y-auto px-6">
              {items.map((item) => (
                <li key={item.key} className="flex gap-4 py-5">
                  <Link href={`/product/${item.slug}`} onClick={() => setOpen(false)} className="w-20 shrink-0 bg-sand">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={thumbUrl(item.image)} alt={item.name} className="aspect-[4/5] w-full object-cover" />
                  </Link>
                  <div className="flex flex-1 flex-col">
                    <div className="flex justify-between gap-3">
                      <Link href={`/product/${item.slug}`} onClick={() => setOpen(false)} className="text-sm font-medium leading-snug">
                        {item.name}
                      </Link>
                      <button onClick={() => remove(item.key)} aria-label="Remove" className="text-muted hover:text-ink">
                        <X size={16} strokeWidth={1.5} />
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {[item.color, item.size].filter(Boolean).join(" / ")}
                    </p>
                    <div className="mt-auto flex items-center justify-between pt-3">
                      <div className="flex items-center border border-line">
                        <button className="p-2" onClick={() => update(item.key, item.quantity - 1)} aria-label="Decrease">
                          <Minus size={12} />
                        </button>
                        <span className="w-6 text-center text-sm">{item.quantity}</span>
                        <button className="p-2" onClick={() => update(item.key, item.quantity + 1)} aria-label="Increase">
                          <Plus size={12} />
                        </button>
                      </div>
                      <p className="text-sm">{price(item.price * item.quantity)}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="border-t border-line px-6 py-5">
              <div className="flex justify-between text-sm">
                <span>Subtotal</span>
                <span className="font-medium">{price(subtotal)}</span>
              </div>
              <p className="mt-1 text-xs text-muted">Delivery calculated at checkout.</p>
              <Link href="/checkout" onClick={() => setOpen(false)} className="btn-dark mt-4 w-full">
                Checkout
              </Link>
              <Link href="/cart" onClick={() => setOpen(false)} className="mt-3 block text-center text-sm link-underline">
                View bag
              </Link>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

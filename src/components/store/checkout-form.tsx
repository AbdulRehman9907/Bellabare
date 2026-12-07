"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Lock, Tag, X } from "lucide-react";
import { useCart } from "./cart";
import { useStoreInfo } from "./store-context";
import { checkCoupon, placeOrder } from "@/app/(store)/actions";
import { couponDiscount, shippingFee as deliveryFee } from "@/lib/pricing";
import { thumbUrl } from "@/lib/utils";

type User = { name: string; email: string; phone: string; address: string; city: string; postalCode: string } | null;
type Applied = { code: string; type: string; value: number; maxDiscount: number; freeShipping: boolean; label: string } | null;

const CITIES = ["Lahore", "Karachi", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar", "Quetta", "Sialkot", "Gujranwala", "Hyderabad"];

export function CheckoutForm({ user, note }: { user: User; note: string }) {
  const { items, subtotal, clear, ready, reprice, refreshPrices } = useCart();
  const { price, shippingFee, freeShippingOver } = useStoreInfo();
  const [error, setError] = useState("");
  const [placed, setPlaced] = useState(false);
  const [pending, startTransition] = useTransition();
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<Applied>(null);
  const [couponMsg, setCouponMsg] = useState("");
  const [checking, startCheck] = useTransition();
  const router = useRouter();

  // Preview only — the server recalculates every number when the order is placed
  // Worked out again whenever the bag changes, the same way the server does
  const discount = coupon ? couponDiscount(coupon, subtotal).discount : 0;
  const afterDiscount = subtotal - discount;
  const shipping = deliveryFee(afterDiscount, shippingFee, freeShippingOver, coupon?.freeShipping);
  const total = afterDiscount + shipping;

  // Today's prices, in case a sale or deal ended since things were added to the bag
  useEffect(() => {
    if (ready) refreshPrices();
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <div className="min-h-[50vh]" />;
  if (placed) return <div className="mx-auto max-w-xl px-4 py-24 text-center"><p className="font-serif text-4xl">Confirming your order…</p></div>;
  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <p className="font-serif text-4xl">Your bag is empty</p>
        <Link href="/shop" className="btn-dark mt-6">Continue shopping</Link>
      </div>
    );
  }

  function applyCoupon() {
    setCouponMsg("");
    startCheck(async () => {
      const res = await checkCoupon({ code: couponInput, subtotal });
      if (res.ok) {
        setCoupon(res);
        setCouponInput("");
      } else setCouponMsg(res.message);
    });
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError("");
    startTransition(async () => {
      const res = await placeOrder({
        name: String(f.get("name")),
        email: String(f.get("email")),
        phone: String(f.get("phone")),
        address: String(f.get("address")),
        city: String(f.get("city")),
        postalCode: String(f.get("postalCode") || ""),
        notes: String(f.get("notes") || ""),
        couponCode: coupon?.code ?? "",
        expectedTotal: total,
        items: items.map((i) => ({ productId: i.productId, size: i.size, color: i.color, quantity: i.quantity })),
      });
      if (res.ok) {
        setPlaced(true);
        router.push(`/order/${res.id}`);
        clear();
      } else {
        if (res.prices) {
          reprice(res.prices);
          router.refresh(); // picks up a changed delivery fee too
        }
        setError(res.message);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-10 md:px-8 md:py-12">
      <div className="flex items-end justify-between gap-4">
        <h1 className="font-serif text-5xl">Checkout</h1>
        <p className="flex items-center gap-1.5 text-xs text-muted"><Lock size={12} /> Secure checkout</p>
      </div>
      {error && <p role="alert" className="mt-6 rounded-lg border border-wine/30 bg-wine/5 p-4 text-sm text-wine">{error}</p>}

      <form onSubmit={onSubmit} className="mt-8 grid gap-12 md:grid-cols-[1fr_400px]">
        <div className="space-y-10">
          {!user && (
            <p className="rounded-lg border border-line bg-white p-4 text-sm">
              Have an account? <Link href="/account/login?next=/checkout" className="link-underline font-medium">Sign in</Link> for faster checkout and order history.
            </p>
          )}
          <section>
            <p className="label mb-4">Contact</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="sm:col-span-2"><span className="mb-1.5 block text-xs font-medium">Full name *</span>
                <input name="name" required maxLength={80} autoComplete="name" defaultValue={user?.name} className="field" /></label>
              <label><span className="mb-1.5 block text-xs font-medium">Email *</span>
                <input name="email" type="email" required autoComplete="email" defaultValue={user?.email} readOnly={!!user} className="field read-only:bg-sand/40" /></label>
              <label><span className="mb-1.5 block text-xs font-medium">Mobile number *</span>
                <input name="phone" required inputMode="tel" autoComplete="tel" placeholder="03XX XXXXXXX" pattern="^(\+92|0)3[0-9 \-]{9,12}$" title="Pakistani mobile number, e.g. 03001234567" defaultValue={user?.phone} className="field" /></label>
            </div>
          </section>
          <section>
            <p className="label mb-4">Delivery address</p>
            <div className="grid gap-4 sm:grid-cols-6">
              <label className="sm:col-span-6"><span className="mb-1.5 block text-xs font-medium">House, street, area *</span>
                <input name="address" required maxLength={300} autoComplete="street-address" defaultValue={user?.address} className="field" /></label>
              <label className="sm:col-span-4"><span className="mb-1.5 block text-xs font-medium">City *</span>
                <input name="city" required maxLength={60} list="cities" autoComplete="address-level2" defaultValue={user?.city} className="field" />
                <datalist id="cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist></label>
              <label className="sm:col-span-2"><span className="mb-1.5 block text-xs font-medium">Postal code</span>
                <input name="postalCode" maxLength={12} inputMode="numeric" autoComplete="postal-code" defaultValue={user?.postalCode} className="field" /></label>
              <label className="sm:col-span-6"><span className="mb-1.5 block text-xs font-medium">Delivery notes</span>
                <textarea name="notes" rows={2} maxLength={500} placeholder="Landmark, preferred time…" className="field" /></label>
            </div>
          </section>
          <section>
            <p className="label mb-4">Payment</p>
            <div className="flex items-center gap-3 rounded-lg border border-ink bg-white p-4 text-sm">
              <span className="flex h-4 w-4 items-center justify-center rounded-full border border-ink"><span className="h-2 w-2 rounded-full bg-ink" /></span>
              Cash on delivery
              <span className="ml-auto text-xs text-muted">Pay when it arrives</span>
            </div>
            {note && <p className="mt-2 text-xs text-muted">{note}</p>}
          </section>
        </div>

        <aside className="h-fit rounded-lg border border-line bg-white p-6 md:sticky md:top-24">
          <p className="font-serif text-2xl">Order summary</p>
          <ul className="mt-5 max-h-72 divide-y divide-line overflow-y-auto">
            {items.map((i) => (
              <li key={i.key} className="flex gap-3 py-3">
                <div className="relative w-14 shrink-0 bg-sand">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumbUrl(i.image)} alt="" className="aspect-[4/5] w-full object-cover" />
                  <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-[10px] text-paper">{i.quantity}</span>
                </div>
                <div className="flex-1 text-sm">
                  <p className="leading-snug">{i.name}</p>
                  <p className="text-xs text-muted">{[i.color, i.size].filter(Boolean).join(" / ")}</p>
                </div>
                <p className="text-sm">{price(i.price * i.quantity)}</p>
              </li>
            ))}
          </ul>

          <div className="mt-4 border-t border-line pt-4">
            {coupon ? (
              <div className="flex items-center justify-between bg-olive/10 px-3 py-2 text-sm text-olive">
                <span className="flex items-center gap-2"><Tag size={14} /> <strong>{coupon.code}</strong> · {coupon.label}</span>
                <button type="button" onClick={() => setCoupon(null)} aria-label="Remove code"><X size={14} /></button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyCoupon(); } }}
                  placeholder="Discount code"
                  maxLength={40}
                  className="field h-10 uppercase placeholder:normal-case"
                />
                <button type="button" onClick={applyCoupon} disabled={checking || !couponInput} className="btn-light h-10 px-4">{checking ? "…" : "Apply"}</button>
              </div>
            )}
            {couponMsg && <p className="mt-2 text-xs text-wine">{couponMsg}</p>}
          </div>

          <dl className="mt-4 space-y-2.5 border-t border-line pt-4 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{price(subtotal)}</dd></div>
            {discount > 0 && <div className="flex justify-between text-olive"><dt>Discount</dt><dd>−{price(discount)}</dd></div>}
            <div className="flex justify-between"><dt>Delivery</dt><dd>{shipping === 0 ? "Free" : price(shipping)}</dd></div>
            <div className="flex justify-between border-t border-line pt-3 text-base font-medium"><dt>Total</dt><dd>{price(total)}</dd></div>
          </dl>
          <button disabled={pending} className="btn-dark mt-6 h-12 w-full">{pending ? "Placing order…" : `Place order, ${price(total)}`}</button>
          <p className="mt-3 text-center text-[11px] leading-relaxed text-muted">
            By placing your order you agree to our <Link href="/policies/terms" className="underline">terms</Link> and <Link href="/policies/returns" className="underline">returns policy</Link>.
          </p>
        </aside>
      </form>
    </div>
  );
}

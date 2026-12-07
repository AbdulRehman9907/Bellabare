"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { ArrowLeft, Minus, Plus, Search, X } from "lucide-react";
import { createManualOrder } from "@/app/admin/ops-actions";
import { shippingFee } from "@/lib/pricing";
import { formatPrice, thumbUrl } from "@/lib/utils";
import { Field } from "./form-bits";

type P = { id: string; name: string; price: number; stock: number; image: string; sizes: string[]; colors: string[] };
type Line = { key: string; productId: string; size: string; color: string; quantity: number };

export function ManualOrderForm({ products, settings }: { products: P[]; settings: { currency: string; shippingFee: number; freeShippingOver: number } }) {
  const [lines, setLines] = useState<Line[]>([]);
  const [q, setQ] = useState("");
  const [discount, setDiscount] = useState(0);
  const [waive, setWaive] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const price = (n: number) => formatPrice(n, settings.currency);
  const byId = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])), [products]);

  const matches = q.trim().length > 1 ? products.filter((p) => p.name.toLowerCase().includes(q.toLowerCase())).slice(0, 6) : [];
  const subtotal = lines.reduce((a, l) => a + (byId[l.productId]?.price ?? 0) * l.quantity, 0);
  const d = Math.min(discount, subtotal);
  const shipping = shippingFee(subtotal - d, settings.shippingFee, settings.freeShippingOver, waive);

  function addProduct(p: P) {
    setLines((ls) => [...ls, { key: `${p.id}-${Date.now()}`, productId: p.id, size: p.sizes[0] ?? "", color: p.colors[0] ?? "", quantity: 1 }]);
    setQ("");
  }
  const update = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError("");
    start(async () => {
      const res = await createManualOrder({
        name: String(f.get("name")), email: String(f.get("email")), phone: String(f.get("phone")),
        address: String(f.get("address")), city: String(f.get("city")), notes: String(f.get("notes") || ""),
        discount: d, waiveShipping: waive,
        items: lines.map((l) => ({ productId: l.productId, size: l.size, color: l.color, quantity: l.quantity })),
      });
      if (res.ok) router.push(`/admin/orders/${res.id}`);
      else setError(res.message);
    });
  }

  return (
    <form onSubmit={submit}>
      <Link href="/admin/orders" className="flex items-center gap-1 text-xs text-muted hover:text-ink"><ArrowLeft size={13} /> Orders</Link>
      <h1 className="mb-1 mt-2 text-2xl font-medium tracking-tight">New order</h1>
      <p className="mb-6 text-sm text-muted">For orders taken by phone, WhatsApp or Instagram. Prices come from the catalogue; stock is reserved immediately.</p>
      {error && <p className="mb-4 border border-wine/30 bg-wine/5 px-4 py-3 text-sm text-wine">{error}</p>}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <section className="rounded-lg border border-line bg-white">
            <h2 className="border-b border-line px-5 py-4 text-sm font-medium">Products</h2>
            <div className="relative p-5">
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products to add…" className="field pl-9" />
              </div>
              {matches.length > 0 && (
                <ul className="absolute inset-x-5 z-10 mt-1 rounded-lg border border-line bg-white shadow-[0_8px_30px_rgba(0,0,0,0.08)]">
                  {matches.map((p) => (
                    <li key={p.id}>
                      <button type="button" disabled={p.stock === 0} onClick={() => addProduct(p)} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-paper disabled:opacity-40">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={thumbUrl(p.image)} alt="" className="h-10 w-8 bg-sand object-cover" />
                        <span className="flex-1">{p.name}</span>
                        <span className="text-xs text-muted">{p.stock} in stock</span>
                        <span>{price(p.price)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {lines.length === 0 ? (
              <p className="px-5 pb-6 text-sm text-muted">No products added yet.</p>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {lines.map((l) => {
                  const p = byId[l.productId];
                  return (
                    <li key={l.key} className="flex flex-wrap items-center gap-3 px-5 py-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={thumbUrl(p.image)} alt="" className="h-14 w-11 bg-sand object-cover" />
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="font-medium">{p.name}</p>
                        <div className="mt-1 flex gap-2">
                          {p.sizes.length > 0 && <select value={l.size} onChange={(e) => update(l.key, { size: e.target.value })} className="field h-8 w-auto text-xs">{p.sizes.map((s) => <option key={s}>{s}</option>)}</select>}
                          {p.colors.length > 0 && <select value={l.color} onChange={(e) => update(l.key, { color: e.target.value })} className="field h-8 w-auto text-xs">{p.colors.map((c) => <option key={c}>{c}</option>)}</select>}
                        </div>
                      </div>
                      <div className="flex items-center border border-line">
                        <button type="button" className="p-2" onClick={() => update(l.key, { quantity: Math.max(1, l.quantity - 1) })}><Minus size={12} /></button>
                        <span className="w-6 text-center text-sm">{l.quantity}</span>
                        <button type="button" className="p-2" onClick={() => update(l.key, { quantity: Math.min(p.stock, l.quantity + 1) })}><Plus size={12} /></button>
                      </div>
                      <p className="w-24 text-right text-sm">{price(p.price * l.quantity)}</p>
                      <button type="button" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="p-1 text-muted hover:text-wine"><X size={15} /></button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-lg border border-line bg-white">
            <h2 className="border-b border-line px-5 py-4 text-sm font-medium">Customer</h2>
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="Full name *"><input name="name" required maxLength={80} className="field" /></Field>
              <Field label="Mobile *"><input name="phone" required placeholder="03XXXXXXXXX" className="field" /></Field>
              <Field label="Email *" hint="Used for order updates."><input name="email" type="email" required className="field" /></Field>
              <Field label="City *"><input name="city" required maxLength={60} className="field" /></Field>
              <Field label="Address *" className="sm:col-span-2"><input name="address" required maxLength={300} className="field" /></Field>
              <Field label="Notes" className="sm:col-span-2"><input name="notes" maxLength={500} placeholder="e.g. Ordered via Instagram DM" className="field" /></Field>
            </div>
          </section>
        </div>

        <aside className="h-fit rounded-lg border border-line bg-white p-5 lg:sticky lg:top-6">
          <h2 className="text-sm font-medium">Summary</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{price(subtotal)}</dd></div>
            <div className="flex items-center justify-between gap-3"><dt>Discount</dt><dd><input type="number" min={0} value={discount || ""} onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))} placeholder="0" className="field h-8 w-28 text-right" /></dd></div>
            <div className="flex items-center justify-between"><dt>Delivery</dt><dd>{shipping ? price(shipping) : "Free"}</dd></div>
            <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={waive} onChange={(e) => setWaive(e.target.checked)} className="accent-[#1c1a17]" /> Waive delivery fee</label>
            <div className="flex justify-between border-t border-line pt-3 text-base font-medium"><dt>Total</dt><dd>{price(subtotal - d + shipping)}</dd></div>
          </dl>
          <button disabled={pending || lines.length === 0} className="btn-dark mt-5 h-11 w-full">{pending ? "Creating…" : "Create confirmed order"}</button>
        </aside>
      </div>
    </form>
  );
}

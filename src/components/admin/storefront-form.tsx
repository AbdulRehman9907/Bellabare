"use client";

import { startTransition, useActionState, useEffect, useState, useTransition } from "react";
import { ExternalLink, ImagePlus } from "lucide-react";
import { saveStorefront } from "@/app/admin/ops-actions";
import { uploadImages } from "@/app/admin/actions";
import { uploadPhotos } from "@/lib/shrink-image";
import type { Storefront } from "@/lib/settings";
import { useToast } from "../toast";
import { TEXT_SECTIONS, type TextKey } from "@/lib/home-text";
import { Field } from "./form-bits";

function Section({ title, desc, children, aside }: { title: string; desc?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-white">
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div>
          <h2 className="text-sm font-medium">{title}</h2>
          {desc && <p className="mt-0.5 text-xs text-muted">{desc}</p>}
        </div>
        {aside}
      </div>
      <div className="grid gap-4 p-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function ImageField({ name, label, initial }: { name: string; label: string; initial: string }) {
  const [url, setUrl] = useState(initial);
  const [busy, start] = useTransition();
  const [err, setErr] = useState("");
  return (
    <div className="sm:col-span-2">
      <span className="mb-1.5 block text-xs font-medium">{label}</span>
      <input type="hidden" name={name} value={url} />
      <div className="flex items-center gap-3">
        <div className="h-16 w-14 shrink-0 bg-sand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {url && <img src={url} alt="" className="h-full w-full object-cover" />}
        </div>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Image URL or upload →" className="field h-9 flex-1" />
        <label className="btn-light h-9 cursor-pointer px-3">
          <ImagePlus size={14} /> {busy ? "…" : "Upload"}
          <input type="file" accept="image/*" hidden onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            start(async () => {
              const res = await uploadPhotos([file], uploadImages);
              if (res.urls[0]) setUrl(res.urls[0]);
              setErr(res.error ?? "");
            });
          }} />
        </label>
      </div>
      {err && <p className="mt-1 text-xs text-wine">{err}</p>}
    </div>
  );
}

export function StorefrontForm({ sf, products, canDeal }: { sf: Storefront; products: { id: string; name: string; price: number }[]; canDeal: boolean }) {
  const [state, action, pending] = useActionState(saveStorefront, null);
  const { toast } = useToast();
  const [dealOn, setDealOn] = useState(sf.deal.active);
  useEffect(() => {
    if (state?.ok) toast(state.message ?? "Saved");
    if (state?.error) toast(state.error, { tone: "error" });
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  const toLocal = (iso: string) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");

  return (
    <form
      // Sent by hand because React clears a form after an action, which would lose edits when there's an error
      onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}
      className="space-y-4 pb-40 lg:pb-24"
    >
      <Section title="Promo bar" desc="The thin strip at the very top of every page."
        aside={<label className="flex items-center gap-2 text-xs">Show<input type="checkbox" name="promo_show" defaultChecked={sf.promoBar.show} className="h-4 w-4 accent-[#1c1a17]" /></label>}>
        <Field label="Message" hint="A free delivery amount here always follows “Free delivery over” in Settings." className="sm:col-span-2"><input name="promo_text" maxLength={140} defaultValue={sf.promoBar.text} className="field" /></Field>
        <Field label="Copyable code (optional)" hint="Shown as a button visitors can tap to copy."><input name="promo_code" maxLength={40} defaultValue={sf.promoBar.code} className="field font-mono uppercase" /></Field>
      </Section>

      <Section title="Hero" desc="The first thing visitors see.">
        <Field label="Headline" className="sm:col-span-2"><input name="hero_headline" maxLength={100} required defaultValue={sf.hero.headline} className="field" /></Field>
        <Field label="Description" className="sm:col-span-2"><textarea name="hero_desc" rows={2} maxLength={300} defaultValue={sf.hero.desc} className="field" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Main button" hint="Leave empty to hide it"><input name="hero_ctaText" maxLength={30} defaultValue={sf.hero.ctaText} className="field" /></Field>
          <Field label="Links to"><input name="hero_ctaHref" maxLength={200} defaultValue={sf.hero.ctaHref} className="field" /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Second button" hint="Leave empty to hide it"><input name="hero_secondaryText" maxLength={30} defaultValue={sf.hero.secondaryText} className="field" /></Field>
          <Field label="Links to"><input name="hero_secondaryHref" maxLength={200} defaultValue={sf.hero.secondaryHref} className="field" /></Field>
        </div>
        <ImageField name="hero_image" label="Hero image (leave empty to use a featured product)" initial={sf.hero.image} />
        <Field label="Image description (for screen readers)" className="sm:col-span-2"><input name="hero_imageAlt" maxLength={120} defaultValue={sf.hero.imageAlt} className="field" /></Field>
      </Section>

      <Section title="Deal of the day" desc={canDeal ? "Sold at this price only while live — checkout enforces it on the server." : "The deal sets a price, so only an admin can change it. The button text is yours to edit."}
        aside={<label className="flex items-center gap-2 text-xs">Live<input type="checkbox" name="deal_active" checked={dealOn} disabled={!canDeal} onChange={(e) => setDealOn(e.target.checked)} className="h-4 w-4 accent-[#1c1a17]" /></label>}>
        <Field label="Product" className="sm:col-span-2">
          <select name="deal_productId" defaultValue={sf.deal.productId} className="field" disabled={!dealOn || !canDeal}>
            <option value="">Choose…</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name} — normally {p.price.toLocaleString()}</option>)}
          </select>
        </Field>
        <Field label="Deal price"><input name="deal_price" type="number" min={1} defaultValue={sf.deal.price || ""} disabled={!dealOn || !canDeal} className="field" /></Field>
        <Field label="Ends" hint="Empty = runs until you turn it off"><input name="deal_endsAt" type="datetime-local" defaultValue={toLocal(sf.deal.endsAt)} disabled={!dealOn || !canDeal} className="field" /></Field>
        <Field label="Label" className="sm:col-span-2"><input name="deal_title" maxLength={60} defaultValue={sf.deal.title} disabled={!dealOn || !canDeal} className="field" /></Field>
        <Field label="Button" className="sm:col-span-2"><input name="dealButton" maxLength={30} defaultValue={sf.dealButton} className="field" /></Field>
        {!dealOn && <><input type="hidden" name="deal_productId" value={sf.deal.productId} /><input type="hidden" name="deal_price" value={sf.deal.price} /></>}
      </Section>

      <Section title="Promo banners" desc="Two side-by-side cards below the bestsellers."
        aside={<label className="flex items-center gap-2 text-xs">Show<input type="checkbox" name="showBanners" defaultChecked={sf.showBanners} className="h-4 w-4 accent-[#1c1a17]" /></label>}>
        {[0, 1].map((i) => {
          const b = sf.banners[i] ?? { eyebrow: "", title: "", desc: "", image: "", href: "/shop", button: "" };
          return (
            <div key={i} className="space-y-3 border border-line p-4">
              <p className="label text-muted">Banner {i + 1}</p>
              <Field label="Small label"><input name={`b${i}_eyebrow`} maxLength={60} defaultValue={b.eyebrow} className="field h-9" /></Field>
              <Field label="Title" hint="Leave empty to hide this banner"><input name={`b${i}_title`} maxLength={80} defaultValue={b.title} className="field h-9" /></Field>
              <Field label="Text"><input name={`b${i}_desc`} maxLength={160} defaultValue={b.desc} className="field h-9" /></Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Button"><input name={`b${i}_button`} maxLength={30} defaultValue={b.button} className="field h-9" /></Field>
                <Field label="Link"><input name={`b${i}_href`} maxLength={200} defaultValue={b.href} className="field h-9" /></Field>
              </div>
              <div className="grid"><ImageField name={`b${i}_image`} label="Image" initial={b.image} /></div>
            </div>
          );
        })}
      </Section>

      <Section title="Sizes shown" desc="The sizes in the dark size block. Leave a box empty to show every size you have in stock."
        aside={<label className="flex items-center gap-2 text-xs">Show<input type="checkbox" name="sizeRun_show" defaultChecked={sf.sizeRun.show} className="h-4 w-4 accent-[#1c1a17]" /></label>}>
        <Field label="Bra sizes" hint="Comma separated, in the order you want, like 32B,34B,34C"><input name="sizeRun_bras" maxLength={300} defaultValue={sf.sizeRun.bras} placeholder="Automatic from stock" className="field" /></Field>
        <Field label="Other sizes" hint="Comma separated, like XS,S,M,L,XL"><input name="sizeRun_letters" maxLength={300} defaultValue={sf.sizeRun.letters} placeholder="Automatic from stock" className="field" /></Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="sizeRun_satin" defaultChecked={sf.sizeRun.satin} className="h-4 w-4 accent-[#1c1a17]" /> Moving fabric background</label>
      </Section>

      <Section title="WhatsApp button" desc="A Chat on WhatsApp button in the corner of your store. Customers tap it to message you."
        aside={<label className="flex items-center gap-2 text-xs">Show<input type="checkbox" name="wa_show" defaultChecked={sf.whatsapp.show} className="h-4 w-4 accent-[#1c1a17]" /></label>}>
        <Field label="WhatsApp number" hint="Like 03001234567 or +923001234567"><input name="wa_number" inputMode="tel" maxLength={20} defaultValue={sf.whatsapp.number ? `+${sf.whatsapp.number}` : ""} className="field" /></Field>
        <Field label="First message" hint="Typed in for the customer, who can change it before sending."><input name="wa_message" maxLength={200} defaultValue={sf.whatsapp.message} className="field" /></Field>
      </Section>

      <Section title="Trust strip" desc="Four short promises shown under the sizes.">
        {[0, 1, 2, 3].map((i) => (
          <Field key={i} label={`Point ${i + 1}`}><input name={`trust${i}`} maxLength={60} defaultValue={sf.trust[i] ?? ""} className="field" /></Field>
        ))}
      </Section>

      {TEXT_SECTIONS.map((section) => (
        <Section key={section.title} title={section.title} desc={section.desc}>
          {Object.entries(section.lines).map(([key, l]) => (
            <Field key={key} label={l.label} className={l.long ? "sm:col-span-2" : undefined}
              hint={l.optional ? "Leave empty to hide it" : l.web ? "A page on your store, like /shop, or a full address starting with https://" : l.link ? "A page on your store, like /shop" : undefined}>
              {l.long
                ? <textarea name={`text_${key}`} rows={2} maxLength={l.max} defaultValue={sf.text[key as TextKey]} className="field" />
                : <input name={`text_${key}`} maxLength={l.max} defaultValue={sf.text[key as TextKey]} className="field" />}
            </Field>
          ))}
        </Section>
      ))}

      <div className="fixed inset-x-0 bottom-[calc(62px+env(safe-area-inset-bottom))] z-20 border-t border-line bg-white/95 backdrop-blur lg:bottom-0 lg:left-60">
        <div className="mx-auto flex max-w-[1280px] items-center justify-end gap-3 px-4 py-3 md:px-8">
          <a href="/" target="_blank" className="btn-light h-10 px-4"><ExternalLink size={14} /> Preview store</a>
          <button disabled={pending} className="btn-dark h-10">{pending ? "Publishing…" : "Publish changes"}</button>
        </div>
      </div>
    </form>
  );
}

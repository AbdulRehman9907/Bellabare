"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useRef, useState, useTransition } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, ImagePlus, Link2, Plus, Star, Trash2, X } from "lucide-react";
import { deleteProduct, saveProduct, uploadImages } from "@/app/admin/actions";
import { askConfirm } from "@/components/admin/confirm";
import { uploadPhotos } from "@/lib/shrink-image";
import { slugify, type Color, thumbUrl } from "@/lib/utils";

type Category = { id: string; name: string };
type Initial = {
  id?: string;
  name: string;
  slug: string;
  description: string;
  details: string;
  price: number | "";
  compareAt: number | "";
  sku: string;
  stock: number | "";
  costPrice?: number | "";
  sizes: string;
  colors: Color[];
  images: string[];
  featured: boolean;
  active: boolean;
  categoryId: string;
};

const MAX_IMAGES = 12;

const SIZE_PRESETS = {
  Apparel: "XS,S,M,L,XL,XXL",
  Bras: "32B,34B,34C,36B,36C,36D,38C,38D",
  "One size": "One Size",
  "No sizes": "",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-white">
      <h2 className="border-b border-line px-5 py-4 text-sm font-medium">{title}</h2>
      <div className="space-y-4 p-5">{children}</div>
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function ProductForm({ initial, categories, showCost = false, canPrice = true, canDelete = false }: { initial: Initial; categories: Category[]; showCost?: boolean; canPrice?: boolean; canDelete?: boolean }) {
  const [state, action, saving] = useActionState(saveProduct, null);
  const router = useRouter();
  const [deleting, startDelete] = useTransition();
  const [name, setName] = useState(initial.name);
  const [slug, setSlug] = useState(initial.slug);
  const [slugTouched, setSlugTouched] = useState(!!initial.id);
  const [images, setImages] = useState<string[]>(initial.images);
  const [colors, setColors] = useState<Color[]>(initial.colors);
  const [sizes, setSizes] = useState(initial.sizes);
  const [uploadError, setUploadError] = useState("");
  const [uploading, startUpload] = useTransition();
  const [urlInput, setUrlInput] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files);
    setUploadError("");
    startUpload(async () => {
      const res = await uploadPhotos(list.slice(0, Math.max(0, MAX_IMAGES - images.length)), uploadImages);
      setImages((prev) => [...prev, ...res.urls].slice(0, MAX_IMAGES));
      if (list.length > MAX_IMAGES - images.length) setUploadError(`A product can have up to ${MAX_IMAGES} photos.`);
      if (res.error) setUploadError(res.error);
      if (fileRef.current) fileRef.current.value = "";
    });
  }

  // Swaps two photos, for the left and right arrows
  const move = (i: number, j: number) =>
    setImages((p) => {
      const n = [...p];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  return (
    <form action={action} data-keep={!!state?.error}>
      <input type="hidden" name="id" value={initial.id ?? ""} />
      <input type="hidden" name="images" value={JSON.stringify(images)} />
      <input type="hidden" name="colors" value={JSON.stringify(colors)} />

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link href="/admin/products" className="flex items-center gap-1 text-xs text-muted hover:text-ink"><ArrowLeft size={13} /> Products</Link>
          <h1 className="mt-2 text-2xl font-medium tracking-tight">{initial.id ? `Edit ${initial.name}` : "New product"}</h1>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/products" className="btn-light h-10">Cancel</Link>
          <button disabled={saving || uploading} className="btn-dark h-10">{saving ? "Saving…" : "Save product"}</button>
        </div>
      </div>

      {state?.error && <p className="mb-4 border border-wine/30 bg-wine/5 px-4 py-3 text-sm text-wine">{state.error}</p>}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Section title="Basic information">
            <Field label="Product name *">
              <input
                name="name"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!slugTouched) setSlug(slugify(e.target.value));
                }}
                className="field"
              />
            </Field>
            <Field label="URL slug" hint={`/product/${slug || "…"}`}>
              <input name="slug" value={slug} onChange={(e) => { setSlug(e.target.value); setSlugTouched(true); }} className="field" />
            </Field>
            <Field label="Description">
              <textarea name="description" rows={4} defaultValue={initial.description} className="field" />
            </Field>
            <Field label="Details & fabric" hint="One bullet point per line">
              <textarea name="details" rows={4} defaultValue={initial.details} className="field font-mono text-[13px]" />
            </Field>
          </Section>

          <Section title="Images">
            <p className="-mt-1 text-xs text-muted">Up to {MAX_IMAGES} photos. The first is the main photo, and the second shows when a shopper hovers the product. Use the arrows to change the order.</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              {images.map((src, i) => (
                <div key={src + i} className="group relative bg-sand">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumbUrl(src)} alt="" className="aspect-[4/5] w-full object-cover" />
                  {i === 0 && <span className="label absolute left-1.5 top-1.5 bg-white px-1.5 py-0.5 text-[9px]">Main</span>}
                  {/* Always shown on phones (no hover there); on computers they appear on hover */}
                  <div className="absolute inset-x-1 bottom-1 flex items-center justify-between gap-1 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                    <div className="flex gap-1">
                      {i > 0 && (
                        <button type="button" title="Move left" aria-label="Move photo left" onClick={() => move(i, i - 1)} className="rounded-sm bg-white p-1.5 shadow-sm">
                          <ChevronLeft size={14} />
                        </button>
                      )}
                      {i < images.length - 1 && (
                        <button type="button" title="Move right" aria-label="Move photo right" onClick={() => move(i, i + 1)} className="rounded-sm bg-white p-1.5 shadow-sm">
                          <ChevronRight size={14} />
                        </button>
                      )}
                    </div>
                    <div className="flex gap-1">
                      {i > 0 && (
                        <button type="button" title="Make main photo" aria-label="Make main photo" onClick={() => setImages((p) => [p[i], ...p.filter((_, j) => j !== i)])} className="rounded-sm bg-white p-1.5 shadow-sm">
                          <Star size={14} />
                        </button>
                      )}
                      <button type="button" title="Remove" aria-label="Remove photo" onClick={() => setImages((p) => p.filter((_, j) => j !== i))} className="rounded-sm bg-white p-1.5 text-wine shadow-sm">
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              {images.length < MAX_IMAGES && <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="flex aspect-[4/5] flex-col items-center justify-center gap-2 border border-dashed border-line text-xs text-muted hover:border-ink hover:text-ink"
              >
                <ImagePlus size={20} strokeWidth={1.5} />
                {uploading ? "Uploading…" : images.length ? "Add photos" : "Upload photos"}
              </button>}
            </div>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />
            {uploadError && <p className="text-xs text-wine">{uploadError}</p>}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Link2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input value={urlInput} onChange={(e) => setUrlInput(e.target.value)} placeholder="…or paste an image URL" className="field h-9 pl-8" />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (urlInput.trim()) setImages((p) => [...p, urlInput.trim()].slice(0, MAX_IMAGES));
                  setUrlInput("");
                }}
                className="btn-light h-9 px-4"
              >
                Add
              </button>
            </div>
          </Section>

          <Section title="Variants">
            <Field label="Sizes" hint="Comma separated. Leave empty if the product has no sizes.">
              <input name="sizes" value={sizes} onChange={(e) => setSizes(e.target.value)} className="field" placeholder="S,M,L" />
            </Field>
            <div className="flex flex-wrap gap-2">
              {Object.entries(SIZE_PRESETS).map(([label, v]) => (
                <button key={label} type="button" onClick={() => setSizes(v)} className="border border-line px-2.5 py-1 text-xs hover:border-ink">
                  {label}
                </button>
              ))}
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium">Colours</span>
              <div className="space-y-2">
                {colors.map((c, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      type="color"
                      value={c.hex}
                      onChange={(e) => setColors((p) => p.map((x, j) => (j === i ? { ...x, hex: e.target.value } : x)))}
                      className="h-9 w-10 cursor-pointer rounded-md border border-line bg-white p-0.5"
                    />
                    <input
                      value={c.name}
                      placeholder="Colour name"
                      onChange={(e) => setColors((p) => p.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                      className="field h-9 flex-1"
                    />
                    <button type="button" onClick={() => setColors((p) => p.filter((_, j) => j !== i))} className="p-2 text-muted hover:text-wine">
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" onClick={() => setColors((p) => [...p, { name: "", hex: "#d2b39a" }])} className="mt-2 flex items-center gap-1 text-sm hover:text-wine">
                <Plus size={14} /> Add colour
              </button>
            </div>
          </Section>
        </div>

        <div className="space-y-4">
          <Section title="Visibility">
            <label className="flex items-center justify-between text-sm">
              Visible in store
              <input type="checkbox" name="active" defaultChecked={initial.active} className="h-4 w-4 accent-[#1c1a17]" />
            </label>
            <label className="flex items-center justify-between text-sm">
              Featured on home page
              <input type="checkbox" name="featured" defaultChecked={initial.featured} className="h-4 w-4 accent-[#1c1a17]" />
            </label>
          </Section>

          <Section title="Organisation">
            <Field label="Category *">
              <select name="categoryId" required defaultValue={initial.categoryId} className="field">
                <option value="" disabled>Select…</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="SKU">
              <input name="sku" defaultValue={initial.sku} className="field" />
            </Field>
          </Section>

          <Section title="Pricing & stock">
            <Field label="Price *" hint={canPrice ? undefined : "Only an admin can change prices."}>
              <input name="price" type="number" min={1} required readOnly={!canPrice} defaultValue={initial.price} className={canPrice ? "field" : "field bg-sand text-muted"} />
            </Field>
            <Field label="Compare-at price" hint="Original price. Set higher than price to show a sale.">
              <input name="compareAt" type="number" min={0} readOnly={!canPrice} defaultValue={initial.compareAt} className={canPrice ? "field" : "field bg-sand text-muted"} />
            </Field>
            {showCost && (
              <Field label="Cost price" hint="What you pay per unit. Only super admins see this; used for profit.">
                <input name="costPrice" type="number" min={0} defaultValue={initial.costPrice ?? ""} className="field" />
              </Field>
            )}
            <Field label="Stock quantity">
              <input name="stock" type="number" min={0} defaultValue={initial.stock} className="field" />
            </Field>
          </Section>

          {initial.id && canDelete && (
            <Section title="Delete product">
              <p className="text-xs text-muted">Removes it from the store for good. Past orders keep their line items. To hide it for a while instead, untick Visible in store.</p>
              <button
                type="button"
                disabled={deleting || saving}
                onClick={async () => {
                  if (!(await askConfirm(`Delete “${initial.name}”? This can’t be undone.`))) return;
                  startDelete(async () => {
                    await deleteProduct(initial.id!);
                    router.replace("/admin/products");
                  });
                }}
                className="btn-light h-10 w-full border-wine/40 text-wine hover:border-wine"
              >
                <Trash2 size={15} /> {deleting ? "Deleting…" : "Delete product"}
              </button>
            </Section>
          )}
        </div>
      </div>
    </form>
  );
}

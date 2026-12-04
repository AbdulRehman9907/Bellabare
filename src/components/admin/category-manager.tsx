"use client";

import { askConfirm } from "@/components/admin/confirm";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteCategory, moveCategory, saveCategory, toggleCategory, uploadImages } from "@/app/admin/actions";
import { uploadPhotos } from "@/lib/shrink-image";
import { cn } from "@/lib/utils";

type Cat = { id: string; name: string; slug: string; description: string; image: string; isActive: boolean; showInMenu: boolean; count: number };

function Switch({ on, label, disabled, onClick }: { on: boolean; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={onClick}
      className="flex items-center gap-2 text-xs text-muted hover:text-ink disabled:opacity-50"
    >
      <span className={cn("relative h-4 w-7 rounded-full transition-colors", on ? "bg-ink" : "bg-line")}>
        <span className={cn("absolute top-0.5 h-3 w-3 rounded-full bg-white transition-[left]", on ? "left-3.5" : "left-0.5")} />
      </span>
      {label}
    </button>
  );
}

export function CategoryManager({ categories }: { categories: Cat[] }) {
  const [editing, setEditing] = useState<Cat | null>(null);
  const [state, action, saving] = useActionState(saveCategory, null);
  const [image, setImage] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [formKey, setFormKey] = useState(0);
  const [deleteError, setDeleteError] = useState("");
  const [busy, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  // On phones the form sits under the list, so bring it into view when it is needed
  const showForm = () => setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);

  useEffect(() => {
    setImage(editing?.image ?? "");
    setFormKey((k) => k + 1);
  }, [editing]);

  useEffect(() => {
    if (state?.ok) setEditing(null);
  }, [state]);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="rounded-lg border border-line bg-white">
        {deleteError && <p className="border-b border-line bg-wine/5 px-5 py-3 text-sm text-wine">{deleteError}</p>}
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <p className="text-xs text-muted">The menu shows categories in this order. Hide a category to take it and its products off the store, and bring it back any time.</p>
          <button type="button" onClick={() => { setEditing(null); showForm(); }} className="btn-dark h-9 shrink-0 px-4 text-xs lg:hidden"><Plus size={14} /> Add</button>
        </div>
        <ul className="divide-y divide-line">
          {categories.map((c, i) => (
            <li key={c.id} className={cn("px-4 py-3 sm:flex sm:items-center sm:gap-4 sm:px-5", editing?.id === c.id && "bg-paper")}>
              <div className={cn("flex min-w-0 flex-1 items-center gap-3", !c.isActive && "opacity-60")}>
              <div className="flex flex-col">
                <button
                  disabled={busy || i === 0}
                  onClick={() => start(async () => { await moveCategory(c.id, "up"); })}
                  className="text-muted hover:text-ink disabled:opacity-30"
                  aria-label={`Move ${c.name} up`}
                >
                  <ChevronUp size={16} />
                </button>
                <button
                  disabled={busy || i === categories.length - 1}
                  onClick={() => start(async () => { await moveCategory(c.id, "down"); })}
                  className="text-muted hover:text-ink disabled:opacity-30"
                  aria-label={`Move ${c.name} down`}
                >
                  <ChevronDown size={16} />
                </button>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.image || "/ph/tee"} alt="" className="h-12 w-16 shrink-0 bg-sand object-cover" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{c.name}</p>
                <p className="text-xs text-muted">{c.count} {c.count === 1 ? "product" : "products"}{!c.isActive && ", hidden from store"}</p>
              </div>
              </div>
              <div className="mt-3 flex items-center gap-4 sm:mt-0">
              <div className="flex flex-1 flex-col gap-1.5 sm:flex-none">
                <Switch on={c.isActive} disabled={busy} label="Visible in store" onClick={() => start(async () => { await toggleCategory(c.id, "isActive"); })} />
                <Switch on={c.showInMenu && c.isActive} disabled={busy || !c.isActive} label="Show in menu" onClick={() => start(async () => { await toggleCategory(c.id, "showInMenu"); })} />
              </div>
              <button onClick={() => { setEditing(c); showForm(); }} className="p-2 text-muted hover:text-ink" title="Edit" aria-label={`Edit ${c.name}`}><Pencil size={15} /></button>
              <button
                disabled={busy}
                title="Delete"
                onClick={async () => {
                  if (!(await askConfirm(`Delete “${c.name}”?`))) return;
                  start(async () => {
                    const res = await deleteCategory(c.id);
                    setDeleteError(res?.error ?? "");
                  });
                }}
                className="p-2 text-muted hover:text-wine"
                aria-label={`Delete ${c.name}`}
              >
                <Trash2 size={15} />
              </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <form ref={formRef} key={formKey} action={action} data-keep={!!state?.error} className="h-fit rounded-lg border border-line bg-white">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-sm font-medium">{editing ? `Edit ${editing.name}` : "New category"}</h2>
          {editing && <button type="button" onClick={() => setEditing(null)} className="text-xs text-muted hover:text-ink">Cancel</button>}
        </div>
        <div className="space-y-4 p-5">
          <input type="hidden" name="id" value={editing?.id ?? ""} />
          <input type="hidden" name="image" value={image} />
          <label className="block"><span className="mb-1.5 block text-xs font-medium">Name *</span><input name="name" required defaultValue={editing?.name} className="field" /></label>
          <label className="block"><span className="mb-1.5 block text-xs font-medium">Slug</span><input name="slug" defaultValue={editing?.slug} placeholder="auto from name" className="field" /></label>
          <label className="block"><span className="mb-1.5 block text-xs font-medium">Description</span><textarea name="description" rows={2} defaultValue={editing?.description} className="field" /></label>
          <fieldset className="space-y-2">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="showInMenu" defaultChecked={editing?.showInMenu ?? true} className="mt-0.5 accent-ink" />
              <span>Show in menu</span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="isActive" defaultChecked={editing?.isActive ?? true} className="mt-0.5 accent-ink" />
              <span>Visible in store<span className="block text-xs text-muted">Turn off to hide the category and all its products from the store. Nothing is deleted.</span></span>
            </label>
          </fieldset>
          <div>
            <span className="mb-1.5 block text-xs font-medium">Image</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {image && <img src={image} alt="" className="mb-2 aspect-[4/3] w-full bg-sand object-cover" />}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                start(async () => {
                  const res = await uploadPhotos([file], uploadImages);
                  if (res.urls[0]) setImage(res.urls[0]);
                  setUploadError(res.error ?? "");
                });
              }}
              className="block w-full text-xs file:mr-3 file:border file:border-line file:bg-white file:px-3 file:py-1.5 file:text-xs"
            />
          </div>
          {uploadError && <p className="text-sm text-wine">{uploadError}</p>}
          {state?.error && <p className="text-sm text-wine">{state.error}</p>}
          {state?.ok && <p className="text-sm text-olive">{state.message}</p>}
          <button disabled={saving || busy} className="btn-dark h-10 w-full">{saving ? "Saving…" : editing ? "Update category" : "Create category"}</button>
        </div>
      </form>
    </div>
  );
}

"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { cn, thumbUrl } from "@/lib/utils";

export function ProductGallery({ images, name }: { images: string[]; name: string }) {
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  return (
    <>
      {/* Mobile: swipeable strip with dots */}
      <div className="md:hidden">
        <div
          className="no-scrollbar -mx-4 flex snap-x snap-mandatory overflow-x-auto"
          onScroll={(e) => {
            const el = e.currentTarget;
            setActive(Math.round(el.scrollLeft / el.clientWidth));
          }}
        >
          {images.map((src, i) => (
            <button key={i} onClick={() => setZoom(i)} className="w-full shrink-0 snap-center bg-sand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`${name} ${i + 1}`} className="aspect-[4/5] w-full object-cover" />
            </button>
          ))}
        </div>
        {images.length > 1 && (
          <div className="mt-3 flex justify-center gap-1.5">
            {images.map((_, i) => <span key={i} className={cn("h-1.5 rounded-full transition-all", i === active ? "w-5 bg-ink" : "w-1.5 bg-stone")} />)}
          </div>
        )}
      </div>

      {/* Desktop: editorial grid, click to zoom */}
      <div className="hidden gap-3 md:grid md:grid-cols-2">
        {images.map((src, i) => (
          <button key={i} onClick={() => setZoom(i)} className={cn("cursor-zoom-in overflow-hidden bg-sand", i === 0 && "col-span-2")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={`${name} ${i + 1}`} loading={i === 0 ? "eager" : "lazy"} className="aspect-[4/5] w-full object-cover transition-transform duration-700 hover:scale-[1.02]" />
          </button>
        ))}
      </div>

      {zoom !== null && (
        <div className="fixed inset-0 z-[60] flex flex-col bg-paper animate-[fade-in_.2s_ease-out]" role="dialog" aria-modal="true">
          <div className="flex items-center justify-between px-4 py-3">
            <p className="text-sm text-muted">{zoom + 1} / {images.length}</p>
            <button onClick={() => setZoom(null)} aria-label="Close"><X size={22} /></button>
          </div>
          <div className="flex flex-1 items-center justify-center overflow-hidden" onClick={() => setZoom(null)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={images[zoom]} alt={name} className="max-h-full max-w-full object-contain" />
          </div>
          <div className="flex justify-center gap-2 p-4">
            {images.map((src, i) => (
              <button key={i} onClick={() => setZoom(i)} className={cn("w-14 border", i === zoom ? "border-ink" : "border-transparent")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={thumbUrl(src)} alt="" className="aspect-[4/5] w-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

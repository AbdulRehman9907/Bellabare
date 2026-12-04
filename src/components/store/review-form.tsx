"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Star } from "lucide-react";
import { submitReview } from "@/app/(store)/actions";
import { cn } from "@/lib/utils";
import { Trap } from "./trap";

export function ReviewForm({ productId, userName }: { productId: string; userName: string | null }) {
  const [state, action, pending] = useActionState(submitReview, null);
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);

  if (state?.ok) return <p className="border border-olive/30 bg-olive/10 p-4 text-sm text-olive">{state.message}</p>;
  if (!open) return <button onClick={() => setOpen(true)} className="btn-light w-full">Write a review</button>;

  return (
    <form action={action} data-keep={state?.ok === false} className="space-y-4 rounded-lg border border-line bg-white p-5">
      <Trap />
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="rating" value={rating} />
      <div>
        <p className="mb-2 text-xs font-medium">Your rating</p>
        <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={`${n} star${n > 1 ? "s" : ""}`} onMouseEnter={() => setHover(n)} onClick={() => setRating(n)}>
              <Star size={24} strokeWidth={1.4} className={cn((hover || rating) >= n ? "fill-ink text-ink" : "text-ink/45")} />
            </button>
          ))}
        </div>
      </div>
      {userName ? (
        <>
          <input type="hidden" name="name" value={userName} />
          <p className="text-xs text-muted">Posting as {userName}</p>
        </>
      ) : (
        <>
          <input name="name" required maxLength={60} placeholder="Your name" className="field" />
          <p className="text-xs text-muted"><Link href="/account/login" className="link-underline">Sign in</Link> to get a “Verified buyer” badge on purchases.</p>
        </>
      )}
      <input name="title" maxLength={80} placeholder="Headline (optional)" className="field" />
      <textarea name="comment" required minLength={10} maxLength={1500} rows={4} placeholder="How was the fit, fabric and feel?" className="field" />
      {state?.message && !state.ok && <p className="text-sm text-wine">{state.message}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => setOpen(false)} className="btn-light flex-1">Cancel</button>
        <button disabled={pending || rating === 0} className="btn-dark flex-1">{pending ? "Posting…" : "Post review"}</button>
      </div>
    </form>
  );
}

"use client";

import { useActionState, useState } from "react";
import { submitReview, type ReviewFormState } from "@/lib/reviews/actions";
import { REVIEW_LIMITS } from "@/lib/reviews/validate";

const initial: ReviewFormState = { ok: false, message: "" };
const field = "w-full rounded-md border border-border-strong bg-transparent px-3 py-2 text-sm aria-[invalid=true]:border-danger";

export function ReviewForm({ productId, defaultName = "" }: { productId: string; defaultName?: string }) {
  const [state, action, pending] = useActionState(submitReview, initial);
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const err = state.fieldErrors ?? {};

  if (state.ok) return <p role="status" className="mt-6 rounded-md bg-success-soft p-3 text-sm text-success">{state.message}</p>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-6 h-10 rounded-md border border-border-strong px-4 text-sm font-medium hover:bg-surface-muted">
        Write a review
      </button>
    );
  }
  return (
    <form action={action} className="mt-6 space-y-3" noValidate>
      <input type="hidden" name="productId" value={productId} />
      {/* honeypot: hidden from people and assistive tech */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Your rating</legend>
        <div className="flex gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer text-2xl leading-none">
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="peer sr-only" aria-label={`${n} star${n > 1 ? "s" : ""}`} />
              <span className={`${n <= rating ? "text-warning" : "text-border-strong"} peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-ring`}>★</span>
            </label>
          ))}
        </div>
        {err.rating && <p className="mt-1 text-xs text-danger">{err.rating}</p>}
      </fieldset>
      <div>
        <label htmlFor="rv-name" className="mb-1 block text-sm font-medium">Name</label>
        <input id="rv-name" name="name" defaultValue={defaultName} maxLength={REVIEW_LIMITS.name} required aria-invalid={!!err.name} className={field} />
        {err.name && <p className="mt-1 text-xs text-danger">{err.name}</p>}
      </div>
      <div>
        <label htmlFor="rv-title" className="mb-1 block text-sm font-medium">Title <span className="font-normal text-muted">(optional)</span></label>
        <input id="rv-title" name="title" maxLength={REVIEW_LIMITS.title} aria-invalid={!!err.title} className={field} />
        {err.title && <p className="mt-1 text-xs text-danger">{err.title}</p>}
      </div>
      <div>
        <label htmlFor="rv-body" className="mb-1 block text-sm font-medium">Review</label>
        <textarea id="rv-body" name="body" rows={4} maxLength={REVIEW_LIMITS.body} required aria-invalid={!!err.body} className={field} />
        {err.body && <p className="mt-1 text-xs text-danger">{err.body}</p>}
      </div>
      {state.message && !state.ok && <p role="alert" className="text-sm text-danger">{state.message}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="h-10 rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground disabled:opacity-50">{pending ? "Submitting…" : "Submit review"}</button>
        <button type="button" onClick={() => setOpen(false)} className="h-10 rounded-md px-3 text-sm underline">Cancel</button>
      </div>
      <p className="text-xs text-muted">Reviews are moderated before they appear. Plain text only.</p>
    </form>
  );
}

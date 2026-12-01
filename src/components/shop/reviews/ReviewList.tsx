"use client";

import { useState } from "react";
import type { PublicReview } from "@/lib/reviews/data";
import { Stars } from "./Stars";

const PAGE = 8;

/** Plain-text list (React escapes everything; no HTML is ever injected). */
export function ReviewList({ productId, initial, total }: { productId: string; initial: PublicReview[]; total: number }) {
  const [items, setItems] = useState(initial);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(initial.length === PAGE && total > initial.length);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function load() {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(`/api/reviews?productId=${encodeURIComponent(productId)}&page=${page + 1}`);
      if (!res.ok) throw new Error();
      const j = (await res.json()) as { reviews: PublicReview[]; hasMore: boolean };
      setItems((cur) => [...cur, ...j.reviews.filter((r) => !cur.some((c) => c.id === r.id))]);
      setPage((p) => p + 1);
      setMore(j.hasMore);
    } catch {
      setErr("Could not load more reviews.");
    } finally {
      setBusy(false);
    }
  }

  if (items.length === 0) return <div />;
  return (
    <div>
      <ul className="divide-y divide-border">
        {items.map((r) => (
          <li key={r.id} className="py-5 first:pt-0">
            <div className="flex flex-wrap items-center gap-2">
              <Stars value={r.rating} size={14} />
              {r.verifiedPurchase && <span className="rounded bg-success-soft px-1.5 py-0.5 text-xs font-medium text-success">Verified purchase</span>}
            </div>
            {r.title && <h3 className="mt-1 font-medium">{r.title}</h3>}
            <p className="mt-1 whitespace-pre-line break-words text-sm">{r.body}</p>
            <p className="mt-2 text-xs text-muted">
              {r.authorName} · <time dateTime={r.createdAt}>{new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</time>
            </p>
            {r.reply && (
              <div className="mt-3 rounded-md border-l-4 border-accent bg-surface-muted p-3 text-sm">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Reply from the store</p>
                <p className="whitespace-pre-line break-words">{r.reply}</p>
              </div>
            )}
          </li>
        ))}
      </ul>
      {more && (
        <button type="button" onClick={load} disabled={busy} className="mt-4 h-10 rounded-md border border-border-strong px-4 text-sm font-medium hover:bg-surface-muted disabled:opacity-50">
          {busy ? "Loading…" : "Load more reviews"}
        </button>
      )}
      {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
    </div>
  );
}

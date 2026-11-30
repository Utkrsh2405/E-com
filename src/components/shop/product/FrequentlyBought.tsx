"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { addToCartQuoted } from "@/lib/cart/actions";
import { formatMoney } from "@/lib/markets/pricing";

/* eslint-disable @next/next/no-img-element -- admin-configured media hosts */

export type BundleItem = { productId: string; variantId: string; title: string; slug: string; image: { url: string; alt: string | null } | null; priceText: string; pricePaise: number; currency: string };

/** "Frequently bought together": add the current product + chosen companions with one click (server re-prices every line). */
export function FrequentlyBought({ items }: { items: BundleItem[] }) {
  const [picked, setPicked] = useState<Set<string>>(() => new Set(items.map((i) => i.variantId)));
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const chosen = items.filter((i) => picked.has(i.variantId));
  const total = chosen.reduce((n, i) => n + i.pricePaise, 0);

  function addAll() {
    start(async () => {
      let failed = 0;
      for (const it of chosen) {
        const r = await addToCartQuoted(it.variantId, 1);
        if (!r.ok) failed++;
      }
      setMsg(failed ? `${chosen.length - failed} added, ${failed} unavailable.` : "Added to cart.");
    });
  }

  return (
    <section aria-labelledby="fbt-h" className="border-t border-border py-10">
      <h2 id="fbt-h" className="mb-4 text-xl font-semibold">Frequently bought together</h2>
      <ul className="flex flex-wrap items-stretch gap-3">
        {items.map((it, idx) => (
          <li key={it.variantId} className="flex items-center gap-3">
            {idx > 0 && <span aria-hidden className="text-xl text-muted">+</span>}
            <label className={`flex w-40 cursor-pointer flex-col gap-1 rounded-lg border p-2 text-sm ${picked.has(it.variantId) ? "border-text" : "border-border opacity-60"}`}>
              <span className="flex items-center gap-2">
                <input type="checkbox" checked={picked.has(it.variantId)} disabled={idx === 0} onChange={(e) => setPicked((cur) => { const n = new Set(cur); if (e.target.checked) n.add(it.variantId); else n.delete(it.variantId); return n; })} />
                <span className="text-xs text-muted">{idx === 0 ? "This item" : "Add"}</span>
              </span>
              {it.image ? <img src={it.image.url} alt={it.image.alt ?? ""} width={160} height={160} loading="lazy" className="aspect-square w-full rounded object-cover" /> : <span className="aspect-square rounded bg-surface-muted" />}
              <Link href={`/products/${it.slug}`} className="line-clamp-2 hover:underline">{it.title}</Link>
              <span className="text-muted">{it.priceText}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <p className="text-sm">Total: <strong>{formatMoney(total, items[0]?.currency ?? "INR")}</strong></p>
        <button type="button" onClick={addAll} disabled={pending || chosen.length === 0} className="h-10 rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground disabled:opacity-50">
          {pending ? "Adding…" : `Add ${chosen.length} to cart`}
        </button>
        <span role="status" aria-live="polite" className="text-sm text-muted">{msg}</span>
      </div>
    </section>
  );
}

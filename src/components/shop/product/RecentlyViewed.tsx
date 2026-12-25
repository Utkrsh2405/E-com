"use client";

import { ImagePlaceholder } from "../ProductImage";
import Link from "next/link";
import { useEffect, useState } from "react";

/* eslint-disable @next/next/no-img-element -- admin-configured media hosts */

type Card = { id: string; title: string; slug: string; image: { url: string; alt: string | null } | null; price: string; compare: string | null; available: boolean };

const KEY = "recent-products:v1";
const MAX = 12;

function read(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(x)).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

/** Records the current product and shows the others the shopper looked at (localStorage; no server state). */
export function RecentlyViewed({ currentId }: { currentId: string }) {
  const [cards, setCards] = useState<Card[]>([]);

  useEffect(() => {
    const prev = read();
    const others = prev.filter((x) => x !== currentId);
    try {
      localStorage.setItem(KEY, JSON.stringify([currentId, ...others].slice(0, MAX)));
    } catch {
      /* storage blocked */
    }
    if (!others.length) return;
    const ctl = new AbortController();
    fetch(`/api/search?ids=${others.slice(0, 8).join(",")}`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : { products: [] }))
      .then((j: { products: Card[] }) => setCards(j.products))
      .catch(() => {});
    return () => ctl.abort();
  }, [currentId]);

  if (!cards.length) return null;
  return (
    <section aria-labelledby="recent-h" className="border-t border-border py-10">
      <h2 id="recent-h" className="mb-4 text-xl font-semibold">Recently viewed</h2>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
        {cards.map((p) => (
          <li key={p.id}>
            <Link href={`/products/${p.slug}`} className="group block">
              {p.image ? <img src={p.image.url} alt={p.image.alt ?? ""} width={300} height={300} loading="lazy" decoding="async" className="aspect-square w-full rounded-lg object-cover" /> : <ImagePlaceholder className="aspect-square rounded-lg" />}
              <p className="mt-1 line-clamp-2 text-sm group-hover:underline">{p.title}</p>
              <p className="text-sm text-muted">{p.available ? p.price : "Sold out"}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

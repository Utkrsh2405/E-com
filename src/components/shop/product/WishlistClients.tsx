"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { syncWishlist } from "@/lib/shop/wishlist-actions";
import { readGuestWishlist, writeGuestWishlist } from "./WishlistButton";

/* eslint-disable @next/next/no-img-element -- admin-configured media hosts */

type Card = { id: string; title: string; slug: string; image: { url: string; alt: string | null } | null; price: string; compare: string | null; available: boolean };

/** Signed-in: merge any guest (localStorage) wishlist into the account once, then refresh. */
export function WishlistSync() {
  const router = useRouter();
  useEffect(() => {
    const ids = readGuestWishlist();
    if (!ids.length) return;
    syncWishlist(ids).then((r) => {
      if (r.ok) {
        writeGuestWishlist([]);
        router.refresh();
      }
    });
  }, [router]);
  return null;
}

/** Guests: wishlist from localStorage, products fetched by id. */
export function GuestWishlist() {
  const [cards, setCards] = useState<Card[] | null>(null);

  useEffect(() => {
    const ids = readGuestWishlist();
    (ids.length
      ? fetch(`/api/search?ids=${ids.slice(0, 24).join(",")}`)
          .then((r) => (r.ok ? r.json() : { products: [] }))
          .then((j: { products: Card[] }) => j.products)
      : Promise.resolve([] as Card[])
    )
      .catch(() => [] as Card[])
      .then(setCards);
  }, []);

  const remove = (id: string) => {
    writeGuestWishlist(readGuestWishlist().filter((x) => x !== id));
    setCards((c) => (c ? c.filter((x) => x.id !== id) : c));
  };

  if (cards === null) return <p className="text-muted" aria-busy>Loading your wishlist…</p>;
  if (!cards.length) return <Empty />;
  return (
    <>
      <p className="mb-4 text-sm text-muted">
        Saved on this device. <Link href="/login?callbackUrl=/wishlist" className="underline">Sign in</Link> to keep it across devices.
      </p>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
        {cards.map((p) => (
          <li key={p.id}>
            <Link href={`/products/${p.slug}`} className="group block">
              {p.image ? <img src={p.image.url} alt={p.image.alt ?? ""} width={400} height={400} loading="lazy" className="aspect-square w-full rounded-lg object-cover" /> : <div className="aspect-square rounded-lg bg-surface-muted" />}
              <p className="mt-2 text-sm font-medium group-hover:underline">{p.title}</p>
              <p className="text-sm text-muted">{p.available ? p.price : "Sold out"}</p>
            </Link>
            <button type="button" onClick={() => remove(p.id)} className="mt-1 text-xs underline">Remove</button>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Empty() {
  return (
    <div className="rounded-lg border border-dashed border-border-strong p-10 text-center">
      <h2 className="text-lg font-semibold">Your wishlist is empty</h2>
      <p className="mt-1 text-sm text-muted">Tap the heart on any product to save it for later.</p>
      <Link href="/products" className="mt-4 inline-block rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-foreground">Browse products</Link>
    </div>
  );
}

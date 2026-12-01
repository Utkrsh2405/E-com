import type { Metadata } from "next";
import { Suspense } from "react";
import { auth } from "@/auth";
import { CatalogCard } from "@/components/shop/catalog/CatalogCard";
import { Empty, GuestWishlist, WishlistSync } from "@/components/shop/product/WishlistClients";
import { loadCatalogProducts } from "@/lib/shop/catalog";
import { getShopPricing } from "@/lib/shop/pricing";
import { getWishlistIds } from "@/lib/shop/wishlist-actions";

export const metadata: Metadata = { title: "Wishlist", robots: { index: false, follow: false } };

async function WishlistContent() {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return <GuestWishlist />;
  const ids = await getWishlistIds();
  const sp = await getShopPricing();
  const all = ids.length ? await loadCatalogProducts(sp, ids) : [];
  const pricing = { currency: sp.currency, taxIncluded: sp.taxIncluded, signedIn: true, wishlistIds: new Set(ids) };
  return (
    <>
      <WishlistSync />
      {all.length === 0 ? (
        <Empty />
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
          {all.map((p) => (
            <CatalogCard key={p.id} product={p} pricing={pricing} />
          ))}
        </div>
      )}
    </>
  );
}

export default function WishlistPage() {
  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <h1 className="mb-6 text-3xl font-semibold">Wishlist</h1>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <WishlistContent />
      </Suspense>
    </div>
  );
}

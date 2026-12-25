import Link from "next/link";
import type { ProductCardData } from "@/lib/shop/data";
import { formatINR } from "@/lib/shop/format";
import { ProductImage } from "./ProductImage";

/** Product tile used by page-builder blocks and the default home page. Text uses currentColor so it fits any section background. */
export function ProductCard({ product }: { product: ProductCardData }) {
  const onSale = product.fromPaise !== null && !!product.comparePaise && product.comparePaise > product.fromPaise;
  return (
    <Link href={`/products/${product.slug}`} className="group block rounded-xl">
      <div className="relative overflow-hidden rounded-xl">
        <ProductImage image={product.image} className="aspect-square w-full transition duration-300 group-hover:scale-[1.03]" />
        <span className="absolute left-3 top-3 flex gap-1.5 text-xs font-medium">
          {!product.inStock ? (
            <span className="rounded-full bg-text px-2.5 py-1 text-surface">Sold out</span>
          ) : onSale ? (
            <span className="rounded-full bg-offer px-2.5 py-1 text-offer-foreground">Sale</span>
          ) : null}
        </span>
      </div>
      <h3 className="mt-3 text-[15px] font-medium leading-snug underline-offset-4 group-hover:underline">{product.title}</h3>
      <p className="mt-1 text-sm tabular-nums">
        {product.fromPaise === null ? (
          <span className="opacity-70">Unavailable</span>
        ) : (
          <>
            <span className="font-semibold">{formatINR(product.fromPaise)}</span>
            {onSale && <s className="ml-2 opacity-70">{formatINR(product.comparePaise!)}</s>}
          </>
        )}
      </p>
    </Link>
  );
}
